export type StudioId =
  | 'warner'
  | 'fleischer'
  | 'disney'
  | 'peanuts'
  | 'pink_panther';

export type ThemeId =
  | 'kerst'
  | 'halloween'
  | 'zomer'
  | 'muziek'
  | 'dieren'
  | 'overig';

export type SourcePlatform = 'internet_archive' | 'wikimedia' | 'peertube';

export interface MediaStreamOption {
  url: string;
  type: string;
}

export interface CartoonSource {
  platform: SourcePlatform;
  videoId: string;
  embedUrl: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  mediaStreams?: MediaStreamOption[];
}

export interface RawCartoonEntry {
  title: string;
  description: string;
  studio: StudioId;
  source: CartoonSource;
  thumbnailUrl?: string;
}

export interface CartoonItem {
  id: string;
  normalizedTitle: string;
  title: string;
  description: string;
  studio: StudioId;
  themes: ThemeId[];
  thumbnailUrl: string;
  sources: CartoonSource[];
  addedAt: number;
  lastVerifiedAt?: number;
}

export interface CatalogSyncStats {
  lastVerifiedAt: number;
  addedCount: number;
  removedCount: number;
  verifiedCount: number;
}

export interface CatalogSnapshot {
  cartoons: CartoonItem[];
  lastUpdated: number;
  syncStats?: CatalogSyncStats;
  storageSource?: 'firestore' | 'localStorage';
}

export type SourceStatus = 'idle' | 'loading' | 'done' | 'skipped' | 'error';

export interface SourceProgress {
  platform: SourcePlatform;
  label: string;
  status: SourceStatus;
  count: number;
  message?: string;
}

export interface FilterState {
  search: string;
  studio: StudioId | 'alle';
  theme: ThemeId | 'alle';
  source: SourcePlatform | 'alle';
  favoritesOnly: boolean;
}

export const STUDIO_LABELS: Record<StudioId, string> = {
  warner: 'Warner Bros.',
  fleischer: 'Fleischer',
  disney: 'Disney',
  peanuts: 'Snoopy / Peanuts',
  pink_panther: 'Pink Panther',
};

export const THEME_LABELS: Record<ThemeId, string> = {
  kerst: 'Kerst',
  halloween: 'Halloween',
  zomer: 'Zomer',
  muziek: 'Muziek',
  dieren: 'Dieren',
  overig: 'Overig',
};

export const PLATFORM_LABELS: Record<SourcePlatform, string> = {
  internet_archive: 'Internet Archive',
  wikimedia: 'Wikimedia',
  peertube: 'PeerTube',
};
