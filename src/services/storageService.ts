import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  Firestore,
} from 'firebase/firestore';
import { CartoonItem, CatalogSnapshot } from '../types/cartoon';

const LOCAL_CATALOG_KEY = 'klassiek_cartoon_theater_catalog_v5';
const LOCAL_FAVORITES_KEY = 'klassiek_cartoon_theater_favorites_v1';
const LOCAL_PLAYLIST_KEY = 'klassiek_cartoon_theater_playlist_v1';
const LOCAL_YT_KEY = 'klassiek_cartoon_theater_youtube_key_v1';
const LOCAL_DM_PLAYER_ID_KEY = 'klassiek_cartoon_theater_dailymotion_player_id_v1';

const FIRESTORE_COLLECTION = 'cartoon_theater';
const FIRESTORE_DOC_ID = 'catalog_main_v5';

let cachedDb: Firestore | null = null;
let firebaseInitAttempted = false;

export function isFirebaseConfigured(): boolean {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  return Boolean(
    typeof apiKey === 'string' &&
      apiKey.trim().length > 0 &&
      typeof projectId === 'string' &&
      projectId.trim().length > 0
  );
}

function getFirestoreDb(): Firestore | null {
  if (!isFirebaseConfigured()) return null;
  if (cachedDb) return cachedDb;
  if (firebaseInitAttempted) return null;

  firebaseInitAttempted = true;
  try {
    const firebaseConfig = {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    };

    const app: FirebaseApp =
      getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    cachedDb = getFirestore(app);
    return cachedDb;
  } catch {
    return null;
  }
}

export function getStorageMode(): 'firebase' | 'localStorage' {
  return getFirestoreDb() ? 'firebase' : 'localStorage';
}

function readLocalCatalog(): CatalogSnapshot {
  try {
    const raw = localStorage.getItem(LOCAL_CATALOG_KEY);
    if (!raw) return { cartoons: [], lastUpdated: 0 };
    const parsed = JSON.parse(raw) as Partial<CatalogSnapshot>;
    return {
      cartoons: Array.isArray(parsed.cartoons) ? parsed.cartoons : [],
      lastUpdated:
        typeof parsed.lastUpdated === 'number' ? parsed.lastUpdated : 0,
    };
  } catch {
    return { cartoons: [], lastUpdated: 0 };
  }
}

function writeLocalCatalog(snapshot: CatalogSnapshot): void {
  try {
    localStorage.setItem(LOCAL_CATALOG_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors silently
  }
}

export async function loadCatalog(): Promise<CatalogSnapshot> {
  const db = getFirestoreDb();
  if (db) {
    try {
      const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data() as Partial<CatalogSnapshot>;
        const snapshot: CatalogSnapshot = {
          cartoons: Array.isArray(data.cartoons) ? data.cartoons : [],
          lastUpdated:
            typeof data.lastUpdated === 'number' ? data.lastUpdated : 0,
        };
        writeLocalCatalog(snapshot);
        return snapshot;
      }
    } catch {
      // Fall back silently to localStorage if Firestore read fails
    }
  }

  return readLocalCatalog();
}

export async function saveCatalog(
  cartoons: CartoonItem[],
  lastUpdated: number
): Promise<void> {
  const snapshot: CatalogSnapshot = { cartoons, lastUpdated };
  writeLocalCatalog(snapshot);

  const db = getFirestoreDb();
  if (db) {
    try {
      const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
      await setDoc(ref, snapshot);
    } catch {
      // Keep localStorage copy even if Firestore write fails
    }
  }
}

export async function clearCatalog(): Promise<void> {
  try {
    localStorage.removeItem(LOCAL_CATALOG_KEY);
  } catch {
    // Ignore
  }

  const db = getFirestoreDb();
  if (db) {
    try {
      const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
      await setDoc(ref, { cartoons: [], lastUpdated: 0 });
    } catch {
      // Ignore
    }
  }
}

export function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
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
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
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

export function getEffectiveYouTubeApiKey(): string {
  try {
    const localKey = localStorage.getItem(LOCAL_YT_KEY);
    if (localKey && localKey.trim().length > 0) {
      return localKey.trim();
    }
  } catch {
    // Ignore
  }
  const envKey = import.meta.env.VITE_YOUTUBE_API_KEY;
  return typeof envKey === 'string' ? envKey.trim() : '';
}

export function getLocalYouTubeKeyOverride(): string {
  try {
    return localStorage.getItem(LOCAL_YT_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveLocalYouTubeKeyOverride(key: string): void {
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      localStorage.removeItem(LOCAL_YT_KEY);
    } else {
      localStorage.setItem(LOCAL_YT_KEY, trimmed);
    }
  } catch {
    // Ignore
  }
}

export function getEffectiveDailymotionPlayerId(): string {
  try {
    const localId = localStorage.getItem(LOCAL_DM_PLAYER_ID_KEY);
    if (localId && localId.trim().length > 0) {
      return localId.trim();
    }
  } catch {
    // Ignore
  }
  const envId = import.meta.env.VITE_DAILYMOTION_PLAYER_ID;
  return typeof envId === 'string' ? envId.trim() : '';
}

export function getLocalDailymotionPlayerIdOverride(): string {
  try {
    return localStorage.getItem(LOCAL_DM_PLAYER_ID_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveLocalDailymotionPlayerIdOverride(playerId: string): void {
  try {
    const trimmed = playerId.trim();
    if (!trimmed) {
      localStorage.removeItem(LOCAL_DM_PLAYER_ID_KEY);
    } else {
      localStorage.setItem(LOCAL_DM_PLAYER_ID_KEY, trimmed);
    }
  } catch {
    // Ignore
  }
}
