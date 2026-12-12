import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Film,
  Heart,
  ListVideo,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import {
  CartoonItem,
  FilterState,
  PLATFORM_LABELS,
  SourcePlatform,
  SourceProgress,
  STUDIO_LABELS,
  StudioId,
  THEME_LABELS,
  ThemeId,
} from '../types/cartoon';

export type DrawerTab = 'catalog' | 'playlist';

interface CatalogDrawerProps {
  isOpen: boolean;
  activeTab: DrawerTab;
  cartoons: CartoonItem[];
  filteredCartoons: CartoonItem[];
  playlistCartoons: CartoonItem[];
  playlistIds: Set<string>;
  selectedCartoonId: string | null;
  favorites: Set<string>;
  filters: FilterState;
  isMarathonMode: boolean;
  isIndexing: boolean;
  sourceProgress: SourceProgress[];
  lastUpdated: number;
  onClose: () => void;
  onTabChange: (tab: DrawerTab) => void;
  onFiltersChange: (next: FilterState) => void;
  onSelectCartoon: (cartoon: CartoonItem) => void;
  onToggleFavorite: (cartoonId: string) => void;
  onTogglePlaylistItem: (cartoonId: string) => void;
  onMovePlaylistItem: (index: number, direction: -1 | 1) => void;
  onPlayPlaylist: (startIndex?: number) => void;
  onClearPlaylist: () => void;
  onPlayRandom: () => void;
  onToggleMarathon: () => void;
  onRefreshIndex: () => void;
}

const STUDIO_OPTIONS: Array<{ value: StudioId | 'alle'; label: string }> = [
  { value: 'alle', label: 'Alle' },
  { value: 'warner', label: 'Warner Bros.' },
  { value: 'fleischer', label: 'Fleischer' },
  { value: 'disney', label: 'Disney' },
];

const THEME_OPTIONS: Array<{ value: ThemeId | 'alle'; label: string }> = [
  { value: 'alle', label: 'Alle' },
  { value: 'kerst', label: 'Kerst' },
  { value: 'halloween', label: 'Halloween' },
  { value: 'zomer', label: 'Zomer' },
  { value: 'muziek', label: 'Muziek' },
  { value: 'dieren', label: 'Dieren' },
  { value: 'overig', label: 'Overig' },
];

const SOURCE_OPTIONS: Array<{ value: SourcePlatform | 'alle'; label: string }> = [
  { value: 'alle', label: 'Alle' },
  { value: 'internet_archive', label: 'Internet Archive' },
  { value: 'dailymotion', label: 'Dailymotion' },
  { value: 'youtube', label: 'YouTube' },
];

interface CartoonCardProps {
  cartoon: CartoonItem;
  isSelected: boolean;
  isFavorite: boolean;
  isInPlaylist: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
  onTogglePlaylist: () => void;
}

const CartoonCard: React.FC<CartoonCardProps> = ({
  cartoon,
  isSelected,
  isFavorite,
  isInPlaylist,
  onSelect,
  onToggleFavorite,
  onTogglePlaylist,
}) => {
  const [imgError, setImgError] = useState(false);

  return (
    <article
      className={`group relative flex flex-col rounded-md overflow-hidden border transition-colors bg-[#181214] ${
        isSelected
          ? 'border-[#E0B44C] ring-1 ring-[#E0B44C]/50'
          : 'border-[#E0B44C]/16 hover:border-[#E0B44C]/45'
      }`}
    >
      {/* Thumbnail */}
      <div className="relative aspect-video bg-[#0F0B0C] overflow-hidden">
        <button
          type="button"
          onClick={onSelect}
          className="w-full h-full block text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0B44C]"
          aria-label={`Speel ${cartoon.title}`}
        >
          {cartoon.thumbnailUrl && !imgError ? (
            <img
              src={cartoon.thumbnailUrl}
              alt={cartoon.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-[radial-gradient(circle_at_center,#261B1F_0%,#110C0E_100%)] text-[#B7A99C]">
              <Film className="h-7 w-7 text-[#E0B44C]/70 mb-1.5" />
              <span className="text-xs font-medium text-center line-clamp-1">
                {STUDIO_LABELS[cartoon.studio]}
              </span>
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-80 group-hover:opacity-95 transition-opacity" />

          <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0B090A]/85 border border-[#E0B44C]/35 text-[11px] font-medium text-[#F5EFE6] opacity-90 group-hover:bg-[#E0B44C] group-hover:text-[#120E10] transition-colors">
            <Play className="h-3 w-3 fill-current" />
            {isSelected ? 'Speelt nu' : 'Afspelen'}
          </span>
        </button>

        {/* Favorite Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          aria-label={
            isFavorite
              ? `Verwijder ${cartoon.title} uit favorieten`
              : `Voeg ${cartoon.title} toe aan favorieten`
          }
          className={`absolute top-2 right-2 p-2 rounded-md border backdrop-blur-sm transition-colors cursor-pointer ${
            isFavorite
              ? 'bg-[#6B0F1A]/90 border-[#E0B44C]/50 text-[#F5EFE6]'
              : 'bg-[#0B090A]/75 border-white/15 text-[#D6C9BC] hover:text-[#F5EFE6] hover:border-[#E0B44C]/50'
          }`}
        >
          <Heart
            className={`h-4 w-4 ${
              isFavorite ? 'fill-[#E0B44C] text-[#E0B44C]' : ''
            }`}
          />
        </button>
      </div>

      {/* Card Body */}
      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
        <div>
          <button
            type="button"
            onClick={onSelect}
            className="text-left w-full cursor-pointer"
          >
            <h4 className="text-sm font-semibold text-[#F5EFE6] leading-snug line-clamp-2 group-hover:text-[#E0B44C] transition-colors">
              {cartoon.title}
            </h4>
          </button>

          <p className="mt-1 text-xs text-[#B7A99C] truncate">
            {STUDIO_LABELS[cartoon.studio]}
            <span aria-hidden="true"> · </span>
            {cartoon.themes.map((t) => THEME_LABELS[t]).join(', ')}
          </p>
        </div>

        {/* Available Sources + Playlist Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8">
          <div
            className="flex flex-wrap items-center gap-1.5"
            aria-label="Beschikbare bronnen"
          >
            {cartoon.sources.map((src) => (
              <span
                key={`${src.platform}-${src.videoId}`}
                className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#100C0E] border border-[#E0B44C]/22 text-[#D6C9BC] whitespace-nowrap"
              >
                {PLATFORM_LABELS[src.platform]}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePlaylist();
            }}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isInPlaylist
                ? 'bg-[#E0B44C]/18 border-[#E0B44C] text-[#E0B44C]'
                : 'bg-[#100C0E] border-white/15 text-[#D6C9BC] hover:border-[#E0B44C]/60 hover:text-[#F5EFE6]'
            }`}
            title={
              isInPlaylist
                ? 'Verwijder uit afspeellijst'
                : 'Voeg toe aan afspeellijst'
            }
          >
            {isInPlaylist ? (
              <>
                <Check className="h-3 w-3" />
                In lijst
              </>
            ) : (
              <>
                <Plus className="h-3 w-3" />
                Afspeellijst
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
};

export const CatalogDrawer: React.FC<CatalogDrawerProps> = ({
  isOpen,
  activeTab,
  cartoons,
  filteredCartoons,
  playlistCartoons,
  playlistIds,
  selectedCartoonId,
  favorites,
  filters,
  isMarathonMode,
  isIndexing,
  sourceProgress,
  lastUpdated,
  onClose,
  onTabChange,
  onFiltersChange,
  onSelectCartoon,
  onToggleFavorite,
  onTogglePlaylistItem,
  onMovePlaylistItem,
  onPlayPlaylist,
  onClearPlaylist,
  onPlayRandom,
  onToggleMarathon,
  onRefreshIndex,
}) => {
  const PAGE_SIZE = 60;
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    filters.search,
    filters.studio,
    filters.theme,
    filters.source,
    filters.favoritesOnly,
  ]);

  if (!isOpen) return null;

  const visibleCartoons = filteredCartoons.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredCartoons.length - visibleCartoons.length);

  const formattedUpdated =
    lastUpdated > 0
      ? new Intl.DateTimeFormat('nl-NL', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(lastUpdated))
      : 'Nog niet bijgewerkt';

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Programma en cartoon-catalogus"
    >
      {/* Backdrop click closes drawer */}
      <div className="flex-1" onClick={onClose} aria-hidden="true" />

      <aside className="relative w-full max-w-[960px] h-full bg-[#120E10] border-l border-[#E0B44C]/25 shadow-2xl flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E0B44C]/18 bg-[#161113] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6]">
                Bioscoopprogramma
              </h2>
              <p className="text-xs text-[#B7A99C] mt-0.5 font-mono-nums">
                {filteredCartoons.length} van {cartoons.length} cartoons · Laatste update: {formattedUpdated}
              </p>
            </div>

            {/* Catalog vs Playlist Switcher */}
            <div
              className="flex items-center gap-1 p-1 rounded-md bg-[#0B090A] border border-[#E0B44C]/20"
              role="tablist"
              aria-label="Programmaweergave"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'catalog'}
                onClick={() => onTabChange('catalog')}
                className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'catalog'
                    ? 'bg-[#E0B44C] text-[#120E10]'
                    : 'text-[#D6C9BC] hover:text-[#F5EFE6]'
                }`}
              >
                Catalogus
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'playlist'}
                onClick={() => onTabChange('playlist')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'playlist'
                    ? 'bg-[#E0B44C] text-[#120E10]'
                    : 'text-[#D6C9BC] hover:text-[#F5EFE6]'
                }`}
              >
                <ListVideo className="h-3.5 w-3.5" />
                <span className="font-mono-nums">Afspeellijst ({playlistCartoons.length})</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshIndex}
              disabled={isIndexing}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-[#E0B44C]/35 bg-[#1E171A] text-xs font-semibold text-[#F5EFE6] hover:bg-[#2A2024] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#E0B44C] ${
                  isIndexing ? 'animate-spin' : ''
                }`}
              />
              {isIndexing ? 'Indexeren...' : 'Index nu bijwerken'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-md border border-white/15 text-[#D6C9BC] hover:text-[#F5EFE6] hover:bg-white/5 transition-colors cursor-pointer"
              aria-label="Sluit programma"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Per-Source Indexing Progress Strip */}
        {(isIndexing || sourceProgress.some((p) => p.status !== 'idle')) && (
          <div className="px-5 sm:px-6 py-2.5 border-b border-[#E0B44C]/15 bg-[#0E0B0C] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            {sourceProgress.map((prog) => (
              <div
                key={prog.platform}
                className="flex items-center gap-2 text-[#D6C9BC]"
              >
                {prog.status === 'loading' && (
                  <Loader2 className="h-3.5 w-3.5 text-[#E0B44C] animate-spin shrink-0" />
                )}
                {prog.status === 'done' && (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                )}
                {prog.status === 'error' && (
                  <AlertCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                )}
                <span className="font-medium text-[#F5EFE6]">{prog.label}:</span>
                <span className="text-[#B7A99C]">
                  {prog.status === 'loading' && 'Bezig met ophalen...'}
                  {prog.status === 'done' && `${prog.count} gevonden`}
                  {prog.status === 'skipped' && (prog.message || 'Overgeslagen (geen key)')}
                  {prog.status === 'error' && (prog.message || 'Tijdelijk onbereikbaar')}
                  {prog.status === 'idle' && 'Gereed'}
                </span>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'playlist' ? (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Playlist Actions Bar */}
            <div className="px-5 sm:px-6 py-3.5 border-b border-[#E0B44C]/15 bg-[#151012] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-[#D6C9BC]">
                {playlistCartoons.length > 0
                  ? `${playlistCartoons.length} cartoon${playlistCartoons.length === 1 ? '' : 's'} klaar in jouw afspeellijst.`
                  : 'Stel je eigen voorstelling samen door cartoons toe te voegen.'}
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPlayPlaylist(0)}
                  disabled={playlistCartoons.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E0B44C] text-[#120E10] text-xs sm:text-sm font-semibold hover:bg-[#ebbf5e] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Speel afspeellijst
                </button>

                {playlistCartoons.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearPlaylist}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-white/15 text-xs font-medium text-[#C93B4B] hover:bg-[#6B0F1A]/20 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Lijst wissen
                  </button>
                )}
              </div>
            </div>

            {/* Playlist Items List */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              {playlistCartoons.length === 0 ? (
                <div className="py-16 flex flex-col items-center justify-center text-center border border-dashed border-[#E0B44C]/20 rounded-md p-6">
                  <ListVideo className="h-8 w-8 text-[#E0B44C]/70 mb-2.5" />
                  <p className="text-sm font-semibold text-[#F5EFE6]">
                    Je afspeellijst is nog leeg
                  </p>
                  <p className="text-xs text-[#B7A99C] mt-1 max-w-md">
                    Klik op &lsquo;+ Afspeellijst&rsquo; bij een cartoon in de catalogus om meerdere video&rsquo;s achter elkaar klaar te zetten.
                  </p>
                  <button
                    type="button"
                    onClick={() => onTabChange('catalog')}
                    className="mt-4 px-4 py-2 rounded-md bg-[#E0B44C] text-[#120E10] text-xs font-semibold hover:bg-[#ebbf5e] transition-colors cursor-pointer"
                  >
                    Naar catalogus
                  </button>
                </div>
              ) : (
                <ol className="space-y-2.5">
                  {playlistCartoons.map((item, idx) => {
                    const isCurrent = item.id === selectedCartoonId;
                    return (
                      <li
                        key={item.id}
                        className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3 rounded-md border bg-[#181214] ${
                          isCurrent
                            ? 'border-[#E0B44C] ring-1 ring-[#E0B44C]/40'
                            : 'border-[#E0B44C]/18'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span className="font-mono-nums text-xs text-[#E0B44C] w-6 text-center shrink-0">
                            {idx + 1}.
                          </span>
                          <div className="w-20 aspect-video rounded overflow-hidden bg-[#0F0B0C] shrink-0 border border-white/10">
                            {item.thumbnailUrl ? (
                              <img
                                src={item.thumbnailUrl}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[#E0B44C]/60">
                                <Film className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onPlayPlaylist(idx)}
                              className="text-left w-full cursor-pointer"
                            >
                              <p className="text-sm font-semibold text-[#F5EFE6] truncate hover:text-[#E0B44C] transition-colors">
                                {item.title}
                              </p>
                            </button>
                            <p className="text-xs text-[#B7A99C] truncate mt-0.5">
                              {STUDIO_LABELS[item.studio]} ·{' '}
                              {item.sources.map((s) => PLATFORM_LABELS[s.platform]).join(', ')}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onPlayPlaylist(idx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#E0B44C] text-[#120E10] text-xs font-semibold hover:bg-[#ebbf5e] transition-colors cursor-pointer"
                            title="Speel vanaf hier"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            Speel
                          </button>
                          <button
                            type="button"
                            onClick={() => onMovePlaylistItem(idx, -1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded border border-white/12 text-[#D6C9BC] hover:text-[#F5EFE6] disabled:opacity-30 cursor-pointer"
                            aria-label="Verplaats omhoog"
                            title="Verplaats omhoog"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onMovePlaylistItem(idx, 1)}
                            disabled={idx === playlistCartoons.length - 1}
                            className="p-1.5 rounded border border-white/12 text-[#D6C9BC] hover:text-[#F5EFE6] disabled:opacity-30 cursor-pointer"
                            aria-label="Verplaats omlaag"
                            title="Verplaats omlaag"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onTogglePlaylistItem(item.id)}
                            className="p-1.5 rounded border border-white/12 text-[#C93B4B] hover:bg-[#6B0F1A]/25 cursor-pointer"
                            aria-label={`Verwijder ${item.title} uit afspeellijst`}
                            title="Verwijder uit afspeellijst"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
        ) : (
          <>

        {/* Search, Playback Modes & Filter Bar */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E0B44C]/15 bg-[#151012] space-y-3.5">
          {/* Top Row: Search + Random + Marathon + Favorites */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#B7A99C]" />
              <input
                type="search"
                value={filters.search}
                onChange={(e) =>
                  onFiltersChange({ ...filters, search: e.target.value })
                }
                placeholder="Zoek op titel, personage of studio..."
                className="w-full pl-9 pr-3 py-2 rounded-md bg-[#0B090A] border border-[#E0B44C]/25 text-sm text-[#F5EFE6] placeholder:text-[#8E8176] focus:outline-none focus:border-[#E0B44C]"
              />
            </div>

            <button
              type="button"
              onClick={onPlayRandom}
              disabled={filteredCartoons.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#E0B44C] text-[#120E10] text-xs sm:text-sm font-semibold hover:bg-[#ebbf5e] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shuffle className="h-4 w-4" />
              Willekeurige cartoon
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={isMarathonMode}
              onClick={onToggleMarathon}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isMarathonMode
                  ? 'bg-[#6B0F1A]/80 border-[#E0B44C] text-[#F5EFE6]'
                  : 'bg-[#0B090A] border-[#E0B44C]/25 text-[#D6C9BC] hover:border-[#E0B44C]/50'
              }`}
            >
              <span
                className={`inline-block h-2.5 w-2.5 rounded-full ${
                  isMarathonMode ? 'bg-[#E0B44C]' : 'bg-[#5A4D4F]'
                }`}
              />
              Bioscoopmarathon
            </button>

            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  ...filters,
                  favoritesOnly: !filters.favoritesOnly,
                })
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filters.favoritesOnly
                  ? 'bg-[#6B0F1A]/80 border-[#E0B44C] text-[#F5EFE6]'
                  : 'bg-[#0B090A] border-[#E0B44C]/25 text-[#D6C9BC] hover:border-[#E0B44C]/50'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${
                  filters.favoritesOnly
                    ? 'fill-[#E0B44C] text-[#E0B44C]'
                    : 'text-[#C93B4B]'
                }`}
              />
              Alleen favorieten ({favorites.size})
            </button>
          </div>

          {/* Filter Rows: Studio, Thema, Bron */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
            {/* Studio Filter */}
            <div>
              <span className="block text-[#B7A99C] font-medium mb-1.5">
                Studio
              </span>
              <div className="flex flex-wrap gap-1 p-1 rounded-md bg-[#0B090A] border border-white/10">
                {STUDIO_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      onFiltersChange({ ...filters, studio: opt.value })
                    }
                    className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      filters.studio === opt.value
                        ? 'bg-[#E0B44C] text-[#120E10]'
                        : 'text-[#D6C9BC] hover:text-[#F5EFE6] hover:bg-white/5'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Thema Filter */}
            <div>
              <span className="block text-[#B7A99C] font-medium mb-1.5">
                Thema
              </span>
              <div className="flex flex-wrap gap-1 p-1 rounded-md bg-[#0B090A] border border-white/10">
                {THEME_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      onFiltersChange({ ...filters, theme: opt.value })
                    }
                    className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      filters.theme === opt.value
                        ? 'bg-[#E0B44C] text-[#120E10]'
                        : 'text-[#D6C9BC] hover:text-[#F5EFE6] hover:bg-white/5'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Bron Filter */}
            <div>
              <span className="block text-[#B7A99C] font-medium mb-1.5">
                Bron
              </span>
              <div className="flex flex-wrap gap-1 p-1 rounded-md bg-[#0B090A] border border-white/10">
                {SOURCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      onFiltersChange({ ...filters, source: opt.value })
                    }
                    className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      filters.source === opt.value
                        ? 'bg-[#E0B44C] text-[#120E10]'
                        : 'text-[#D6C9BC] hover:text-[#F5EFE6] hover:bg-white/5'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Cartoons Grid */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {isIndexing && cartoons.length === 0 ? (
            <div className="py-20 flex flex-col items-center justify-center text-center">
              <Loader2 className="h-8 w-8 text-[#E0B44C] animate-spin mb-3" />
              <p className="text-sm font-medium text-[#F5EFE6]">
                Klassieke cartoons worden geïndexeerd...
              </p>
              <p className="text-xs text-[#B7A99C] mt-1">
                We doorzoeken Internet Archive, Dailymotion en YouTube.
              </p>
            </div>
          ) : filteredCartoons.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-center border border-dashed border-[#E0B44C]/20 rounded-md p-6">
              <Film className="h-8 w-8 text-[#E0B44C]/70 mb-2.5" />
              <p className="text-sm font-semibold text-[#F5EFE6]">
                Geen cartoons gevonden voor deze selectie
              </p>
              <p className="text-xs text-[#B7A99C] mt-1 max-w-md">
                Pas je zoekterm of filters aan, of werk de index bij om nieuwe klassiekers op te halen.
              </p>
              <button
                type="button"
                onClick={() =>
                  onFiltersChange({
                    search: '',
                    studio: 'alle',
                    theme: 'alle',
                    source: 'alle',
                    favoritesOnly: false,
                  })
                }
                className="mt-4 px-4 py-2 rounded-md border border-[#E0B44C]/35 text-xs font-medium text-[#E0B44C] hover:bg-[#E0B44C]/10 transition-colors cursor-pointer"
              >
                Filters wissen
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleCartoons.map((cartoon) => (
                  <CartoonCard
                    key={cartoon.id}
                    cartoon={cartoon}
                    isSelected={cartoon.id === selectedCartoonId}
                    isFavorite={favorites.has(cartoon.id)}
                    isInPlaylist={playlistIds.has(cartoon.id)}
                    onSelect={() => onSelectCartoon(cartoon)}
                    onToggleFavorite={() => onToggleFavorite(cartoon.id)}
                    onTogglePlaylist={() => onTogglePlaylistItem(cartoon.id)}
                  />
                ))}
              </div>

              {remainingCount > 0 && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="px-5 py-2.5 rounded-md border border-[#E0B44C]/35 bg-[#1B1517] text-xs sm:text-sm font-medium text-[#F5EFE6] hover:bg-[#271E21] hover:border-[#E0B44C]/60 transition-colors cursor-pointer"
                  >
                    Toon meer cartoons (nog {remainingCount} beschikbaar)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
          </>
        )}
      </aside>
    </div>
  );
};
