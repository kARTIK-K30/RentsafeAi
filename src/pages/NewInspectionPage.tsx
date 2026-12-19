import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  Check,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useRentSafeData } from '../context/DataContext';
import {
  createInspectionRecord,
  generateSafeId,
  resolveImageMimeType,
  updateDraftInspectionRecord,
  uploadInspectionPhoto,
} from '../lib/firestoreService';
import {
  BLUEPRINT_LIMITS,
  CONDITION_RATINGS,
  INSPECTION_CATEGORIES,
  type ConditionRating,
  type InspectionCategory,
  type InspectionType,
  type RoomInspection,
  type SmartInspectionSummary,
} from '../types/rentsafe';

interface QueuedPhoto {
  localId: string;
  file: File;
  previewUrl: string;
  roomName: string;
  category: InspectionCategory;
  description: string;
}

function buildDefaultRoomDetails(rooms: string[]): RoomInspection[] {
  return rooms.map((roomName) => ({
    roomName,
    items: INSPECTION_CATEGORIES.map((category) => ({
      category,
      condition: 'Good',
      notes: '',
      existingDamageMarked: false,
    })),
  }));
}

export default function NewInspectionPage() {
  const { inspectionId: editInspectionId } = useParams<{ inspectionId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, getIdToken } = useAuth();
  const { properties, inspections, loading } = useRentSafeData();

  const existingDraft = editInspectionId
    ? inspections.find((i) => i.inspectionId === editInspectionId)
    : undefined;

  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
    searchParams.get('propertyId') || ''
  );
  const [inspectionType, setInspectionType] = useState<InspectionType>(
    searchParams.get('type') === 'move_out' ? 'move_out' : 'move_in'
  );
  const [inspectionDate, setInspectionDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [roomDetails, setRoomDetails] = useState<RoomInspection[]>([]);
  const [activeRoomIdx, setActiveRoomIdx] = useState(0);
  const [newRoomInput, setNewRoomInput] = useState('');
  const [overallNotes, setOverallNotes] = useState('');
  const [reviewedSummary, setReviewedSummary] = useState('');

  // Queued photos before submission
  const [queuedPhotos, setQueuedPhotos] = useState<QueuedPhoto[]>([]);
  const [photoRoom, setPhotoRoom] = useState('');
  const [photoCategory, setPhotoCategory] = useState<InspectionCategory>('Walls and Paint');
  const [photoDescription, setPhotoDescription] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Optional Gemini Smart Summary state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<SmartInspectionSummary | null>(null);

  // Save state
  const [saving, setSaving] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmFinalizeOpen, setConfirmFinalizeOpen] = useState(false);
  const [duplicateWarningDismissed, setDuplicateWarningDismissed] = useState(false);

  // Hydrate form when editing a draft or selecting a property
  useEffect(() => {
    if (existingDraft) {
      setSelectedPropertyId(existingDraft.propertyId);
      setInspectionType(existingDraft.inspectionType);
      setInspectionDate(existingDraft.inspectionDate);
      setRoomDetails(existingDraft.roomDetails);
      setOverallNotes(existingDraft.overallNotes || '');
      setReviewedSummary(existingDraft.reviewedSummary || '');
      if (existingDraft.roomDetails[0]) {
        setPhotoRoom(existingDraft.roomDetails[0].roomName);
      }
      return;
    }

    if (!selectedPropertyId && properties.length > 0) {
      setSelectedPropertyId(properties[0].propertyId);
    }
  }, [existingDraft, properties, selectedPropertyId]);

  useEffect(() => {
    if (existingDraft) return;
    const prop = properties.find((p) => p.propertyId === selectedPropertyId);
    if (prop) {
      const defaults = buildDefaultRoomDetails(prop.rooms);
      setRoomDetails(defaults);
      setActiveRoomIdx(0);
      setPhotoRoom(prop.rooms[0] || 'Main Room');
      setDuplicateWarningDismissed(false);
    }
  }, [selectedPropertyId, properties, existingDraft]);

  useEffect(() => {
    return () => {
      queuedPhotos.forEach((q) => URL.revokeObjectURL(q.previewUrl));
    };
  }, [queuedPhotos]);

  if (existingDraft && existingDraft.status === 'completed') {
    return (
      <AppLayout title="Inspection Locked">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-lg mx-auto text-center">
          <p className="text-sm text-slate-700 mb-4">
            This inspection has been finalized as a completed record and can no longer be edited.
          </p>
          <Link
            to={`/inspections/${existingDraft.inspectionId}`}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg"
          >
            View Inspection Record
          </Link>
        </div>
      </AppLayout>
    );
  }

  const duplicateExists =
    !existingDraft &&
    inspections.some(
      (i) => i.propertyId === selectedPropertyId && i.inspectionType === inspectionType
    );

  const updateItem = (
    roomIdx: number,
    catIdx: number,
    patch: Partial<{ condition: ConditionRating; notes: string; existingDamageMarked: boolean }>
  ) => {
    setRoomDetails((prev) =>
      prev.map((room, rIdx) => {
        if (rIdx !== roomIdx) return room;
        return {
          ...room,
          items: room.items.map((item, cIdx) => {
            if (cIdx !== catIdx) return item;
            const updated = { ...item, ...patch };
            if (
              patch.condition &&
              (patch.condition === 'Minor Damage' || patch.condition === 'Major Damage') &&
              patch.existingDamageMarked === undefined
            ) {
              updated.existingDamageMarked = true;
            }
            if (patch.condition === 'Good' || patch.condition === 'Not Applicable') {
              updated.existingDamageMarked = false;
            }
            return updated;
          }),
        };
      })
    );
  };

  const handleAddRoom = () => {
    const trimmed = newRoomInput.trim();
    if (!trimmed || roomDetails.length >= BLUEPRINT_LIMITS.MAX_ROOMS) return;
    if (roomDetails.some((r) => r.roomName.toLowerCase() === trimmed.toLowerCase())) {
      setNewRoomInput('');
      return;
    }
    const updated = [...roomDetails, ...buildDefaultRoomDetails([trimmed])];
    setRoomDetails(updated);
    setActiveRoomIdx(updated.length - 1);
    setNewRoomInput('');
  };

  const handleQueueFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const nextQueued: QueuedPhoto[] = [];
    for (const file of Array.from(files)) {
      if (!resolveImageMimeType(file)) {
        setPhotoError('Only JPEG, PNG, and WebP images are supported.');
        continue;
      }
      if (file.size > BLUEPRINT_LIMITS.MAX_PHOTO_SIZE_BYTES) {
        setPhotoError(`"${file.name}" exceeds the 10 MB size limit.`);
        continue;
      }
      nextQueued.push({
        localId: generateSafeId('q'),
        file,
        previewUrl: URL.createObjectURL(file),
        roomName: photoRoom || roomDetails[activeRoomIdx]?.roomName || 'Main Room',
        category: photoCategory,
        description: photoDescription.trim(),
      });
    }

    if (nextQueued.length > 0) {
      setQueuedPhotos((prev) => [...prev, ...nextQueued]);
      setPhotoDescription('');
    }
    e.target.value = '';
  };

  const removeQueuedPhoto = (localId: string) => {
    setQueuedPhotos((prev) => {
      const target = prev.find((p) => p.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.localId !== localId);
    });
  };

  const handleGenerateSmartSummary = async () => {
    if (!user) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const token = await getIdToken();
      const prop = properties.find((p) => p.propertyId === selectedPropertyId);
      const response = await fetch('/api/ai/inspection-summary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          propertyName: prop?.propertyName || 'Rental Property',
          propertyType: prop?.propertyType || 'Apartment',
          inspectionType,
          inspectionDate,
          roomDetails,
          overallNotes,
          photoDescriptions: queuedPhotos.map((q) => ({
            roomName: q.roomName,
            category: q.category,
            description: q.description,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Smart summary service is unavailable.');
      }

      const summary = data as SmartInspectionSummary;
      setAiResult(summary);
      const formatted = [
        summary.conciseSummary,
        summary.reportedIssues.length > 0
          ? `\nReported Existing Issues:\n- ${summary.reportedIssues.join('\n- ')}`
          : '',
        summary.areasForManualReview.length > 0
          ? `\nAreas Requiring Manual Review:\n- ${summary.areasForManualReview.join('\n- ')}`
          : '',
        summary.documentationImprovements.length > 0
          ? `\nDocumentation Improvements:\n- ${summary.documentationImprovements.join('\n- ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n');
      setReviewedSummary(formatted);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Could not reach Smart Summary service. You can continue saving without it.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const persistInspection = async (targetStatus: 'draft' | 'completed') => {
    if (!user) return;
    if (!selectedPropertyId) {
      setFormError('Please select a registered property first.');
      return;
    }
    if (roomDetails.length === 0) {
      setFormError('At least one room is required in the checklist.');
      return;
    }

    setSaving(true);
    setFormError(null);
    setUploadStatusText(null);

    try {
      let savedId = existingDraft?.inspectionId;
      if (existingDraft) {
        await updateDraftInspectionRecord(existingDraft.inspectionId, {
          inspectionDate,
          roomDetails,
          overallNotes,
          reviewedSummary,
          status: targetStatus,
        });
      } else {
        const preGeneratedId = generateSafeId('insp');
        // Create as draft first if there are queued photos so photo creation rules pass ownsInspection()
        const initialStatus = queuedPhotos.length > 0 ? 'draft' : targetStatus;
        savedId = await createInspectionRecord(
          user.uid,
          {
            propertyId: selectedPropertyId,
            inspectionType,
            inspectionDate,
            roomDetails,
            overallNotes,
            reviewedSummary: reviewedSummary.trim() || undefined,
            status: initialStatus,
          },
          preGeneratedId
        );
      }

      if (savedId && queuedPhotos.length > 0) {
        for (let idx = 0; idx < queuedPhotos.length; idx += 1) {
          const item = queuedPhotos[idx];
          setUploadStatusText(`Uploading photo ${idx + 1} of ${queuedPhotos.length}...`);
          await uploadInspectionPhoto({
            userId: user.uid,
            propertyId: selectedPropertyId,
            inspectionId: savedId,
            roomName: item.roomName,
            category: item.category,
            description: item.description,
            inspectionDate,
            file: item.file,
          });
        }

        if (!existingDraft && targetStatus === 'completed') {
          await updateDraftInspectionRecord(savedId, {
            inspectionDate,
            roomDetails,
            overallNotes,
            reviewedSummary,
            status: 'completed',
          });
        }
      }

      navigate(`/inspections/${savedId}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save inspection record.');
      setSaving(false);
      setUploadStatusText(null);
    }
  };

  if (!loading && properties.length === 0) {
    return (
      <AppLayout title="New Inspection">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-lg mx-auto">
          <p className="text-sm text-slate-600 mb-4">
            Register a rental property first before starting a room-wise inspection.
          </p>
          <Link
            to="/properties/new"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Add Property
          </Link>
        </div>
      </AppLayout>
    );
  }

  const activeRoom = roomDetails[activeRoomIdx];

  return (
    <AppLayout
      title={existingDraft ? 'Edit Draft Inspection' : 'New Property Inspection'}
      subtitle="Document room-wise conditions, note existing wear, and attach photographic evidence."
    >
      {formError && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {formError}
        </div>
      )}

      {duplicateExists && !duplicateWarningDismissed && (
        <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <p className="font-semibold">
                A {inspectionType === 'move_in' ? 'Move-In' : 'Move-Out'} inspection already exists
                for this property.
              </p>
              <p className="mt-0.5">
                To avoid duplicate records, review or edit your existing inspection, or dismiss to
                continue creating another.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDuplicateWarningDismissed(true)}
            className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0"
          >
            Continue Anyway
          </button>
        </div>
      )}

      {/* Inspection Header Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 mb-6">
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Property *</label>
            <select
              value={selectedPropertyId}
              disabled={Boolean(existingDraft)}
              onChange={(e) => setSelectedPropertyId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {properties.map((p) => (
                <option key={p.propertyId} value={p.propertyId}>
                  {p.propertyName} (Room {p.roomNumber})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Inspection Type *
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                disabled={Boolean(existingDraft)}
                onClick={() => setInspectionType('move_in')}
                className={`py-1.5 px-3 text-xs font-semibold rounded-md transition-colors ${
                  inspectionType === 'move_in'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Move-In
              </button>
              <button
                type="button"
                disabled={Boolean(existingDraft)}
                onClick={() => setInspectionType('move_out')}
                className={`py-1.5 px-3 text-xs font-semibold rounded-md transition-colors ${
                  inspectionType === 'move_out'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Move-Out
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Inspection Date *
            </label>
            <input
              type="date"
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Room Tabs + Add Room */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-1.5">
            {roomDetails.map((room, idx) => (
              <button
                key={room.roomName}
                type="button"
                onClick={() => {
                  setActiveRoomIdx(idx);
                  setPhotoRoom(room.roomName);
                }}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  activeRoomIdx === idx
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {room.roomName}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newRoomInput}
              onChange={(e) => setNewRoomInput(e.target.value)}
              placeholder="Extra room name"
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg w-36 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="button"
              onClick={handleAddRoom}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Room
            </button>
          </div>
        </div>

        {/* Active Room 7-Category Checklist */}
        {activeRoom && (
          <div className="space-y-4">
            {activeRoom.items.map((item, catIdx) => (
              <div
                key={item.category}
                className="border border-slate-200 rounded-xl p-4 bg-slate-50/40"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{item.category}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CONDITION_RATINGS.map((rating) => {
                      const active = item.condition === rating;
                      let activeCls = 'bg-slate-900 text-white border-slate-900';
                      if (rating === 'Good') activeCls = 'bg-emerald-700 text-white border-emerald-700';
                      else if (rating === 'Minor Damage')
                        activeCls = 'bg-amber-600 text-white border-amber-600';
                      else if (rating === 'Major Damage')
                        activeCls = 'bg-red-700 text-white border-red-700';
                      else if (rating === 'Not Applicable')
                        activeCls = 'bg-slate-600 text-white border-slate-600';

                      return (
                        <button
                          key={rating}
                          type="button"
                          onClick={() => updateItem(activeRoomIdx, catIdx, { condition: rating })}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                            active
                              ? activeCls
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {rating}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="text"
                    value={item.notes}
                    onChange={(e) => updateItem(activeRoomIdx, catIdx, { notes: e.target.value })}
                    placeholder={`Notes for ${item.category} (e.g., Small crack near the window)`}
                    maxLength={400}
                    className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0 select-none">
                    <input
                      type="checkbox"
                      checked={item.existingDamageMarked}
                      onChange={(e) =>
                        updateItem(activeRoomIdx, catIdx, {
                          existingDamageMarked: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    Mark as existing damage
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Photo Queue Attachment */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 mb-6">
        <h2 className="text-base font-bold text-slate-900 mb-1">Attach Photo Evidence</h2>
        <p className="text-xs text-slate-500 mb-4">
          Supported formats: JPEG, PNG, WebP (max 10 MB each). Upload timestamps are recorded on
          save and kept separate from file modified metadata.
        </p>

        {photoError && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {photoError}
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Room</label>
            <select
              value={photoRoom}
              onChange={(e) => setPhotoRoom(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {roomDetails.map((r) => (
                <option key={r.roomName} value={r.roomName}>
                  {r.roomName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
            <select
              value={photoCategory}
              onChange={(e) => setPhotoCategory(e.target.value as InspectionCategory)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {INSPECTION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Damage / Condition Description
            </label>
            <input
              type="text"
              value={photoDescription}
              onChange={(e) => setPhotoDescription(e.target.value)}
              placeholder="e.g., Paint peel above switchboard"
              maxLength={BLUEPRINT_LIMITS.MAX_PHOTO_DESC}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-5">
          <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
            <Upload className="w-4 h-4 text-blue-700" />
            Choose Image File(s)
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleQueueFiles}
              className="hidden"
            />
          </label>
          <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
            <Camera className="w-4 h-4 text-blue-700" />
            Capture with Camera
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={handleQueueFiles}
              className="hidden"
            />
          </label>
        </div>

        {queuedPhotos.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {queuedPhotos.map((qp) => (
              <div
                key={qp.localId}
                className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50"
              >
                <div className="aspect-[4/3] bg-slate-200 relative">
                  <img
                    src={qp.previewUrl}
                    alt={`${qp.roomName} ${qp.category}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeQueuedPhoto(qp.localId)}
                    className="absolute top-2 right-2 p-1.5 bg-white/95 text-red-600 rounded-lg shadow-xs hover:bg-red-50"
                    aria-label="Remove queued photo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-3 text-xs space-y-1">
                  <p className="font-semibold text-slate-900">
                    {qp.roomName} · {qp.category}
                  </p>
                  <p className="text-slate-600 truncate">
                    {qp.description || 'No description entered'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Overall Notes + Optional Smart Inspection Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 mb-6 space-y-5">
        <div>
          <label className="block text-sm font-bold text-slate-900 mb-1">
            Overall Inspection Summary &amp; Notes
          </label>
          <p className="text-xs text-slate-500 mb-2">
            Summarize overall room cleanliness, keys handed over, meter readings, or general
            observations.
          </p>
          <textarea
            rows={4}
            value={overallNotes}
            onChange={(e) => setOverallNotes(e.target.value)}
            maxLength={BLUEPRINT_LIMITS.MAX_OVERALL_NOTES}
            placeholder="e.g., 2 keys received. Electricity meter reading 4512 kWh. Living room walls freshly painted except slight scuff behind main door."
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        {/* Optional Server-Side Gemini Smart Inspection Summary */}
        <div className="pt-4 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Smart Inspection Summary (Optional)
              </h3>
              <p className="text-xs text-slate-500">
                Generates a structured draft summary of your checklist and notes for you to review
                before saving.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateSmartSummary}
              disabled={aiLoading || roomDetails.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {aiLoading ? 'Summarizing...' : 'Generate Smart Summary'}
            </button>
          </div>

          {aiError && (
            <div className="mb-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              {aiError}
            </div>
          )}

          {(aiResult || reviewedSummary) && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Reviewed Summary (Editable — only saved if you keep text here)
              </label>
              <textarea
                rows={5}
                value={reviewedSummary}
                onChange={(e) => setReviewedSummary(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.MAX_REVIEWED_SUMMARY}
                className="w-full px-3.5 py-2.5 text-xs leading-relaxed border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}
        </div>
      </div>

      {/* Action Footer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
        <div className="text-xs text-slate-500">
          {uploadStatusText ||
            'Save as Draft to continue editing later, or Finalize to lock this inspection record.'}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => persistInspection('draft')}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save as Draft'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => setConfirmFinalizeOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            Finalize Inspection
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmFinalizeOpen}
        title="Finalize Inspection Record?"
        description="Once finalized, the room-wise checklist and ratings are locked to preserve record integrity. You can still view the record and generate PDF reports anytime."
        confirmLabel="Finalize & Save"
        loading={saving}
        onConfirm={() => {
          setConfirmFinalizeOpen(false);
          void persistInspection('completed');
        }}
        onCancel={() => setConfirmFinalizeOpen(false)}
      />
    </AppLayout>
  );
}
