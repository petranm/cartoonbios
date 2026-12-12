import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CinemaHall } from './components/CinemaHall';
import { VideoPlayer } from './components/VideoPlayer';
import { CatalogDrawer, DrawerTab } from './components/CatalogDrawer';
import { SettingsModal } from './components/SettingsModal';
import { fetchArchiveCartoons } from './services/archiveService';
import { fetchDailymotionCartoons } from './services/dailymotionService';
import { fetchYouTubeCartoons } from './services/youtubeService';
import { getPreferredSource, mergeCartoons } from './services/dedupeService';
import {
  clearCatalog,
  getEffectiveDailymotionPlayerId,
  getEffectiveYouTubeApiKey,
  loadCatalog,
  loadFavorites,
  loadPlaylist,
  saveCatalog,
  saveFavorites,
  saveLocalDailymotionPlayerIdOverride,
  saveLocalYouTubeKeyOverride,
  savePlaylist,
} from './services/storageService';
import {
  CartoonItem,
  CartoonSource,
  FilterState,
  RawCartoonEntry,
  SourceProgress,
  STUDIO_LABELS,
} from './types/cartoon';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

const INITIAL_PROGRESS: SourceProgress[] = [
  { platform: 'internet_archive', label: 'Internet Archive', status: 'idle', count: 0 },
  { platform: 'dailymotion', label: 'Dailymotion', status: 'idle', count: 0 },
  { platform: 'youtube', label: 'YouTube', status: 'idle', count: 0 },
];

export default function App() {
  const [cartoons, setCartoons] = useState<CartoonItem[]>([]);
  const [lastUpdated, setLastUpdated] = useState<number>(0);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set(loadFavorites()));
  const [playlistIds, setPlaylistIds] = useState<string[]>(() => loadPlaylist());
  const [isPlaylistActive, setIsPlaylistActive] = useState<boolean>(false);

  const [selectedCartoon, setSelectedCartoon] = useState<CartoonItem | null>(null);
  const [activeSource, setActiveSource] = useState<CartoonSource | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('catalog');
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isTheaterFullscreen, setIsTheaterFullscreen] = useState<boolean>(false);
  const [isMarathonMode, setIsMarathonMode] = useState<boolean>(false);

  const [isIndexing, setIsIndexing] = useState<boolean>(false);
  const [sourceProgress, setSourceProgress] = useState<SourceProgress[]>(INITIAL_PROGRESS);
  const [dailymotionPlayerId, setDailymotionPlayerId] = useState<string>(() =>
    getEffectiveDailymotionPlayerId()
  );

  const [filters, setFilters] = useState<FilterState>({
    search: '',
    studio: 'alle',
    theme: 'alle',
    source: 'alle',
    favoritesOnly: false,
  });

  const cartoonsRef = useRef<CartoonItem[]>([]);
  const recentHistoryRef = useRef<string[]>([]);
  const indexingLockRef = useRef<boolean>(false);

  useEffect(() => {
    cartoonsRef.current = cartoons;
  }, [cartoons]);

  const updateProgressItem = useCallback(
    (platform: SourceProgress['platform'], patch: Partial<SourceProgress>) => {
      setSourceProgress((prev) =>
        prev.map((item) =>
          item.platform === platform ? { ...item, ...patch } : item
        )
      );
    },
    []
  );

  const runIndexUpdate = useCallback(
    async (baseCartoons?: CartoonItem[]) => {
      if (indexingLockRef.current) return;
      indexingLockRef.current = true;
      setIsIndexing(true);

      const ytKey = getEffectiveYouTubeApiKey();
      const dmPlayerId = getEffectiveDailymotionPlayerId();

      setSourceProgress([
        { platform: 'internet_archive', label: 'Internet Archive', status: 'loading', count: 0 },
        {
          platform: 'dailymotion',
          label: 'Dailymotion',
          status: dmPlayerId ? 'loading' : 'skipped',
          count: 0,
          message: dmPlayerId ? undefined : 'Player ID vereist (zie Instellingen)',
        },
        {
          platform: 'youtube',
          label: 'YouTube',
          status: ytKey ? 'loading' : 'skipped',
          count: 0,
          message: ytKey ? undefined : 'Geen API-sleutel ingesteld',
        },
      ]);

      const collected: RawCartoonEntry[] = [];

      const archiveTask = fetchArchiveCartoons()
        .then((res) => {
          collected.push(...res.items);
          if (res.items.length === 0 && res.errors.length > 0) {
            updateProgressItem('internet_archive', {
              status: 'error',
              count: 0,
              message: 'Onbereikbaar',
            });
          } else {
            updateProgressItem('internet_archive', {
              status: 'done',
              count: res.items.length,
            });
          }
        })
        .catch(() => {
          updateProgressItem('internet_archive', {
            status: 'error',
            count: 0,
            message: 'Verbindingsfout',
          });
        });

      const dailymotionTask = dmPlayerId
        ? fetchDailymotionCartoons(dmPlayerId)
            .then((res) => {
              if (res.skipped) {
                updateProgressItem('dailymotion', {
                  status: 'skipped',
                  count: 0,
                  message: 'Player ID vereist (zie Instellingen)',
                });
                return;
              }
              collected.push(...res.items);
              if (res.items.length === 0 && res.errors.length > 0) {
                updateProgressItem('dailymotion', {
                  status: 'error',
                  count: 0,
                  message: 'Onbereikbaar',
                });
              } else {
                updateProgressItem('dailymotion', {
                  status: 'done',
                  count: res.items.length,
                });
              }
            })
            .catch(() => {
              updateProgressItem('dailymotion', {
                status: 'error',
                count: 0,
                message: 'Verbindingsfout',
              });
            })
        : Promise.resolve();

      const youtubeTask = ytKey
        ? fetchYouTubeCartoons(ytKey)
            .then((res) => {
              if (res.skipped) {
                updateProgressItem('youtube', {
                  status: 'skipped',
                  count: 0,
                  message: 'Geen API-sleutel ingesteld',
                });
                return;
              }
              collected.push(...res.items);
              if (res.items.length === 0 && res.errors.length > 0) {
                updateProgressItem('youtube', {
                  status: 'error',
                  count: 0,
                  message: res.errors[0],
                });
              } else {
                updateProgressItem('youtube', {
                  status: 'done',
                  count: res.items.length,
                });
              }
            })
            .catch(() => {
              updateProgressItem('youtube', {
                status: 'error',
                count: 0,
                message: 'YouTube API-fout',
              });
            })
        : Promise.resolve();

      await Promise.all([archiveTask, dailymotionTask, youtubeTask]);

      const currentList = baseCartoons ?? cartoonsRef.current;
      const merged = mergeCartoons(currentList, collected);
      const now = Date.now();

      setCartoons(merged);
      setLastUpdated(now);
      await saveCatalog(merged, now);

      setIsIndexing(false);
      indexingLockRef.current = false;
    },
    [updateProgressItem]
  );

  // Startup load + smart 24h update
  useEffect(() => {
    let active = true;

    loadCatalog().then((snapshot) => {
      if (!active) return;

      if (snapshot.cartoons.length > 0) {
        setCartoons(snapshot.cartoons);
        setLastUpdated(snapshot.lastUpdated);
      }

      const isEmpty = snapshot.cartoons.length === 0;
      const isStale =
        snapshot.lastUpdated === 0 ||
        Date.now() - snapshot.lastUpdated > TWENTY_FOUR_HOURS_MS;

      if (isEmpty || isStale) {
        runIndexUpdate(snapshot.cartoons);
      }
    });

    return () => {
      active = false;
    };
  }, [runIndexUpdate]);

  const filteredCartoons = useMemo(() => {
    const query = filters.search.trim().toLowerCase();

    return cartoons.filter((item) => {
      if (filters.studio !== 'alle' && item.studio !== filters.studio) {
        return false;
      }
      if (filters.theme !== 'alle' && !item.themes.includes(filters.theme)) {
        return false;
      }
      if (
        filters.source !== 'alle' &&
        !item.sources.some((s) => s.platform === filters.source)
      ) {
        return false;
      }
      if (filters.favoritesOnly && !favorites.has(item.id)) {
        return false;
      }
      if (query) {
        const studioName = STUDIO_LABELS[item.studio].toLowerCase();
        const haystack = `${item.title} ${item.description} ${studioName}`.toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [cartoons, filters, favorites]);

  const playlistSet = useMemo(() => new Set(playlistIds), [playlistIds]);

  const playlistCartoons = useMemo(() => {
    const byId = new Map(cartoons.map((c) => [c.id, c]));
    return playlistIds
      .map((id) => byId.get(id))
      .filter((item): item is CartoonItem => Boolean(item));
  }, [cartoons, playlistIds]);

  const playlistPosition = useMemo(() => {
    if (!isPlaylistActive || !selectedCartoon || playlistCartoons.length === 0) {
      return null;
    }
    const idx = playlistCartoons.findIndex((c) => c.id === selectedCartoon.id);
    if (idx === -1) return null;
    return { index: idx, total: playlistCartoons.length };
  }, [isPlaylistActive, selectedCartoon, playlistCartoons]);

  const playCartoon = useCallback((cartoon: CartoonItem, fromPlaylist = false) => {
    const preferred = getPreferredSource(cartoon);
    setSelectedCartoon(cartoon);
    setActiveSource(preferred);
    setIsPlaying(true);
    setIsPlaylistActive(fromPlaylist);
    setIsDrawerOpen(false);

    // Record in recent history buffer
    const nextHistory = [
      cartoon.id,
      ...recentHistoryRef.current.filter((id) => id !== cartoon.id),
    ].slice(0, 15);
    recentHistoryRef.current = nextHistory;
  }, []);

  const handlePlayRandom = useCallback(() => {
    const pool = filteredCartoons.length > 0 ? filteredCartoons : cartoons;
    if (pool.length === 0) return;

    const bufferLimit = Math.min(12, Math.max(1, Math.floor(pool.length * 0.6)));
    const recentSlice = new Set(recentHistoryRef.current.slice(0, bufferLimit));

    let candidates = pool.filter(
      (c) => !recentSlice.has(c.id) && c.id !== selectedCartoon?.id
    );
    if (candidates.length === 0) {
      candidates = pool.filter((c) => c.id !== selectedCartoon?.id);
    }
    if (candidates.length === 0) {
      candidates = pool;
    }

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    playCartoon(chosen, false);
  }, [filteredCartoons, cartoons, selectedCartoon?.id, playCartoon]);

  const handlePlayPlaylist = useCallback(
    (startIndex = 0) => {
      if (playlistCartoons.length === 0) return;
      const safeIndex = Math.max(0, Math.min(startIndex, playlistCartoons.length - 1));
      playCartoon(playlistCartoons[safeIndex], true);
    },
    [playlistCartoons, playCartoon]
  );

  const handleNextCartoon = useCallback(() => {
    if (isPlaylistActive && playlistCartoons.length > 0) {
      const currentIdx = selectedCartoon
        ? playlistCartoons.findIndex((c) => c.id === selectedCartoon.id)
        : -1;
      const nextIdx =
        currentIdx === -1 ? 0 : (currentIdx + 1) % playlistCartoons.length;
      playCartoon(playlistCartoons[nextIdx], true);
      return;
    }
    handlePlayRandom();
  }, [
    isPlaylistActive,
    playlistCartoons,
    selectedCartoon,
    playCartoon,
    handlePlayRandom,
  ]);

  const handleTogglePlaylistItem = useCallback((cartoonId: string) => {
    setPlaylistIds((prev) => {
      const exists = prev.includes(cartoonId);
      const next = exists
        ? prev.filter((id) => id !== cartoonId)
        : [...prev, cartoonId];
      savePlaylist(next);
      return next;
    });
  }, []);

  const handleMovePlaylistItem = useCallback(
    (index: number, direction: -1 | 1) => {
      setPlaylistIds((prev) => {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= prev.length) return prev;
        const next = [...prev];
        const [moved] = next.splice(index, 1);
        next.splice(targetIndex, 0, moved);
        savePlaylist(next);
        return next;
      });
    },
    []
  );

  const handleClearPlaylist = useCallback(() => {
    setPlaylistIds([]);
    savePlaylist([]);
    setIsPlaylistActive(false);
  }, []);

  const handleToggleFavorite = useCallback((cartoonId: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(cartoonId)) {
        next.delete(cartoonId);
      } else {
        next.add(cartoonId);
      }
      saveFavorites(Array.from(next));
      return next;
    });
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    setIsTheaterFullscreen((prev) => {
      const next = !prev;
      try {
        if (next && !document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else if (!next && document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      } catch {
        // Fallback CSS fullscreen still works inside iframes
      }
      return next;
    });
  }, []);

  // Sync native browser fullscreen exit (e.g. Esc) with state
  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement && isTheaterFullscreen) {
        setIsTheaterFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [isTheaterFullscreen]);

  // Keyboard shortcuts: F for Fullscreen, Escape to close overlays
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (isTyping) return;

      if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        handleToggleFullscreen();
      } else if (e.key === 'Escape') {
        if (isTheaterFullscreen) {
          setIsTheaterFullscreen(false);
        } else if (isSettingsOpen) {
          setIsSettingsOpen(false);
        } else if (isDrawerOpen) {
          setIsDrawerOpen(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleToggleFullscreen, isTheaterFullscreen, isSettingsOpen, isDrawerOpen]);

  const handleSaveYouTubeKey = useCallback(
    (key: string) => {
      saveLocalYouTubeKeyOverride(key);
      // Re-index if a new key was provided
      if (key.trim().length > 0) {
        runIndexUpdate();
      }
    },
    [runIndexUpdate]
  );

  const handleSaveDailymotionPlayerId = useCallback(
    (playerId: string) => {
      saveLocalDailymotionPlayerIdOverride(playerId);
      const effectiveId = getEffectiveDailymotionPlayerId();
      setDailymotionPlayerId(effectiveId);

      if (effectiveId) {
        runIndexUpdate();
      } else {
        // Strip Dailymotion sources when Player ID is removed so no Forbidden items remain
        const cleaned = cartoonsRef.current
          .map((item) => {
            const remaining = item.sources.filter(
              (s) => s.platform !== 'dailymotion'
            );
            return remaining.length > 0 ? { ...item, sources: remaining } : null;
          })
          .filter((item): item is CartoonItem => item !== null);
        setCartoons(cleaned);
        saveCatalog(cleaned, lastUpdated || Date.now()).catch(() => {});
      }
    },
    [runIndexUpdate, lastUpdated]
  );

  const handleClearCache = useCallback(async () => {
    await clearCatalog();
    setCartoons([]);
    setLastUpdated(0);
    setSelectedCartoon(null);
    setActiveSource(null);
    setIsPlaying(false);
    setSourceProgress(INITIAL_PROGRESS);
  }, []);

  const handleStopPlayback = useCallback(() => {
    setIsPlaying(false);
    setIsPlaylistActive(false);
    setSelectedCartoon(null);
    setActiveSource(null);
  }, []);

  const handleSourceUnavailable = useCallback(
    (cartoonId: string, failedSource: CartoonSource) => {
      const current = cartoonsRef.current;
      let fallbackSource: CartoonSource | null = null;
      let updatedCartoon: CartoonItem | null = null;

      const updatedCatalog = current
        .map((item) => {
          if (item.id !== cartoonId) return item;
          const remaining = item.sources.filter(
            (s) =>
              !(
                s.platform === failedSource.platform &&
                s.videoId === failedSource.videoId
              )
          );
          if (remaining.length === 0) {
            return null;
          }
          const nextItem: CartoonItem = { ...item, sources: remaining };
          updatedCartoon = nextItem;
          fallbackSource = getPreferredSource(nextItem);
          return nextItem;
        })
        .filter((item): item is CartoonItem => item !== null);

      setCartoons(updatedCatalog);
      saveCatalog(updatedCatalog, lastUpdated || Date.now()).catch(() => {});

      if (updatedCartoon && fallbackSource) {
        setSelectedCartoon(updatedCartoon);
        setActiveSource(fallbackSource);
        setIsPlaying(true);
      } else {
        // No playable source left on this cartoon — jump straight to another playable one
        handleNextCartoon();
      }
    },
    [lastUpdated, handleNextCartoon]
  );

  return (
    <>
      <CinemaHall
        isPlaying={isPlaying}
        isDrawerOpen={isDrawerOpen}
        isTheaterFullscreen={isTheaterFullscreen}
        isMarathonMode={isMarathonMode}
        favoritesCount={favorites.size}
        playlistCount={playlistCartoons.length}
        onToggleDrawer={() => {
          setDrawerTab('catalog');
          setIsDrawerOpen((prev) => !prev);
        }}
        onOpenPlaylist={() => {
          setDrawerTab('playlist');
          setIsDrawerOpen(true);
        }}
        onPlayRandom={handlePlayRandom}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onToggleMarathon={() => setIsMarathonMode((prev) => !prev)}
      >
        <VideoPlayer
          cartoon={selectedCartoon}
          activeSource={activeSource}
          isPlaying={isPlaying}
          isTheaterFullscreen={isTheaterFullscreen}
          isMarathonMode={isMarathonMode}
          playlistPosition={playlistPosition}
          catalogCount={cartoons.length}
          dailymotionPlayerId={dailymotionPlayerId}
          onPlayStateChange={setIsPlaying}
          onSwitchSource={(source) => {
            setActiveSource(source);
            setIsPlaying(true);
          }}
          onSourceUnavailable={handleSourceUnavailable}
          onNextCartoon={handleNextCartoon}
          onOpenCatalog={() => {
            setDrawerTab('catalog');
            setIsDrawerOpen(true);
          }}
          onToggleFullscreen={handleToggleFullscreen}
          onStop={handleStopPlayback}
        />
      </CinemaHall>

      <CatalogDrawer
        isOpen={isDrawerOpen}
        activeTab={drawerTab}
        cartoons={cartoons}
        filteredCartoons={filteredCartoons}
        playlistCartoons={playlistCartoons}
        playlistIds={playlistSet}
        selectedCartoonId={selectedCartoon?.id ?? null}
        favorites={favorites}
        filters={filters}
        isMarathonMode={isMarathonMode}
        isIndexing={isIndexing}
        sourceProgress={sourceProgress}
        lastUpdated={lastUpdated}
        onClose={() => setIsDrawerOpen(false)}
        onTabChange={setDrawerTab}
        onFiltersChange={setFilters}
        onSelectCartoon={(c) => playCartoon(c, false)}
        onToggleFavorite={handleToggleFavorite}
        onTogglePlaylistItem={handleTogglePlaylistItem}
        onMovePlaylistItem={handleMovePlaylistItem}
        onPlayPlaylist={handlePlayPlaylist}
        onClearPlaylist={handleClearPlaylist}
        onPlayRandom={handlePlayRandom}
        onToggleMarathon={() => setIsMarathonMode((prev) => !prev)}
        onRefreshIndex={() => runIndexUpdate()}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        totalCartoons={cartoons.length}
        lastUpdated={lastUpdated}
        isIndexing={isIndexing}
        onClose={() => setIsSettingsOpen(false)}
        onSaveYouTubeKey={handleSaveYouTubeKey}
        onSaveDailymotionPlayerId={handleSaveDailymotionPlayerId}
        onRefreshIndex={() => runIndexUpdate()}
        onClearCache={handleClearCache}
      />
    </>
  );
}
