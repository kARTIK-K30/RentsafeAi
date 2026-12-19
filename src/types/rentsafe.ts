export type UserType =
  | 'Student'
  | 'Working Professional'
  | 'PG Resident'
  | 'Flat Tenant'
  | 'Other';

export type PropertyType =
  | 'PG'
  | 'Hostel'
  | 'Independent Room'
  | 'Apartment'
  | 'Shared Flat'
  | 'Other';

export type InspectionType = 'move_in' | 'move_out';
export type InspectionStatus = 'draft' | 'completed';

export type InspectionCategory =
  | 'Walls and Paint'
  | 'Doors and Windows'
  | 'Furniture'
  | 'Electrical Fittings'
  | 'Floor and Ceiling'
  | 'Bathroom and Plumbing'
  | 'Other';

export type ConditionRating =
  | 'Good'
  | 'Minor Damage'
  | 'Major Damage'
  | 'Not Applicable';

export type ComparisonLabel =
  | 'No reported change'
  | 'Condition improved'
  | 'New damage reported'
  | 'Requires manual review';

export const USER_TYPES: UserType[] = [
  'Student',
  'Working Professional',
  'PG Resident',
  'Flat Tenant',
  'Other',
];

export const PROPERTY_TYPES: PropertyType[] = [
  'PG',
  'Hostel',
  'Independent Room',
  'Apartment',
  'Shared Flat',
  'Other',
];

export const INSPECTION_CATEGORIES: InspectionCategory[] = [
  'Walls and Paint',
  'Doors and Windows',
  'Furniture',
  'Electrical Fittings',
  'Floor and Ceiling',
  'Bathroom and Plumbing',
  'Other',
];

export const CONDITION_RATINGS: ConditionRating[] = [
  'Good',
  'Minor Damage',
  'Major Damage',
  'Not Applicable',
];

export const DEFAULT_ROOMS_BY_PROPERTY_TYPE: Record<PropertyType, string[]> = {
  PG: ['Main Room', 'Attached Bathroom', 'Shared Corridor / Balcony'],
  Hostel: ['Hostel Room', 'Study Desk & Wardrobe', 'Washroom'],
  'Independent Room': ['Main Room', 'Bathroom', 'Kitchenette'],
  Apartment: ['Living Room', 'Master Bedroom', 'Kitchen', 'Bathroom'],
  'Shared Flat': ['Private Bedroom', 'Shared Living Room', 'Kitchen', 'Bathroom'],
  Other: ['Main Area', 'Bathroom'],
};

export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  PIN_PATTERN: /^[0-9]{6}$/,
  MAX_FULL_NAME: 120,
  MAX_CITY: 100,
  MAX_STATE: 100,
  MAX_PHONE: 30,
  MAX_PROPERTY_NAME: 140,
  MAX_ADDRESS: 300,
  MAX_ROOM_NUMBER: 50,
  MAX_LANDLORD_NAME: 120,
  MAX_EMAIL: 200,
  MAX_OWNER_NOTES: 500,
  MAX_ROOMMATES: 15,
  MAX_ROOMMATE_ROOM_OR_BED: 80,
  MAX_ROOMMATE_OCCUPATION: 100,
  MAX_EMERGENCY_CONTACT: 120,
  MAX_OVERALL_NOTES: 4000,
  MAX_REVIEWED_SUMMARY: 5000,
  MAX_PHOTO_DESC: 500,
  MAX_ROOMS: 20,
  MAX_PHOTO_SIZE_BYTES: 10 * 1024 * 1024,
  ALLOWED_PHOTO_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp'] as const,
};

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  userType: UserType;
  city: string;
  state?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoommateEntry {
  id: string;
  fullName: string;
  phone?: string;
  email?: string;
  roomOrBed?: string;
  moveInDate?: string;
  occupation?: string;
  emergencyContact?: string;
}

export interface PropertyRecord {
  propertyId: string;
  userId: string;
  propertyName: string;
  propertyType: PropertyType;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  roomNumber: string;
  landlordName?: string;
  ownerPhone?: string;
  ownerEmail?: string;
  ownerAddress?: string;
  ownerNotes?: string;
  lastNotifiedAt?: string;
  lastNotifiedRecipients?: string[];
  roommates?: RoommateEntry[];
  moveInDate: string;
  monthlyRent?: number;
  securityDeposit?: number;
  rooms: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChecklistItem {
  category: InspectionCategory;
  condition: ConditionRating;
  notes: string;
  existingDamageMarked: boolean;
}

export interface RoomInspection {
  roomName: string;
  items: ChecklistItem[];
}

export interface InspectionRecord {
  inspectionId: string;
  userId: string;
  propertyId: string;
  inspectionType: InspectionType;
  inspectionDate: string;
  roomDetails: RoomInspection[];
  overallNotes: string;
  reviewedSummary?: string;
  status: InspectionStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PhotoEvidenceRecord {
  photoId: string;
  userId: string;
  propertyId: string;
  inspectionId: string;
  roomName: string;
  category: InspectionCategory;
  imageStoragePath: string;
  downloadUrl: string;
  description: string;
  inspectionDate: string;
  captureTimestamp?: string;
  fileSizeBytes: number;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  uploadedAt?: unknown;
}

export interface ReportRecord {
  reportId: string;
  userId: string;
  propertyId: string;
  inspectionId: string;
  reportStatus: 'generated' | 'regenerated';
  photoCount: number;
  generatedAt?: unknown;
}

export interface ComparisonNoteRecord {
  comparisonId: string;
  userId: string;
  propertyId: string;
  moveInInspectionId: string;
  moveOutInspectionId: string;
  explanations: Record<string, string>;
  overallExplanation: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SmartInspectionSummary {
  conciseSummary: string;
  reportedIssues: string[];
  areasForManualReview: string[];
  documentationImprovements: string[];
}
