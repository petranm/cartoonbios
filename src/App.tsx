import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { CinemaHall } from './components/CinemaHall';
import { VideoPlayer } from './components/VideoPlayer';
import { CatalogDrawer, DrawerTab } from './components/CatalogDrawer';
import { SettingsModal } from './components/SettingsModal';
import {
  auth,
  checkIsCuratorAdmin,
  signInCuratorWithGoogle,
  signOutCurator,
} from './firebase';
import { fetchSupercartoonsCartoons } from './services/supercartoonsService';
import { fetchArchiveCartoons } from './services/archiveService';
import { fetchWikimediaCartoons } from './services/wikimediaService';
import { fetchPeertubeCartoons } from './services/peertubeService';
import { fetchVimeoCartoons } from './services/vimeoService';
import { verifyAndPruneExistingCartoons } from './services/verifyService';
import { getPreferredSource, mergeCartoons } from './services/dedupeService';
import {
  clearCatalog,
  loadCatalog,
  loadFavorites,
  loadPlaylist,
  pruneCartoonInFirestore,
  saveFavorites,
  savePlaylist,
  syncCatalogToFirestore,
} from './services/storageService';
import {
  CartoonItem,
  CartoonSource,
  CatalogSyncStats,
  CHARACTER_LABELS,
  FilterState,
  RawCartoonEntry,
  SourceProgress,
  STUDIO_LABELS,
} from './types/cartoon';
import {
  cartoonHasCharacter,
  detectCharacters,
  normalizeSearchVariant,
} from './utils/characters';

// Automatic periodic refresh & availability check every 12 hours
const SYNC_INTERVAL_MS = 12 * 60 * 60 * 1000;
const SCHEDULE_CHECK_MS = 30 * 60 * 1000;

const INITIAL_PROGRESS: SourceProgress[] = [
  { platform: 'supercartoons', label: 'SuperCartoons', status: 'idle', count: 0 },
  { platform: 'internet_archive', label: 'Internet Archive', status: 'idle', count: 0 },
  { platform: 'wikimedia', label: 'Wikimedia', status: 'idle', count: 0 },
  { platform: 'peertube', label: 'PeerTube', status: 'idle', count: 0 },
  { platform: 'vimeo', label: 'Vimeo', status: 'idle', count: 0 },
];

export default function App() {
  const [cartoons, setCartoons] = useState<CartoonItem[]>([]);
  const [lastUpdated, setLastUpdated] = useState<number>(0);
  const [syncStats, setSyncStats] = useState<CatalogSyncStats | null>(null);
  const [storageSource, setStorageSource] = useState<'firestore' | 'localStorage'>(
    'localStorage'
  );
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState<boolean>(!auth);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isCuratorAdmin, setIsCuratorAdmin] = useState<boolean>(false);
  const [authBusy, setAuthBusy] = useState<boolean>(false);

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
  const [isMobileLandscape, setIsMobileLandscape] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(orientation: landscape) and (max-height: 540px)')
      .matches;
  });
  const [isMarathonMode, setIsMarathonMode] = useState<boolean>(false);

  const [isIndexing, setIsIndexing] = useState<boolean>(false);
  const [sourceProgress, setSourceProgress] = useState<SourceProgress[]>(INITIAL_PROGRESS);

  const [filters, setFilters] = useState<FilterState>({
    search: '',
    studio: 'alle',
    character: 'alle',
    theme: 'alle',
    source: 'alle',
    favoritesOnly: false,
  });

  const cartoonsRef = useRef<CartoonItem[]>([]);
  const lastUpdatedRef = useRef<number>(0);
  const isCuratorAdminRef = useRef<boolean>(false);
  const recentHistoryRef = useRef<string[]>([]);
  const indexingLockRef = useRef<boolean>(false);

  useEffect(() => {
    cartoonsRef.current = cartoons;
  }, [cartoons]);

  useEffect(() => {
    lastUpdatedRef.current = lastUpdated;
  }, [lastUpdated]);

  useEffect(() => {
    isCuratorAdminRef.current = isCuratorAdmin;
  }, [isCuratorAdmin]);

  // Firebase Auth Readiness Gate
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      const adminStatus = await checkIsCuratorAdmin(user);
      setIsCuratorAdmin(adminStatus);
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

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
    async (baseCartoons?: CartoonItem[], forceAdminWrite?: boolean) => {
      if (indexingLockRef.current) return;
      indexingLockRef.current = true;
      setIsIndexing(true);
      setSyncFeedback(null);

      setSourceProgress([
        { platform: 'supercartoons', label: 'SuperCartoons', status: 'loading', count: 0 },
        { platform: 'internet_archive', label: 'Internet Archive', status: 'loading', count: 0 },
        { platform: 'wikimedia', label: 'Wikimedia', status: 'loading', count: 0 },
        { platform: 'peertube', label: 'PeerTube', status: 'loading', count: 0 },
        { platform: 'vimeo', label: 'Vimeo', status: 'loading', count: 0 },
      ]);

      const collected: RawCartoonEntry[] = [];

      const supercartoonsTask = fetchSupercartoonsCartoons()
        .then((res) => {
          collected.push(...res.items);
          if (res.items.length === 0 && res.errors.length > 0) {
            updateProgressItem('supercartoons', {
              status: 'error',
              count: 0,
              message: 'Onbereikbaar',
            });
          } else {
            updateProgressItem('supercartoons', {
              status: 'done',
              count: res.items.length,
            });
          }
        })
        .catch(() => {
          updateProgressItem('supercartoons', {
            status: 'error',
            count: 0,
            message: 'Verbindingsfout',
          });
        });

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

      const wikimediaTask = fetchWikimediaCartoons()
        .then((res) => {
          collected.push(...res.items);
          if (res.items.length === 0 && res.errors.length > 0) {
            updateProgressItem('wikimedia', {
              status: 'error',
              count: 0,
              message: 'Onbereikbaar',
            });
          } else {
            updateProgressItem('wikimedia', {
              status: 'done',
              count: res.items.length,
            });
          }
        })
        .catch(() => {
          updateProgressItem('wikimedia', {
            status: 'error',
            count: 0,
            message: 'Verbindingsfout',
          });
        });

      const peertubeTask = fetchPeertubeCartoons()
        .then((res) => {
          collected.push(...res.items);
          if (res.items.length === 0 && res.errors.length > 0) {
            updateProgressItem('peertube', {
              status: 'error',
              count: 0,
              message: 'Onbereikbaar',
            });
          } else {
            updateProgressItem('peertube', {
              status: 'done',
              count: res.items.length,
            });
          }
        })
        .catch(() => {
          updateProgressItem('peertube', {
            status: 'error',
            count: 0,
            message: 'Verbindingsfout',
          });
        });

      const vimeoTask = fetchVimeoCartoons()
        .then((res) => {
          collected.push(...res.items);
          if (res.items.length === 0 && res.errors.length > 0) {
            updateProgressItem('vimeo', {
              status: 'error',
              count: 0,
              message: 'Onbereikbaar',
            });
          } else {
            updateProgressItem('vimeo', {
              status: 'done',
              count: res.items.length,
            });
          }
        })
        .catch(() => {
          updateProgressItem('vimeo', {
            status: 'error',
            count: 0,
            message: 'Verbindingsfout',
          });
        });

      await Promise.all([
        supercartoonsTask,
        archiveTask,
        wikimediaTask,
        peertubeTask,
        vimeoTask,
      ]);

      // Verify existing cartoons against live sources and prune removed/restricted ones
      const previousList = baseCartoons ?? cartoonsRef.current;
      const previousIds = new Set(previousList.map((c) => c.id));
      const verification = await verifyAndPruneExistingCartoons(
        previousList,
        collected
      );

      const merged = mergeCartoons(verification.survivingExisting, collected);
      const now = Date.now();
      const stamped = merged.map((item) => ({
        ...item,
        lastVerifiedAt: item.lastVerifiedAt ?? now,
      }));

      const addedCount = stamped.filter((item) => !previousIds.has(item.id)).length;
      const nextStats: CatalogSyncStats = {
        lastVerifiedAt: now,
        addedCount,
        removedCount: verification.removedIds.length,
        verifiedCount: verification.verifiedCount,
      };

      setCartoons(stamped);
      setLastUpdated(now);
      setSyncStats(nextStats);

      const canWrite = forceAdminWrite ?? isCuratorAdminRef.current;
      const syncResult = await syncCatalogToFirestore({
        previousCartoons: previousList,
        nextCartoons: stamped,
        lastUpdated: now,
        syncStats: nextStats,
        canWriteFirestore: canWrite,
      });

      if (syncResult.syncedToFirestore) {
        setStorageSource('firestore');
        setSyncFeedback(
          `Firestore bijgewerkt: ${stamped.length} cartoons actief (+${addedCount} nieuw, ${Math.max(
            nextStats.removedCount,
            syncResult.deletedCount
          )} verwijderd, ${nextStats.verifiedCount} gecontroleerd).`
        );
      } else if (syncResult.errorMessage) {
        setSyncFeedback(
          'Lokaal bijgewerkt; synchronisatie naar Firestore mislukte (controleer beheerder-login).'
        );
      } else {
        setSyncFeedback(
          `Lokaal bijgewerkt (+${addedCount} nieuw, ${nextStats.removedCount} verwijderd). Log in als beheerder om dit centraal in Firestore op te slaan.`
        );
      }

      setIsIndexing(false);
      indexingLockRef.current = false;
    },
    [updateProgressItem]
  );

  // Startup load from Firestore + automatic refresh if empty or > 12h old
  useEffect(() => {
    if (!authReady) return;
    let active = true;

    loadCatalog().then((snapshot) => {
      if (!active) return;

      if (snapshot.cartoons.length > 0) {
        setCartoons(snapshot.cartoons);
        setLastUpdated(snapshot.lastUpdated);
        if (snapshot.syncStats) setSyncStats(snapshot.syncStats);
        if (snapshot.storageSource) setStorageSource(snapshot.storageSource);
      }

      const isEmpty = snapshot.cartoons.length === 0;
      const isStale =
        snapshot.lastUpdated === 0 ||
        Date.now() - snapshot.lastUpdated > SYNC_INTERVAL_MS;

      if (isEmpty || isStale) {
        runIndexUpdate(snapshot.cartoons);
      }
    });

    return () => {
      active = false;
    };
  }, [authReady, runIndexUpdate]);

  // Periodic background scheduler (checks local timestamp every 30m, 0 extra Firestore reads)
  useEffect(() => {
    if (!authReady) return;
    const timer = window.setInterval(() => {
      if (indexingLockRef.current) return;
      const elapsed = Date.now() - lastUpdatedRef.current;
      if (elapsed > SYNC_INTERVAL_MS) {
        runIndexUpdate(cartoonsRef.current);
      }
    }, SCHEDULE_CHECK_MS);

    return () => window.clearInterval(timer);
  }, [authReady, runIndexUpdate]);

  const handleSignInCurator = useCallback(async () => {
    setAuthBusy(true);
    setSyncFeedback(null);
    try {
      const user = await signInCuratorWithGoogle();
      const adminStatus = await checkIsCuratorAdmin(user);
      setCurrentUser(user);
      setIsCuratorAdmin(adminStatus);

      if (adminStatus) {
        // Immediately sync & verify into Firestore once curator signs in
        void runIndexUpdate(cartoonsRef.current, true);
      }
    } catch {
      setSyncFeedback('Inloggen met Google is geannuleerd of mislukt.');
    } finally {
      setAuthBusy(false);
    }
  }, [runIndexUpdate]);

  const handleSignOutCurator = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutCurator();
      setCurrentUser(null);
      setIsCuratorAdmin(false);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const filteredCartoons = useMemo(() => {
    const rawQuery = filters.search.trim().toLowerCase();
    const normalizedQuery = normalizeSearchVariant(rawQuery);

    return cartoons.filter((item) => {
      if (filters.studio !== 'alle' && item.studio !== filters.studio) {
        return false;
      }
      if (
        filters.character !== 'alle' &&
        !cartoonHasCharacter(item, filters.character)
      ) {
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
      if (rawQuery) {
        const studioName = STUDIO_LABELS[item.studio].toLowerCase();
        const characterNames = detectCharacters(
          item.title,
          item.description,
          item.studio
        )
          .map((id) => CHARACTER_LABELS[id].toLowerCase())
          .join(' ');
        const rawHaystack = `${item.title} ${item.description} ${studioName} ${characterNames}`.toLowerCase();
        const normalizedHaystack = normalizeSearchVariant(rawHaystack);
        if (
          !rawHaystack.includes(rawQuery) &&
          !normalizedHaystack.includes(normalizedQuery)
        ) {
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

  // Track mobile landscape orientation so rotating the phone expands the cinema screen with slim velvet curtains
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(
      '(orientation: landscape) and (max-height: 540px)'
    );
    const update = () => {
      setIsMobileLandscape(
        mq.matches || (window.innerWidth > window.innerHeight && window.innerHeight <= 540)
      );
    };
    update();
    mq.addEventListener?.('change', update);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      mq.removeEventListener?.('change', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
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

  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement && isTheaterFullscreen) {
        setIsTheaterFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [isTheaterFullscreen]);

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

  const handleClearCache = useCallback(async () => {
    if (!isCuratorAdminRef.current) return;
    await clearCatalog(true);
    setCartoons([]);
    setLastUpdated(0);
    setSyncStats(null);
    setSyncFeedback(null);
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
      void pruneCartoonInFirestore(
        cartoonId,
        updatedCartoon,
        isCuratorAdminRef.current
      );

      if (updatedCartoon && fallbackSource) {
        setSelectedCartoon(updatedCartoon);
        setActiveSource(fallbackSource);
        setIsPlaying(true);
      } else {
        handleNextCartoon();
      }
    },
    [handleNextCartoon]
  );

  const isLandscapeTheater =
    isMobileLandscape &&
    Boolean(selectedCartoon && activeSource) &&
    !isTheaterFullscreen;

  return (
    <>
      <CinemaHall
        isPlaying={isPlaying}
        isDrawerOpen={isDrawerOpen}
        isTheaterFullscreen={isTheaterFullscreen}
        isLandscapeTheater={isLandscapeTheater}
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
          curtainsOpen={isPlaying && !isDrawerOpen}
          isTheaterFullscreen={isTheaterFullscreen}
          isLandscapeTheater={isLandscapeTheater}
          isMarathonMode={isMarathonMode}
          isFavorite={
            selectedCartoon ? favorites.has(selectedCartoon.id) : false
          }
          isInPlaylist={
            selectedCartoon ? playlistSet.has(selectedCartoon.id) : false
          }
          playlistPosition={playlistPosition}
          catalogCount={cartoons.length}
          onPlayStateChange={setIsPlaying}
          onSwitchSource={(source) => {
            setActiveSource(source);
            setIsPlaying(true);
          }}
          onSourceUnavailable={handleSourceUnavailable}
          onToggleFavorite={() => {
            if (selectedCartoon) {
              handleToggleFavorite(selectedCartoon.id);
            }
          }}
          onTogglePlaylist={() => {
            if (selectedCartoon) {
              handleTogglePlaylistItem(selectedCartoon.id);
            }
          }}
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
        syncStats={syncStats}
        storageSource={storageSource}
        isIndexing={isIndexing}
        curatorEmail={currentUser?.email ?? null}
        isCuratorAdmin={isCuratorAdmin}
        authBusy={authBusy}
        syncFeedback={syncFeedback}
        onClose={() => setIsSettingsOpen(false)}
        onSignInCurator={handleSignInCurator}
        onSignOutCurator={handleSignOutCurator}
        onRefreshIndex={() => runIndexUpdate()}
        onClearCache={handleClearCache}
      />
    </>
  );
}
