import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  deleteObject,
  ref,
} from 'firebase/storage';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  storage,
  timestampToMillis,
} from './firebase';
import {
  BLUEPRINT_LIMITS,
  type ComparisonNoteRecord,
  type InspectionCategory,
  type InspectionRecord,
  type PhotoEvidenceRecord,
  type PropertyRecord,
  type ReportRecord,
  type RoommateEntry,
  type UserProfile,
} from '../types/rentsafe';

export function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function formatINR(amount?: number): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) {
    return 'Not specified';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function resolveImageMimeType(
  file: File
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  const rawType = file.type.toLowerCase();
  if (rawType === 'image/jpeg' || rawType === 'image/jpg') return 'image/jpeg';
  if (rawType === 'image/png') return 'image/png';
  if (rawType === 'image/webp') return 'image/webp';
  const name = file.name.toLowerCase();
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  return null;
}

async function deleteStoredPhotoAsset(photo: PhotoEvidenceRecord): Promise<void> {
  if (photo.downloadUrl?.startsWith('/api/photos/file/')) {
    try {
      const token = await auth.currentUser?.getIdToken();
      if (token) {
        await fetch(photo.downloadUrl, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch {
      // Ignore cleanup errors if file already removed
    }
    return;
  }

  if (photo.imageStoragePath && !photo.imageStoragePath.startsWith('uploads/')) {
    try {
      await deleteObject(ref(storage, photo.imageStoragePath));
    } catch {
      // Storage object may already be absent
    }
  }
}

// ---------------- USER PROFILE ----------------

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfile(
  profile: Omit<UserProfile, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    const payload: Record<string, unknown> = {
      uid: profile.uid,
      fullName: profile.fullName.trim().slice(0, BLUEPRINT_LIMITS.MAX_FULL_NAME),
      email: profile.email.trim().slice(0, 200),
      userType: profile.userType,
      city: profile.city.trim().slice(0, BLUEPRINT_LIMITS.MAX_CITY),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (profile.phone?.trim()) {
      payload.phone = profile.phone.trim().slice(0, BLUEPRINT_LIMITS.MAX_PHONE);
    }
    if (profile.state?.trim()) {
      payload.state = profile.state.trim().slice(0, BLUEPRINT_LIMITS.MAX_STATE);
    }
    await setDoc(doc(db, 'users', profile.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfileRecord(
  uid: string,
  updates: Pick<UserProfile, 'fullName' | 'email' | 'phone' | 'userType' | 'city' | 'state'>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      fullName: updates.fullName.trim().slice(0, BLUEPRINT_LIMITS.MAX_FULL_NAME),
      email: updates.email.trim().slice(0, 200),
      phone: updates.phone?.trim() ? updates.phone.trim().slice(0, BLUEPRINT_LIMITS.MAX_PHONE) : '',
      userType: updates.userType,
      city: updates.city.trim().slice(0, BLUEPRINT_LIMITS.MAX_CITY),
      state: updates.state?.trim() ? updates.state.trim().slice(0, BLUEPRINT_LIMITS.MAX_STATE) : '',
      updatedAt: serverTimestamp(),
    };
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------- PROPERTIES ----------------

export function subscribeUserProperties(
  userId: string,
  onData: (items: PropertyRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'properties';
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as PropertyRecord);
      list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function getPropertyById(propertyId: string): Promise<PropertyRecord | null> {
  const path = `properties/${propertyId}`;
  try {
    const snap = await getDoc(doc(db, 'properties', propertyId));
    return snap.exists() ? (snap.data() as PropertyRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function sanitizeRoommates(roommates?: RoommateEntry[]): RoommateEntry[] {
  if (!Array.isArray(roommates)) return [];
  const cleaned: RoommateEntry[] = [];
  for (const rm of roommates) {
    if (!rm || typeof rm.fullName !== 'string') continue;
    const fullName = rm.fullName.trim().slice(0, BLUEPRINT_LIMITS.MAX_FULL_NAME);
    if (!fullName) continue;
    const safeId =
      typeof rm.id === 'string' && BLUEPRINT_LIMITS.ID_PATTERN.test(rm.id)
        ? rm.id.slice(0, 128)
        : generateSafeId('rm');
    const entry: RoommateEntry = {
      id: safeId,
      fullName,
    };
    if (rm.phone?.trim()) {
      entry.phone = rm.phone.trim().slice(0, BLUEPRINT_LIMITS.MAX_PHONE);
    }
    if (rm.email?.trim()) {
      entry.email = rm.email.trim().slice(0, BLUEPRINT_LIMITS.MAX_EMAIL);
    }
    if (rm.roomOrBed?.trim()) {
      entry.roomOrBed = rm.roomOrBed.trim().slice(0, BLUEPRINT_LIMITS.MAX_ROOMMATE_ROOM_OR_BED);
    }
    if (rm.moveInDate?.trim()) {
      entry.moveInDate = rm.moveInDate.trim().slice(0, 30);
    }
    if (rm.occupation?.trim()) {
      entry.occupation = rm.occupation.trim().slice(0, BLUEPRINT_LIMITS.MAX_ROOMMATE_OCCUPATION);
    }
    if (rm.emergencyContact?.trim()) {
      entry.emergencyContact = rm.emergencyContact
        .trim()
        .slice(0, BLUEPRINT_LIMITS.MAX_EMERGENCY_CONTACT);
    }
    cleaned.push(entry);
    if (cleaned.length >= BLUEPRINT_LIMITS.MAX_ROOMMATES) break;
  }
  return cleaned;
}

export async function createPropertyRecord(
  userId: string,
  input: Omit<PropertyRecord, 'propertyId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const propertyId = generateSafeId('prop');
  const path = `properties/${propertyId}`;
  try {
    const cleanRooms = input.rooms
      .map((r) => r.trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, BLUEPRINT_LIMITS.MAX_ROOMS);
    const payload: Record<string, unknown> = {
      propertyId,
      userId,
      propertyName: input.propertyName.trim().slice(0, BLUEPRINT_LIMITS.MAX_PROPERTY_NAME),
      propertyType: input.propertyType,
      address: input.address.trim().slice(0, BLUEPRINT_LIMITS.MAX_ADDRESS),
      city: input.city.trim().slice(0, BLUEPRINT_LIMITS.MAX_CITY),
      state: input.state.trim().slice(0, BLUEPRINT_LIMITS.MAX_STATE),
      pinCode: input.pinCode.trim().slice(0, 10),
      roomNumber: input.roomNumber.trim().slice(0, BLUEPRINT_LIMITS.MAX_ROOM_NUMBER),
      moveInDate: input.moveInDate,
      rooms: cleanRooms.length > 0 ? cleanRooms : ['Main Room'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.landlordName?.trim()) {
      payload.landlordName = input.landlordName.trim().slice(0, BLUEPRINT_LIMITS.MAX_LANDLORD_NAME);
    }
    if (input.ownerPhone?.trim()) {
      payload.ownerPhone = input.ownerPhone.trim().slice(0, BLUEPRINT_LIMITS.MAX_PHONE);
    }
    if (input.ownerEmail?.trim()) {
      payload.ownerEmail = input.ownerEmail.trim().slice(0, BLUEPRINT_LIMITS.MAX_EMAIL);
    }
    if (input.ownerAddress?.trim()) {
      payload.ownerAddress = input.ownerAddress.trim().slice(0, BLUEPRINT_LIMITS.MAX_ADDRESS);
    }
    if (input.ownerNotes?.trim()) {
      payload.ownerNotes = input.ownerNotes.trim().slice(0, BLUEPRINT_LIMITS.MAX_OWNER_NOTES);
    }
    const cleanRoommates = sanitizeRoommates(input.roommates);
    if (cleanRoommates.length > 0) {
      payload.roommates = cleanRoommates;
    }
    if (typeof input.monthlyRent === 'number' && !Number.isNaN(input.monthlyRent)) {
      payload.monthlyRent = Math.max(0, Math.min(10000000, input.monthlyRent));
    }
    if (typeof input.securityDeposit === 'number' && !Number.isNaN(input.securityDeposit)) {
      payload.securityDeposit = Math.max(0, Math.min(50000000, input.securityDeposit));
    }
    await setDoc(doc(db, 'properties', propertyId), payload);
    return propertyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePropertyRecord(
  propertyId: string,
  updates: Partial<
    Pick<
      PropertyRecord,
      | 'propertyName'
      | 'propertyType'
      | 'address'
      | 'city'
      | 'state'
      | 'pinCode'
      | 'roomNumber'
      | 'landlordName'
      | 'ownerPhone'
      | 'ownerEmail'
      | 'ownerAddress'
      | 'ownerNotes'
      | 'lastNotifiedAt'
      | 'lastNotifiedRecipients'
      | 'roommates'
      | 'moveInDate'
      | 'monthlyRent'
      | 'securityDeposit'
      | 'rooms'
    >
  >
): Promise<void> {
  const path = `properties/${propertyId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.propertyName !== undefined) {
      payload.propertyName = updates.propertyName.trim().slice(0, BLUEPRINT_LIMITS.MAX_PROPERTY_NAME);
    }
    if (updates.propertyType !== undefined) payload.propertyType = updates.propertyType;
    if (updates.address !== undefined) {
      payload.address = updates.address.trim().slice(0, BLUEPRINT_LIMITS.MAX_ADDRESS);
    }
    if (updates.city !== undefined) {
      payload.city = updates.city.trim().slice(0, BLUEPRINT_LIMITS.MAX_CITY);
    }
    if (updates.state !== undefined) {
      payload.state = updates.state.trim().slice(0, BLUEPRINT_LIMITS.MAX_STATE);
    }
    if (updates.pinCode !== undefined) payload.pinCode = updates.pinCode.trim().slice(0, 10);
    if (updates.roomNumber !== undefined) {
      payload.roomNumber = updates.roomNumber.trim().slice(0, BLUEPRINT_LIMITS.MAX_ROOM_NUMBER);
    }
    if (updates.landlordName !== undefined) {
      payload.landlordName = updates.landlordName.trim().slice(0, BLUEPRINT_LIMITS.MAX_LANDLORD_NAME);
    }
    if (updates.ownerPhone !== undefined) {
      payload.ownerPhone = updates.ownerPhone.trim().slice(0, BLUEPRINT_LIMITS.MAX_PHONE);
    }
    if (updates.ownerEmail !== undefined) {
      payload.ownerEmail = updates.ownerEmail.trim().slice(0, BLUEPRINT_LIMITS.MAX_EMAIL);
    }
    if (updates.ownerAddress !== undefined) {
      payload.ownerAddress = updates.ownerAddress.trim().slice(0, BLUEPRINT_LIMITS.MAX_ADDRESS);
    }
    if (updates.ownerNotes !== undefined) {
      payload.ownerNotes = updates.ownerNotes.trim().slice(0, BLUEPRINT_LIMITS.MAX_OWNER_NOTES);
    }
    if (updates.lastNotifiedAt !== undefined) {
      payload.lastNotifiedAt = updates.lastNotifiedAt.trim().slice(0, 60);
    }
    if (updates.lastNotifiedRecipients !== undefined) {
      payload.lastNotifiedRecipients = updates.lastNotifiedRecipients
        .map((e) => e.trim().slice(0, BLUEPRINT_LIMITS.MAX_EMAIL))
        .filter(Boolean)
        .slice(0, 16);
    }
    if (updates.roommates !== undefined) {
      payload.roommates = sanitizeRoommates(updates.roommates);
    }
    if (updates.moveInDate !== undefined) payload.moveInDate = updates.moveInDate;
    if (updates.monthlyRent !== undefined && !Number.isNaN(updates.monthlyRent)) {
      payload.monthlyRent = Math.max(0, Math.min(10000000, updates.monthlyRent));
    }
    if (updates.securityDeposit !== undefined && !Number.isNaN(updates.securityDeposit)) {
      payload.securityDeposit = Math.max(0, Math.min(50000000, updates.securityDeposit));
    }
    if (updates.rooms !== undefined) {
      const cleanRooms = updates.rooms
        .map((r) => r.trim().slice(0, 100))
        .filter(Boolean)
        .slice(0, BLUEPRINT_LIMITS.MAX_ROOMS);
      payload.rooms = cleanRooms.length > 0 ? cleanRooms : ['Main Room'];
    }
    await updateDoc(doc(db, 'properties', propertyId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePropertyCascade(userId: string, propertyId: string): Promise<void> {
  const path = `properties/${propertyId}`;
  try {
    const photosSnap = await getDocs(
      query(
        collection(db, 'photos'),
        where('userId', '==', userId),
        where('propertyId', '==', propertyId)
      )
    );
    for (const pDoc of photosSnap.docs) {
      const pData = pDoc.data() as PhotoEvidenceRecord;
      await deleteStoredPhotoAsset(pData);
      await deleteDoc(pDoc.ref);
    }

    const reportsSnap = await getDocs(
      query(
        collection(db, 'reports'),
        where('userId', '==', userId),
        where('propertyId', '==', propertyId)
      )
    );
    for (const rDoc of reportsSnap.docs) {
      await deleteDoc(rDoc.ref);
    }

    const comparisonsSnap = await getDocs(
      query(
        collection(db, 'comparisons'),
        where('userId', '==', userId),
        where('propertyId', '==', propertyId)
      )
    );
    for (const cDoc of comparisonsSnap.docs) {
      await deleteDoc(cDoc.ref);
    }

    const inspectionsSnap = await getDocs(
      query(
        collection(db, 'inspections'),
        where('userId', '==', userId),
        where('propertyId', '==', propertyId)
      )
    );
    for (const iDoc of inspectionsSnap.docs) {
      await deleteDoc(iDoc.ref);
    }

    await deleteDoc(doc(db, 'properties', propertyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- INSPECTIONS ----------------

export function subscribeUserInspections(
  userId: string,
  onData: (items: InspectionRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'inspections';
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as InspectionRecord);
      list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function getInspectionById(inspectionId: string): Promise<InspectionRecord | null> {
  const path = `inspections/${inspectionId}`;
  try {
    const snap = await getDoc(doc(db, 'inspections', inspectionId));
    return snap.exists() ? (snap.data() as InspectionRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createInspectionRecord(
  userId: string,
  input: Omit<InspectionRecord, 'inspectionId' | 'userId' | 'createdAt' | 'updatedAt'>,
  explicitInspectionId?: string
): Promise<string> {
  const inspectionId = explicitInspectionId ?? generateSafeId('insp');
  const path = `inspections/${inspectionId}`;
  try {
    const payload: Record<string, unknown> = {
      inspectionId,
      userId,
      propertyId: input.propertyId,
      inspectionType: input.inspectionType,
      inspectionDate: input.inspectionDate,
      roomDetails: input.roomDetails.slice(0, BLUEPRINT_LIMITS.MAX_ROOMS),
      overallNotes: input.overallNotes.trim().slice(0, BLUEPRINT_LIMITS.MAX_OVERALL_NOTES),
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.reviewedSummary?.trim()) {
      payload.reviewedSummary = input.reviewedSummary
        .trim()
        .slice(0, BLUEPRINT_LIMITS.MAX_REVIEWED_SUMMARY);
    }
    await setDoc(doc(db, 'inspections', inspectionId), payload);
    return inspectionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDraftInspectionRecord(
  inspectionId: string,
  updates: Pick<
    InspectionRecord,
    'inspectionDate' | 'roomDetails' | 'overallNotes' | 'reviewedSummary' | 'status'
  >
): Promise<void> {
  const path = `inspections/${inspectionId}`;
  try {
    const payload: Record<string, unknown> = {
      inspectionDate: updates.inspectionDate,
      roomDetails: updates.roomDetails.slice(0, BLUEPRINT_LIMITS.MAX_ROOMS),
      overallNotes: updates.overallNotes.trim().slice(0, BLUEPRINT_LIMITS.MAX_OVERALL_NOTES),
      updatedAt: serverTimestamp(),
    };
    if (updates.reviewedSummary !== undefined) {
      payload.reviewedSummary = updates.reviewedSummary
        .trim()
        .slice(0, BLUEPRINT_LIMITS.MAX_REVIEWED_SUMMARY);
    }
    if (updates.status === 'completed') {
      payload.status = 'completed';
    }
    await updateDoc(doc(db, 'inspections', inspectionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInspectionRecord(userId: string, inspectionId: string): Promise<void> {
  const path = `inspections/${inspectionId}`;
  try {
    const photosSnap = await getDocs(
      query(
        collection(db, 'photos'),
        where('userId', '==', userId),
        where('inspectionId', '==', inspectionId)
      )
    );
    for (const pDoc of photosSnap.docs) {
      const pData = pDoc.data() as PhotoEvidenceRecord;
      await deleteStoredPhotoAsset(pData);
      await deleteDoc(pDoc.ref);
    }
    await deleteDoc(doc(db, 'inspections', inspectionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- PHOTOS ----------------

export function subscribeUserPhotos(
  userId: string,
  onData: (items: PhotoEvidenceRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'photos';
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as PhotoEvidenceRecord);
      list.sort((a, b) => timestampToMillis(b.uploadedAt) - timestampToMillis(a.uploadedAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function uploadInspectionPhoto(params: {
  userId: string;
  propertyId: string;
  inspectionId: string;
  roomName: string;
  category: InspectionCategory;
  description: string;
  inspectionDate: string;
  file: File;
  onProgress?: (percent: number) => void;
}): Promise<PhotoEvidenceRecord> {
  const { userId, propertyId, inspectionId, roomName, category, description, inspectionDate, file, onProgress } =
    params;

  const mimeType = resolveImageMimeType(file);
  if (!mimeType) {
    throw new Error('Unsupported image format. Please select a JPEG, PNG, or WebP file.');
  }

  if (file.size <= 0 || file.size > BLUEPRINT_LIMITS.MAX_PHOTO_SIZE_BYTES) {
    throw new Error('Image size must be between 1 byte and 10 MB.');
  }

  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Authentication session expired. Please sign in again.');
  }

  const photoId = generateSafeId('photo');

  const { imageStoragePath, downloadUrl } = await new Promise<{
    imageStoragePath: string;
    downloadUrl: string;
  }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/photos/upload', true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', mimeType);
    xhr.setRequestHeader('x-photo-id', photoId);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress?.(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as {
          imageStoragePath?: string;
          downloadUrl?: string;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.imageStoragePath && parsed.downloadUrl) {
          onProgress?.(100);
          resolve({
            imageStoragePath: parsed.imageStoragePath,
            downloadUrl: parsed.downloadUrl,
          });
        } else {
          reject(new Error(parsed.error || `Photo upload failed (HTTP ${xhr.status}).`));
        }
      } catch {
        reject(new Error(`Photo upload failed (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading photograph.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out. Please try again.'));
    xhr.send(file);
  });

  const captureTimestamp =
    file.lastModified && !Number.isNaN(file.lastModified)
      ? new Date(file.lastModified).toISOString()
      : undefined;

  const firestorePath = `photos/${photoId}`;
  try {
    const payload: Record<string, unknown> = {
      photoId,
      userId,
      propertyId,
      inspectionId,
      roomName: roomName.trim().slice(0, 100),
      category,
      imageStoragePath,
      downloadUrl,
      description: description.trim().slice(0, BLUEPRINT_LIMITS.MAX_PHOTO_DESC),
      inspectionDate,
      fileSizeBytes: file.size,
      mimeType,
      uploadedAt: serverTimestamp(),
    };
    if (captureTimestamp) {
      payload.captureTimestamp = captureTimestamp;
    }

    await setDoc(doc(db, 'photos', photoId), payload);
    return {
      photoId,
      userId,
      propertyId,
      inspectionId,
      roomName: roomName.trim().slice(0, 100),
      category,
      imageStoragePath,
      downloadUrl,
      description: description.trim().slice(0, BLUEPRINT_LIMITS.MAX_PHOTO_DESC),
      inspectionDate,
      captureTimestamp,
      fileSizeBytes: file.size,
      mimeType,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, firestorePath);
  }
}

export async function deletePhotoEvidence(photo: PhotoEvidenceRecord): Promise<void> {
  const path = `photos/${photo.photoId}`;
  try {
    await deleteStoredPhotoAsset(photo);
    await deleteDoc(doc(db, 'photos', photo.photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- REPORTS ----------------

export function subscribeUserReports(
  userId: string,
  onData: (items: ReportRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'reports';
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as ReportRecord);
      list.sort((a, b) => timestampToMillis(b.generatedAt) - timestampToMillis(a.generatedAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function createReportAuditRecord(params: {
  userId: string;
  propertyId: string;
  inspectionId: string;
  reportStatus: 'generated' | 'regenerated';
  photoCount: number;
}): Promise<string> {
  const reportId = generateSafeId('rep');
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reportId,
      userId: params.userId,
      propertyId: params.propertyId,
      inspectionId: params.inspectionId,
      reportStatus: params.reportStatus,
      photoCount: Math.max(0, Math.min(500, params.photoCount)),
      generatedAt: serverTimestamp(),
    });
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------- COMPARISONS ----------------

export async function getComparisonNote(
  userId: string,
  propertyId: string,
  moveInInspectionId: string,
  moveOutInspectionId: string
): Promise<ComparisonNoteRecord | null> {
  const comparisonId = `cmp_${moveInInspectionId}_${moveOutInspectionId}`.slice(0, 128);
  const path = `comparisons/${comparisonId}`;
  try {
    const snap = await getDoc(doc(db, 'comparisons', comparisonId));
    if (!snap.exists()) return null;
    const data = snap.data() as ComparisonNoteRecord;
    return data.userId === userId && data.propertyId === propertyId ? data : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveComparisonNote(params: {
  userId: string;
  propertyId: string;
  moveInInspectionId: string;
  moveOutInspectionId: string;
  explanations: Record<string, string>;
  overallExplanation: string;
}): Promise<string> {
  const comparisonId = `cmp_${params.moveInInspectionId}_${params.moveOutInspectionId}`.slice(0, 128);
  const path = `comparisons/${comparisonId}`;
  try {
    const existingSnap = await getDoc(doc(db, 'comparisons', comparisonId));
    const sanitizedExplanations: Record<string, string> = {};
    for (const [k, v] of Object.entries(params.explanations)) {
      if (v.trim()) {
        sanitizedExplanations[k.slice(0, 120)] = v.trim().slice(0, 500);
      }
    }

    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'comparisons', comparisonId), {
        explanations: sanitizedExplanations,
        overallExplanation: params.overallExplanation
          .trim()
          .slice(0, BLUEPRINT_LIMITS.MAX_OVERALL_NOTES),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'comparisons', comparisonId), {
        comparisonId,
        userId: params.userId,
        propertyId: params.propertyId,
        moveInInspectionId: params.moveInInspectionId,
        moveOutInspectionId: params.moveOutInspectionId,
        explanations: sanitizedExplanations,
        overallExplanation: params.overallExplanation
          .trim()
          .slice(0, BLUEPRINT_LIMITS.MAX_OVERALL_NOTES),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return comparisonId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
