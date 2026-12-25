export type StudioId =
  | 'warner'
  | 'fleischer'
  | 'disney'
  | 'peanuts'
  | 'pink_panther'
  | 'tom_jerry'
  | 'flintstones'
  | 'klassiek';

export type CharacterId =
  | 'bugs_bunny'
  | 'daffy_duck'
  | 'porky_pig'
  | 'road_runner'
  | 'tweety_sylvester'
  | 'mickey_mouse'
  | 'donald_duck'
  | 'goofy'
  | 'dagobert_duck'
  | 'popeye'
  | 'betty_boop'
  | 'superman'
  | 'snoopy'
  | 'pink_panther'
  | 'tom_jerry'
  | 'flintstones';

export type ThemeId =
  | 'kerst'
  | 'halloween'
  | 'zomer'
  | 'muziek'
  | 'dieren'
  | 'overig';

export type SourcePlatform =
  | 'supercartoons'
  | 'internet_archive'
  | 'wikimedia'
  | 'peertube'
  | 'vimeo';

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
  character: CharacterId | 'alle';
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
  tom_jerry: 'Tom & Jerry',
  flintstones: 'The Flintstones',
  klassiek: 'Overige klassiekers',
};

export const CHARACTER_LABELS: Record<CharacterId, string> = {
  bugs_bunny: 'Bugs Bunny',
  daffy_duck: 'Daffy Duck',
  porky_pig: 'Porky Pig',
  road_runner: 'Road Runner & Coyote',
  tweety_sylvester: 'Tweety & Sylvester',
  mickey_mouse: 'Mickey Mouse',
  donald_duck: 'Donald Duck',
  goofy: 'Goofy',
  dagobert_duck: 'Dagobert Duck',
  popeye: 'Popeye',
  betty_boop: 'Betty Boop',
  superman: 'Superman',
  snoopy: 'Snoopy & Charlie Brown',
  pink_panther: 'Pink Panther',
  tom_jerry: 'Tom & Jerry',
  flintstones: 'The Flintstones',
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
  supercartoons: 'SuperCartoons',
  internet_archive: 'Internet Archive',
  wikimedia: 'Wikimedia',
  peertube: 'PeerTube',
  vimeo: 'Vimeo',
};
