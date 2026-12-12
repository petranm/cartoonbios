/**
 * Phase 0 Payload-First Security Test Specification for Het Klassieke Cartoon Theater.
 * Verifies the "Dirty Dozen" adversarial payloads documented in security_spec.md
 * against the Firestore security rules in firestore.rules.
 */

export interface AdversarialPayloadCase {
  id: number;
  name: string;
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

const VALID_CARTOON_PAYLOAD = {
  id: 'bugs-bunny-sample-1a2b',
  normalizedTitle: 'bugs bunny sample',
  title: 'Bugs Bunny Sample',
  description: 'Klassieke Warner Bros. cartoon.',
  studio: 'warner',
  themes: ['dieren'],
  thumbnailUrl: 'https://archive.org/services/img/sample',
  sources: [
    {
      platform: 'internet_archive',
      videoId: 'sample',
      embedUrl: 'https://archive.org/embed/sample',
    },
  ],
  isPublic: true,
  addedAt: 1734000000000,
  lastVerifiedAt: 1734000000000,
  createdAt: '__SERVER_TIMESTAMP__',
  updatedAt: '__SERVER_TIMESTAMP__',
};

export const DIRTY_DOZEN_CASES: AdversarialPayloadCase[] = [
  {
    id: 1,
    name: 'Unauthenticated cartoon create',
    operation: 'create',
    path: '/cartoons/bugs-bunny-sample-1a2b',
    auth: null,
    payload: VALID_CARTOON_PAYLOAD,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Non-admin authenticated cartoon create',
    operation: 'create',
    path: '/cartoons/bugs-bunny-sample-1a2b',
    auth: { uid: 'viewer-1', email: 'viewer@example.com', email_verified: true },
    payload: VALID_CARTOON_PAYLOAD,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Spoofed admin email with email_verified=false',
    operation: 'create',
    path: '/cartoons/bugs-bunny-sample-1a2b',
    auth: { uid: 'spoof-1', email: 'petran.han@gmail.com', email_verified: false },
    payload: VALID_CARTOON_PAYLOAD,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow/ghost field injection on create',
    operation: 'create',
    path: '/cartoons/bugs-bunny-sample-1a2b',
    auth: { uid: 'admin-1', email: 'petran.han@gmail.com', email_verified: true },
    payload: { ...VALID_CARTOON_PAYLOAD, isAdminOverride: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Document ID poisoning with invalid characters',
    operation: 'create',
    path: '/cartoons/bad$id',
    auth: { uid: 'admin-1', email: 'petran.han@gmail.com', email_verified: true },
    payload: { ...VALID_CARTOON_PAYLOAD, id: 'bad$id' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Document ID mismatch between path and payload.id',
    operation: 'create',
    path: '/cartoons/bugs-bunny-sample-1a2b',
    auth: { uid: 'admin-1', email: 'petran.han@gmail.com', email_verified: true },
    payload: { ...VALID_CARTOON_PAYLOAD, id: 'daffy-duck-9z9z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Invalid studio enum value',
    operation: 'create',
    path: '/cartoons/bugs-bunny-sample-1a2b',
    auth: { uid: 'admin-1', email: 'petran.han@gmail.com', email_verified: true },
    payload: { ...VALID_CARTOON_PAYLOAD, studio: 'dreamworks' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unbounded sources array (> 3 items)',
    operation: 'create',
    path: '/cartoons/bugs-bunny-sample-1a2b',
    auth: { uid: 'admin-1', email: 'petran.han@gmail.com', email_verified: true },
    payload: {
      ...VALID_CARTOON_PAYLOAD,
      sources: [
        VALID_CARTOON_PAYLOAD.sources[0],
        VALID_CARTOON_PAYLOAD.sources[0],
        VALID_CARTOON_PAYLOAD.sources[0],
        VALID_CARTOON_PAYLOAD.sources[0],
      ],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-forged timestamp (createdAt != request.time)',
    operation: 'create',
    path: '/cartoons/bugs-bunny-sample-1a2b',
    auth: { uid: 'admin-1', email: 'petran.han@gmail.com', email_verified: true },
    payload: { ...VALID_CARTOON_PAYLOAD, createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable addedAt tampering on update',
    operation: 'update',
    path: '/cartoons/bugs-bunny-sample-1a2b',
    auth: { uid: 'admin-1', email: 'petran.han@gmail.com', email_verified: true },
    payload: { addedAt: 1, updatedAt: '__SERVER_TIMESTAMP__' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Non-singleton metadata document creation',
    operation: 'create',
    path: '/catalog_meta/rogue',
    auth: { uid: 'admin-1', email: 'petran.han@gmail.com', email_verified: true },
    payload: {
      isPublic: true,
      schemaVersion: 6,
      lastUpdated: 1734000000000,
      lastVerifiedAt: 1734000000000,
      totalCount: 1,
      addedCount: 1,
      removedCount: 0,
      verifiedCount: 1,
      updatedByUid: 'admin-1',
      updatedAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-assigned admin privilege escalation',
    operation: 'create',
    path: '/admins/viewer-1',
    auth: { uid: 'viewer-1', email: 'viewer@example.com', email_verified: true },
    payload: { role: 'admin', createdAt: '__SERVER_TIMESTAMP__' },
    expected: 'PERMISSION_DENIED',
  },
];
