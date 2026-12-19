/**
 * Adversarial "Dirty Dozen" Security Rules Test Matrix for RentSafe.
 * Documents and verifies expected PERMISSION_DENIED outcomes against firestore.rules invariants.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  collection: 'users' | 'properties' | 'inspections' | 'photos' | 'reports' | 'comparisons';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actorUid: string | null;
  targetOwnerUid: string;
  payload: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedRule: string;
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated property read',
    collection: 'properties',
    operation: 'get',
    actorUid: null,
    targetOwnerUid: 'user_alice',
    payload: {},
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: 'isSignedIn() gate on /properties/{propertyId}',
  },
  {
    id: 2,
    name: 'Cross-user property get',
    collection: 'properties',
    operation: 'get',
    actorUid: 'user_bob',
    targetOwnerUid: 'user_alice',
    payload: {},
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: 'existing().userId == request.auth.uid',
  },
  {
    id: 3,
    name: 'Unfiltered list query across users',
    collection: 'properties',
    operation: 'list',
    actorUid: 'user_bob',
    targetOwnerUid: 'user_alice',
    payload: {},
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: 'resource.data.userId == request.auth.uid in allow list',
  },
  {
    id: 4,
    name: 'Identity spoofing on property creation',
    collection: 'properties',
    operation: 'create',
    actorUid: 'user_bob',
    targetOwnerUid: 'user_alice',
    payload: { propertyId: 'prop_1', userId: 'user_alice', propertyName: 'Spoofed Flat' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: 'data.userId == request.auth.uid in isValidProperty',
  },
  {
    id: 5,
    name: 'Shadow field injection on user profile',
    collection: 'users',
    operation: 'create',
    actorUid: 'user_bob',
    targetOwnerUid: 'user_bob',
    payload: { uid: 'user_bob', fullName: 'Bob', email: 'bob@example.com', isAdmin: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: 'data.keys().hasOnly([...]) rejects undeclared shadow fields',
  },
  {
    id: 6,
    name: 'Oversized document ID poisoning',
    collection: 'properties',
    operation: 'create',
    actorUid: 'user_bob',
    targetOwnerUid: 'user_bob',
    payload: { propertyId: 'x'.repeat(200) },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: 'isValidId(propertyId) enforces <= 128 chars and ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 7,
    name: 'Orphaned inspection referencing non-existent property',
    collection: 'inspections',
    operation: 'create',
    actorUid: 'user_bob',
    targetOwnerUid: 'user_bob',
    payload: { inspectionId: 'insp_1', userId: 'user_bob', propertyId: 'missing_prop' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: 'ownsProperty(incoming().propertyId) via exists() and get()',
  },
  {
    id: 8,
    name: 'Cross-tenant inspection linked to another user property',
    collection: 'inspections',
    operation: 'create',
    actorUid: 'user_bob',
    targetOwnerUid: 'user_alice',
    payload: { inspectionId: 'insp_2', userId: 'user_bob', propertyId: 'alice_prop_1' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: 'ownsProperty(incoming().propertyId) checks owner UID == request.auth.uid',
  },
  {
    id: 9,
    name: 'Terminal state tampering after inspection completed',
    collection: 'inspections',
    operation: 'update',
    actorUid: 'user_alice',
    targetOwnerUid: 'user_alice',
    payload: { status: 'draft', overallNotes: 'Altered after completion' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: "existing().status == 'draft' locks finalized inspections",
  },
  {
    id: 10,
    name: 'Forged client timestamp on photo upload',
    collection: 'photos',
    operation: 'create',
    actorUid: 'user_alice',
    targetOwnerUid: 'user_alice',
    payload: { uploadedAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: 'incoming().uploadedAt == request.time',
  },
  {
    id: 11,
    name: 'Unsupported MIME type on photo metadata',
    collection: 'photos',
    operation: 'create',
    actorUid: 'user_alice',
    targetOwnerUid: 'user_alice',
    payload: { mimeType: 'image/svg+xml', fileSizeBytes: 1024 },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: "data.mimeType in ['image/jpeg', 'image/png', 'image/webp']",
  },
  {
    id: 12,
    name: 'Value poisoning with 100KB propertyName string',
    collection: 'properties',
    operation: 'update',
    actorUid: 'user_alice',
    targetOwnerUid: 'user_alice',
    payload: { propertyName: 'A'.repeat(100000) },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedRule: 'isValidProperty() runs on update and caps propertyName.size() <= 140',
  },
];
