import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseEnabled,
  OperationType,
} from '../firebase';
import {
  CartoonItem,
  CartoonSource,
  CatalogSnapshot,
  CatalogSyncStats,
  StudioId,
  ThemeId,
} from '../types/cartoon';
import { classifyThemes } from './dedupeService';

const CATALOG_SCHEMA_VERSION = 8;
const LOCAL_CATALOG_KEY = 'klassiek_cartoon_theater_catalog_v8';
const LOCAL_FAVORITES_KEY = 'klassiek_cartoon_theater_favorites_v1';
const LOCAL_PLAYLIST_KEY = 'klassiek_cartoon_theater_playlist_v1';

const CARTOONS_COLLECTION = 'cartoons';
const META_COLLECTION = 'catalog_meta';
const META_DOC_ID = 'main';

const VALID_STUDIOS = new Set<StudioId>([
  'warner',
  'fleischer',
  'disney',
  'peanuts',
  'pink_panther',
  'tom_jerry',
  'flintstones',
  'klassiek',
]);
const VALID_THEMES = new Set<ThemeId>([
  'kerst',
  'halloween',
  'zomer',
  'muziek',
  'dieren',
  'overig',
]);
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

// Track document IDs known to exist in Firestore so diff-based syncs use create vs update accurately
let knownFirestoreIds = new Set<string>();
let knownFirestoreLoaded = false;

export function isFirebaseConfigured(): boolean {
  return isFirebaseEnabled && Boolean(db);
}

export function getStorageMode(): 'firebase' | 'localStorage' {
  return isFirebaseConfigured() ? 'firebase' : 'localStorage';
}

function sanitizeId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned.length >= 2 && VALID_ID_REGEX.test(cleaned)
    ? cleaned
    : `cartoon-${Math.abs(
        rawId.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0)
      ).toString(36)}`;
}

function sanitizeSource(src: CartoonSource): CartoonSource {
  const clean: CartoonSource = {
    platform: src.platform,
    videoId: String(src.videoId || '').slice(0, 300),
    embedUrl: String(src.embedUrl || '').slice(0, 800),
  };
  if (typeof src.thumbnailUrl === 'string' && src.thumbnailUrl.length > 0) {
    clean.thumbnailUrl = src.thumbnailUrl.slice(0, 800);
  }
  if (
    typeof src.durationSeconds === 'number' &&
    Number.isFinite(src.durationSeconds) &&
    src.durationSeconds >= 0
  ) {
    clean.durationSeconds = Math.round(src.durationSeconds);
  }
  if (Array.isArray(src.mediaStreams) && src.mediaStreams.length > 0) {
    clean.mediaStreams = src.mediaStreams.slice(0, 4).map((m) => ({
      url: String(m.url || '').slice(0, 800),
      type: String(m.type || 'video/mp4').slice(0, 80),
    }));
  }
  return clean;
}

function sanitizeCartoon(item: CartoonItem, fallbackNow: number) {
  const id = sanitizeId(item.id);
  const studio: StudioId = VALID_STUDIOS.has(item.studio)
    ? item.studio
    : 'warner';
  const filteredThemes = (item.themes || []).filter((t) => VALID_THEMES.has(t));
  const themes: ThemeId[] =
    filteredThemes.length > 0 ? filteredThemes.slice(0, 6) : ['overig'];
  const sources = (item.sources || []).slice(0, 5).map(sanitizeSource);

  const normalizedTitle = (item.normalizedTitle || item.title || 'cartoon')
    .trim()
    .slice(0, 220);
  const title = (item.title || 'Onbekende cartoon').trim().slice(0, 240);
  const description = (item.description || '').trim().slice(0, 500);
  const thumbnailUrl = (item.thumbnailUrl || '').trim().slice(0, 800);
  const addedAt = Math.max(1, Math.floor(item.addedAt || fallbackNow));
  const lastVerifiedAt = Math.max(
    1,
    Math.floor(item.lastVerifiedAt || fallbackNow)
  );

  return {
    id,
    normalizedTitle: normalizedTitle.length >= 1 ? normalizedTitle : 'cartoon',
    title: title.length >= 1 ? title : 'Onbekende cartoon',
    description,
    studio,
    themes,
    thumbnailUrl,
    sources,
    isPublic: true as const,
    addedAt,
    lastVerifiedAt,
  };
}

function cartoonsDiffer(a: CartoonItem, b: CartoonItem): boolean {
  if (
    a.title !== b.title ||
    a.normalizedTitle !== b.normalizedTitle ||
    a.description !== b.description ||
    a.studio !== b.studio ||
    a.thumbnailUrl !== b.thumbnailUrl
  ) {
    return true;
  }
  if (a.themes.join('|') !== b.themes.join('|')) return true;
  if (a.sources.length !== b.sources.length) return true;
  for (let i = 0; i < a.sources.length; i += 1) {
    const sa = a.sources[i];
    const sb = b.sources[i];
    if (
      sa.platform !== sb.platform ||
      sa.videoId !== sb.videoId ||
      sa.embedUrl !== sb.embedUrl
    ) {
      return true;
    }
  }
  return false;
}

function readLocalCatalog(): CatalogSnapshot {
  try {
    const raw = localStorage.getItem(LOCAL_CATALOG_KEY);
    if (!raw) {
      return { cartoons: [], lastUpdated: 0, storageSource: 'localStorage' };
    }
    const parsed = JSON.parse(raw) as Partial<CatalogSnapshot>;
    return {
      cartoons: Array.isArray(parsed.cartoons) ? parsed.cartoons : [],
      lastUpdated:
        typeof parsed.lastUpdated === 'number' ? parsed.lastUpdated : 0,
      syncStats: parsed.syncStats,
      storageSource: parsed.storageSource ?? 'localStorage',
    };
  } catch {
    return { cartoons: [], lastUpdated: 0, storageSource: 'localStorage' };
  }
}

function writeLocalCatalog(snapshot: CatalogSnapshot): void {
  try {
    localStorage.setItem(LOCAL_CATALOG_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore localStorage quota errors silently
  }
}

function isPermissionDeniedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('permission-denied') ||
    msg.includes('Missing or insufficient permissions')
  );
}

/**
 * Quota-efficient Firestore catalog loader:
 * 1. Reads singleton /catalog_meta/main (1 read).
 * 2. If local cache already matches remote lastUpdated, serves immediately from cache (0 extra reads).
 * 3. Otherwise loads verified public cartoons from /cartoons where isPublic == true.
 */
export async function loadCatalog(): Promise<CatalogSnapshot> {
  const local = readLocalCatalog();

  if (!db) {
    return local;
  }

  try {
    const metaRef = doc(db, META_COLLECTION, META_DOC_ID);
    const metaSnap = await getDoc(metaRef);

    if (!metaSnap.exists()) {
      knownFirestoreIds = new Set<string>();
      knownFirestoreLoaded = true;
      return local;
    }

    const meta = metaSnap.data() as {
      schemaVersion?: number;
      lastUpdated?: number;
      lastVerifiedAt?: number;
      totalCount?: number;
      addedCount?: number;
      removedCount?: number;
      verifiedCount?: number;
    };

    const remoteLastUpdated =
      typeof meta.lastUpdated === 'number' ? meta.lastUpdated : 0;
    const syncStats: CatalogSyncStats = {
      lastVerifiedAt:
        typeof meta.lastVerifiedAt === 'number'
          ? meta.lastVerifiedAt
          : remoteLastUpdated,
      addedCount: typeof meta.addedCount === 'number' ? meta.addedCount : 0,
      removedCount:
        typeof meta.removedCount === 'number' ? meta.removedCount : 0,
      verifiedCount:
        typeof meta.verifiedCount === 'number' ? meta.verifiedCount : 0,
    };

    // Fast path: local cache already matches Firestore's latest version
    if (
      remoteLastUpdated > 0 &&
      local.storageSource === 'firestore' &&
      local.lastUpdated === remoteLastUpdated &&
      local.cartoons.length > 0 &&
      (meta.totalCount === undefined || meta.totalCount === local.cartoons.length)
    ) {
      knownFirestoreIds = new Set(local.cartoons.map((c) => sanitizeId(c.id)));
      knownFirestoreLoaded = true;
      return {
        ...local,
        syncStats,
        storageSource: 'firestore',
      };
    }

    // Load all verified public cartoons from Firestore (bounded query satisfying Pillar 8)
    const cartoonsQuery = query(
      collection(db, CARTOONS_COLLECTION),
      where('isPublic', '==', true),
      limit(5000)
    );
    const querySnap = await getDocs(cartoonsQuery);
    const remoteCartoons: CartoonItem[] = [];
    const remoteIds = new Set<string>();

    querySnap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<CartoonItem>;
      if (!data.id || !data.title || !Array.isArray(data.sources) || data.sources.length === 0) {
        return;
      }
      remoteIds.add(docSnap.id);
      const studio: StudioId = VALID_STUDIOS.has(data.studio as StudioId)
        ? (data.studio as StudioId)
        : 'warner';
      const description = data.description || '';
      remoteCartoons.push({
        id: data.id,
        normalizedTitle: data.normalizedTitle || data.title.toLowerCase(),
        title: data.title,
        description,
        studio,
        themes: classifyThemes(data.title, description, studio),
        thumbnailUrl: data.thumbnailUrl || '',
        sources: data.sources,
        addedAt: typeof data.addedAt === 'number' ? data.addedAt : Date.now(),
        lastVerifiedAt:
          typeof data.lastVerifiedAt === 'number'
            ? data.lastVerifiedAt
            : remoteLastUpdated,
      });
    });

    // Sort SuperCartoons -> Archive -> Wikimedia -> PeerTube -> Vimeo, then alphabetical
    remoteCartoons.sort((a, b) => {
      const rank = (item: CartoonItem) => {
        if (item.sources.some((s) => s.platform === 'supercartoons')) return 4;
        if (item.sources.some((s) => s.platform === 'internet_archive')) return 3;
        if (item.sources.some((s) => s.platform === 'wikimedia')) return 2;
        if (item.sources.some((s) => s.platform === 'peertube')) return 1;
        return 0;
      };
      const diff = rank(b) - rank(a);
      if (diff !== 0) return diff;
      return a.title.localeCompare(b.title, 'nl');
    });

    knownFirestoreIds = remoteIds;
    knownFirestoreLoaded = true;

    const snapshot: CatalogSnapshot = {
      cartoons: remoteCartoons,
      lastUpdated: remoteLastUpdated,
      syncStats,
      storageSource: 'firestore',
    };
    writeLocalCatalog(snapshot);
    return snapshot;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        handleFirestoreError(error, OperationType.LIST, CARTOONS_COLLECTION);
      } catch {
        // Fallback to local cache so visitors can still watch cartoons
      }
    }
    return local;
  }
}

export interface FirestoreSyncResult {
  syncedToFirestore: boolean;
  writtenCount: number;
  deletedCount: number;
  errorMessage?: string;
}

/**
 * Diff-based synchronization to Firestore:
 * - Always updates local cache immediately.
 * - When called by a verified curator admin, computes exact creates, updates, and deletes
 *   and commits them in atomic writeBatches (max 400 ops/batch), then updates /catalog_meta/main.
 */
export async function syncCatalogToFirestore(params: {
  previousCartoons: CartoonItem[];
  nextCartoons: CartoonItem[];
  lastUpdated: number;
  syncStats: CatalogSyncStats;
  canWriteFirestore: boolean;
}): Promise<FirestoreSyncResult> {
  const {
    previousCartoons,
    nextCartoons,
    lastUpdated,
    syncStats,
    canWriteFirestore,
  } = params;

  const fallbackSnapshot: CatalogSnapshot = {
    cartoons: nextCartoons,
    lastUpdated,
    syncStats,
    storageSource: canWriteFirestore && db ? 'firestore' : 'localStorage',
  };
  writeLocalCatalog(fallbackSnapshot);

  if (!db || !canWriteFirestore || !auth?.currentUser) {
    return { syncedToFirestore: false, writtenCount: 0, deletedCount: 0 };
  }

  const uid = auth.currentUser.uid;
  const now = lastUpdated || Date.now();

  try {
    // Ensure we have the live set of document IDs in Firestore before computing create vs update
    if (!knownFirestoreLoaded) {
      const existingSnap = await getDocs(
        query(
          collection(db, CARTOONS_COLLECTION),
          where('isPublic', '==', true),
          limit(5000)
        )
      );
      knownFirestoreIds = new Set<string>();
      existingSnap.forEach((d) => knownFirestoreIds.add(d.id));
      knownFirestoreLoaded = true;
    }

    const prevById = new Map<string, CartoonItem>();
    for (const item of previousCartoons) {
      prevById.set(sanitizeId(item.id), item);
    }

    const nextById = new Map<string, CartoonItem>();
    for (const item of nextCartoons) {
      const cleanId = sanitizeId(item.id);
      if (item.sources.length > 0) {
        nextById.set(cleanId, { ...item, id: cleanId });
      }
    }

    type BatchOp =
      | { type: 'create'; id: string; item: CartoonItem }
      | { type: 'update'; id: string; item: CartoonItem }
      | { type: 'delete'; id: string };

    const ops: BatchOp[] = [];

    for (const [id, nextItem] of nextById.entries()) {
      if (!knownFirestoreIds.has(id)) {
        ops.push({ type: 'create', id, item: nextItem });
      } else {
        const prevItem = prevById.get(id);
        if (!prevItem || cartoonsDiffer(prevItem, nextItem)) {
          ops.push({ type: 'update', id, item: nextItem });
        }
      }
    }

    for (const existingId of knownFirestoreIds) {
      if (!nextById.has(existingId)) {
        ops.push({ type: 'delete', id: existingId });
      }
    }

    let writtenCount = 0;
    let deletedCount = 0;

    // Commit in batches of 350 to stay safely beneath Firestore's 500-op batch limit
    const BATCH_LIMIT = 350;
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const slice = ops.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);

      for (const op of slice) {
        const ref = doc(db, CARTOONS_COLLECTION, op.id);
        if (op.type === 'create') {
          const clean = sanitizeCartoon(op.item, now);
          batch.set(ref, {
            ...clean,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          writtenCount += 1;
        } else if (op.type === 'update') {
          const clean = sanitizeCartoon(op.item, now);
          // Only mutate keys allowed by affectedKeys().hasOnly(...) in firestore.rules
          batch.update(ref, {
            normalizedTitle: clean.normalizedTitle,
            title: clean.title,
            description: clean.description,
            studio: clean.studio,
            themes: clean.themes,
            thumbnailUrl: clean.thumbnailUrl,
            sources: clean.sources,
            lastVerifiedAt: clean.lastVerifiedAt,
            updatedAt: serverTimestamp(),
          });
          writtenCount += 1;
        } else {
          batch.delete(ref);
          deletedCount += 1;
        }
      }

      await batch.commit();
    }

    // Update singleton /catalog_meta/main
    const metaRef = doc(db, META_COLLECTION, META_DOC_ID);
    const metaSnap = await getDoc(metaRef);
    const totalCount = nextById.size;
    const metaMutableFields = {
      schemaVersion: CATALOG_SCHEMA_VERSION,
      lastUpdated: Math.floor(now),
      lastVerifiedAt: Math.floor(syncStats.lastVerifiedAt || now),
      totalCount,
      addedCount: Math.max(0, Math.floor(syncStats.addedCount)),
      removedCount: Math.max(
        0,
        Math.floor(Math.max(syncStats.removedCount, deletedCount))
      ),
      verifiedCount: Math.max(0, Math.floor(syncStats.verifiedCount)),
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    };

    if (metaSnap.exists()) {
      await updateDoc(metaRef, metaMutableFields);
    } else {
      await setDoc(metaRef, {
        isPublic: true,
        ...metaMutableFields,
      });
    }

    knownFirestoreIds = new Set(nextById.keys());
    knownFirestoreLoaded = true;

    writeLocalCatalog({
      cartoons: Array.from(nextById.values()),
      lastUpdated: now,
      syncStats: {
        ...syncStats,
        removedCount: Math.max(syncStats.removedCount, deletedCount),
      },
      storageSource: 'firestore',
    });

    return { syncedToFirestore: true, writtenCount, deletedCount };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, CARTOONS_COLLECTION);
    } catch (wrapped) {
      return {
        syncedToFirestore: false,
        writtenCount: 0,
        deletedCount: 0,
        errorMessage:
          wrapped instanceof Error ? wrapped.message : String(error),
      };
    }
  }
}

export async function pruneCartoonInFirestore(
  cartoonId: string,
  updatedCartoon: CartoonItem | null,
  canWriteFirestore: boolean
): Promise<void> {
  if (!db || !canWriteFirestore || !auth?.currentUser) return;
  const cleanId = sanitizeId(cartoonId);
  const ref = doc(db, CARTOONS_COLLECTION, cleanId);

  try {
    if (!updatedCartoon) {
      await deleteDoc(ref);
      knownFirestoreIds.delete(cleanId);
    } else {
      const clean = sanitizeCartoon(updatedCartoon, Date.now());
      await updateDoc(ref, {
        normalizedTitle: clean.normalizedTitle,
        title: clean.title,
        description: clean.description,
        studio: clean.studio,
        themes: clean.themes,
        thumbnailUrl: clean.thumbnailUrl,
        sources: clean.sources,
        lastVerifiedAt: clean.lastVerifiedAt,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    try {
      handleFirestoreError(
        error,
        updatedCartoon ? OperationType.UPDATE : OperationType.DELETE,
        `${CARTOONS_COLLECTION}/${cleanId}`
      );
    } catch {
      // Logged via handleFirestoreError
    }
  }
}

export async function clearCatalog(canWriteFirestore = false): Promise<void> {
  try {
    localStorage.removeItem(LOCAL_CATALOG_KEY);
  } catch {
    // Ignore
  }

  if (!db || !canWriteFirestore || !auth?.currentUser) return;

  try {
    const snap = await getDocs(
      query(
        collection(db, CARTOONS_COLLECTION),
        where('isPublic', '==', true),
        limit(5000)
      )
    );
    const ids = snap.docs.map((d) => d.id);
    for (let i = 0; i < ids.length; i += 350) {
      const batch = writeBatch(db);
      for (const id of ids.slice(i, i + 350)) {
        batch.delete(doc(db, CARTOONS_COLLECTION, id));
      }
      await batch.commit();
    }

    const metaRef = doc(db, META_COLLECTION, META_DOC_ID);
    const metaSnap = await getDoc(metaRef);
    const resetFields = {
      schemaVersion: CATALOG_SCHEMA_VERSION,
      lastUpdated: 0,
      lastVerifiedAt: 0,
      totalCount: 0,
      addedCount: 0,
      removedCount: ids.length,
      verifiedCount: 0,
      updatedByUid: auth.currentUser.uid,
      updatedAt: serverTimestamp(),
    };
    if (metaSnap.exists()) {
      await updateDoc(metaRef, resetFields);
    } else {
      await setDoc(metaRef, { isPublic: true, ...resetFields });
    }
    knownFirestoreIds = new Set<string>();
    knownFirestoreLoaded = true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.DELETE, CARTOONS_COLLECTION);
    } catch {
      // Logged via handleFirestoreError
    }
  }
}

export function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

export function saveFavorites(ids: string[]): void {
  try {
    localStorage.setItem(LOCAL_FAVORITES_KEY, JSON.stringify(ids));
  } catch {
    // Ignore
  }
}

export function loadPlaylist(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_PLAYLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

export function savePlaylist(ids: string[]): void {
  try {
    localStorage.setItem(LOCAL_PLAYLIST_KEY, JSON.stringify(ids));
  } catch {
    // Ignore
  }
}
