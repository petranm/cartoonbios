import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Film,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  Shuffle,
  SkipForward,
  Square,
  Tv,
} from 'lucide-react';
import {
  CartoonItem,
  CartoonSource,
  PLATFORM_LABELS,
  STUDIO_LABELS,
  THEME_LABELS,
} from '../types/cartoon';

interface YTPlayerInstance {
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface ArchiveMetadataFile {
  name?: string;
  format?: string;
  size?: string | number;
  private?: string | boolean;
  title?: string;
}

interface ArchiveEpisode {
  key: string;
  label: string;
  urls: string[];
}

interface ArchivePlaybackState {
  status: 'idle' | 'loading' | 'ready' | 'fallback_embed';
  episodes: ArchiveEpisode[];
  activeEpisodeIndex: number;
  activeVariantIndex: number;
}

interface VideoPlayerProps {
  cartoon: CartoonItem | null;
  activeSource: CartoonSource | null;
  isPlaying: boolean;
  isTheaterFullscreen: boolean;
  isMarathonMode: boolean;
  playlistPosition: { index: number; total: number } | null;
  catalogCount: number;
  dailymotionPlayerId: string;
  onPlayStateChange: (playing: boolean) => void;
  onSwitchSource: (source: CartoonSource) => void;
  onSourceUnavailable: (cartoonId: string, source: CartoonSource) => void;
  onNextCartoon: () => void;
  onOpenCatalog: () => void;
  onToggleFullscreen: () => void;
  onStop: () => void;
}

const INITIAL_ARCHIVE_STATE: ArchivePlaybackState = {
  status: 'idle',
  episodes: [],
  activeEpisodeIndex: 0,
  activeVariantIndex: 0,
};

function buildArchiveDownloadUrl(videoId: string, fileName: string): string {
  const encodedPath = fileName
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `https://archive.org/download/${encodeURIComponent(videoId)}/${encodedPath}`;
}

function prettifyEpisodeLabel(fileName: string, title?: string): string {
  if (title && title.trim().length > 1) {
    return title.trim();
  }
  const baseName = fileName.split('/').pop() || fileName;
  const cleaned = baseName
    .replace(/(\.ia|_512kb|\.h264)?\.mp4$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || baseName;
}

function scoreMp4Candidate(file: ArchiveMetadataFile): number {
  const format = (file.format || '').toLowerCase();
  const nameLower = (file.name || '').toLowerCase();
  const sizeBytes = Number(file.size) || 0;

  const isIaH264 = format.includes('h.264 ia') || nameLower.endsWith('.ia.mp4');
  const is512kb = format.includes('512kb') || nameLower.endsWith('_512kb.mp4');
  const isH264 = format.includes('h.264') || format.includes('mpeg4');

  // Prefer IA's official H.264 web derivatives (guaranteed AAC + H.264 + faststart for iOS Safari)
  if (isIaH264 && (sizeBytes === 0 || sizeBytes <= 600_000_000)) {
    return 100;
  }
  if (is512kb) {
    return 92;
  }
  if (isH264 && (sizeBytes === 0 || sizeBytes <= 350_000_000)) {
    return 85;
  }
  if (sizeBytes === 0 || sizeBytes <= 500_000_000) {
    return 65;
  }
  return 30;
}

function extractArchiveEpisodes(
  videoId: string,
  files: ArchiveMetadataFile[]
): ArchiveEpisode[] {
  const grouped = new Map<
    string,
    { label: string; variants: Array<{ url: string; score: number }> }
  >();

  for (const file of files) {
    if (typeof file.name !== 'string' || !/\.mp4$/i.test(file.name)) {
      continue;
    }
    if (file.private === 'true' || file.private === true) {
      continue;
    }
    if (file.name.includes('__MACOSX') || /(^|\/)\._/.test(file.name)) {
      continue;
    }
    const sizeBytes = Number(file.size) || 0;
    if (sizeBytes > 0 && sizeBytes < 50_000) {
      continue;
    }

    const baseName = file.name.split('/').pop() || file.name;
    const stem = baseName
      .replace(/(\.ia|_512kb|\.h264)?\.mp4$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    const key = stem || baseName.toLowerCase();
    const url = buildArchiveDownloadUrl(videoId, file.name);
    const score = scoreMp4Candidate(file);

    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        label: prettifyEpisodeLabel(file.name, file.title),
        variants: [{ url, score }],
      });
    } else {
      if (!existing.variants.some((v) => v.url === url)) {
        existing.variants.push({ url, score });
      }
      if (file.title && file.title.trim().length > 1) {
        existing.label = file.title.trim();
      }
    }
  }

  return Array.from(grouped.entries())
    .map(([key, entry]) => {
      entry.variants.sort((a, b) => b.score - a.score);
      return {
        key,
        label: entry.label,
        urls: entry.variants.map((v) => v.url),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'nl', { numeric: true }));
}

function getResolvedEmbedUrl(
  source: CartoonSource,
  dailymotionPlayerId: string
): string {
  if (source.platform === 'dailymotion') {
    const cleanPlayerId = dailymotionPlayerId.trim();
    if (cleanPlayerId) {
      return `https://geo.dailymotion.com/player/${encodeURIComponent(
        cleanPlayerId
      )}.html?video=${encodeURIComponent(source.videoId)}`;
    }
    return '';
  }
  if (source.platform === 'internet_archive') {
    return `https://archive.org/embed/${encodeURIComponent(source.videoId)}`;
  }
  return source.embedUrl;
}

let ytApiLoadPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT && window.YT.Player) {
    return Promise.resolve();
  }
  if (ytApiLoadPromise) {
    return ytApiLoadPromise;
  }

  ytApiLoadPromise = new Promise<void>((resolve) => {
    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    const prevCallback = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = () => {
      if (prevCallback) prevCallback();
      resolve();
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return ytApiLoadPromise;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  cartoon,
  activeSource,
  isPlaying,
  isTheaterFullscreen,
  isMarathonMode,
  playlistPosition,
  catalogCount,
  dailymotionPlayerId,
  onPlayStateChange,
  onSwitchSource,
  onSourceUnavailable,
  onNextCartoon,
  onOpenCatalog,
  onToggleFullscreen,
  onStop,
}) => {
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [iaState, setIaState] = useState<ArchivePlaybackState>(INITIAL_ARCHIVE_STATE);
  const [needsTapToPlay, setNeedsTapToPlay] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);

  const shouldAutoAdvance = isMarathonMode || Boolean(playlistPosition);
  const autoAdvanceRef = useRef(shouldAutoAdvance);
  const nextCartoonRef = useRef(onNextCartoon);
  const sourceUnavailableRef = useRef(onSourceUnavailable);

  useEffect(() => {
    autoAdvanceRef.current = shouldAutoAdvance;
  }, [shouldAutoAdvance]);

  useEffect(() => {
    nextCartoonRef.current = onNextCartoon;
  }, [onNextCartoon]);

  useEffect(() => {
    sourceUnavailableRef.current = onSourceUnavailable;
  }, [onSourceUnavailable]);

  // Resolve direct MP4 stream(s) from Internet Archive metadata for native HTML5 playback
  useEffect(() => {
    if (!cartoon || !activeSource || activeSource.platform !== 'internet_archive') {
      setIaState(INITIAL_ARCHIVE_STATE);
      setNeedsTapToPlay(false);
      setIsBuffering(false);
      return;
    }

    let cancelled = false;
    const currentCartoonId = cartoon.id;
    const currentSource = activeSource;

    setIaState({
      status: 'loading',
      episodes: [],
      activeEpisodeIndex: 0,
      activeVariantIndex: 0,
    });
    setNeedsTapToPlay(false);
    setIsBuffering(false);

    fetch(
      `https://archive.org/metadata/${encodeURIComponent(currentSource.videoId)}`,
      { signal: AbortSignal.timeout(9000) }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((meta) => {
        if (cancelled) return;
        if (!meta) {
          setIaState({
            status: 'fallback_embed',
            episodes: [],
            activeEpisodeIndex: 0,
            activeVariantIndex: 0,
          });
          return;
        }

        const isDark = Boolean(meta.is_dark);
        const isRestricted =
          meta.metadata?.['access-restricted-item'] === 'true' ||
          meta.metadata?.['access-restricted-item'] === true;

        if (isDark || isRestricted) {
          sourceUnavailableRef.current(currentCartoonId, currentSource);
          return;
        }

        const files: ArchiveMetadataFile[] = Array.isArray(meta.files)
          ? meta.files
          : [];
        const episodes = extractArchiveEpisodes(currentSource.videoId, files);

        if (episodes.length > 0) {
          setIaState({
            status: 'ready',
            episodes,
            activeEpisodeIndex: 0,
            activeVariantIndex: 0,
          });
          return;
        }

        const hasAnyPublicVideo = files.some(
          (f) =>
            typeof f.name === 'string' &&
            /\.(ogv|webm|mkv|mov)$/i.test(f.name) &&
            f.private !== 'true' &&
            f.private !== true
        );

        if (hasAnyPublicVideo) {
          setIaState({
            status: 'fallback_embed',
            episodes: [],
            activeEpisodeIndex: 0,
            activeVariantIndex: 0,
          });
        } else {
          sourceUnavailableRef.current(currentCartoonId, currentSource);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setIaState({
          status: 'fallback_embed',
          episodes: [],
          activeEpisodeIndex: 0,
          activeVariantIndex: 0,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [cartoon?.id, activeSource?.platform, activeSource?.videoId]);

  const activeArchiveEpisode =
    iaState.status === 'ready'
      ? iaState.episodes[iaState.activeEpisodeIndex] ?? null
      : null;
  const activeArchiveUrl = activeArchiveEpisode
    ? activeArchiveEpisode.urls[iaState.activeVariantIndex] ?? null
    : null;

  // Attempt autoplay whenever a new native MP4 stream is loaded; show clean tap-to-play button if mobile Safari blocks autoplay
  useEffect(() => {
    if (!activeArchiveUrl) return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    setNeedsTapToPlay(false);
    setIsBuffering(true);

    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise
        .then(() => {
          setNeedsTapToPlay(false);
        })
        .catch(() => {
          // Expected on iOS Safari when autoplay is triggered asynchronously after metadata fetch
          setNeedsTapToPlay(true);
          setIsBuffering(false);
        });
    }
  }, [activeArchiveUrl]);

  const handleManualVideoPlay = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    setNeedsTapToPlay(false);
    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        setNeedsTapToPlay(true);
      });
    }
  };

  const handleNativeVideoError = () => {
    setIsBuffering(false);
    if (!activeArchiveEpisode) return;

    if (iaState.activeVariantIndex + 1 < activeArchiveEpisode.urls.length) {
      setIaState((prev) => ({
        ...prev,
        activeVariantIndex: prev.activeVariantIndex + 1,
      }));
      return;
    }

    // All MP4 variants failed for this item — try archive.org embed as last resort
    setIaState((prev) => ({
      ...prev,
      status: 'fallback_embed',
    }));
  };

  const handleNativeVideoEnded = () => {
    if (
      iaState.status === 'ready' &&
      iaState.episodes.length > 1 &&
      iaState.activeEpisodeIndex + 1 < iaState.episodes.length &&
      !autoAdvanceRef.current
    ) {
      setIaState((prev) => ({
        ...prev,
        activeEpisodeIndex: prev.activeEpisodeIndex + 1,
        activeVariantIndex: 0,
      }));
      return;
    }

    if (autoAdvanceRef.current) {
      nextCartoonRef.current();
    } else {
      onPlayStateChange(false);
    }
  };

  // YouTube IFrame Player API integration
  useEffect(() => {
    if (!cartoon || !activeSource || activeSource.platform !== 'youtube') {
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // Ignore destroy errors
        }
        ytPlayerRef.current = null;
      }
      return;
    }

    let cancelled = false;

    loadYouTubeIframeApi().then(() => {
      if (cancelled || !ytContainerRef.current || !window.YT?.Player) return;

      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // Ignore
        }
        ytPlayerRef.current = null;
      }

      ytContainerRef.current.innerHTML = '';
      const mountEl = document.createElement('div');
      mountEl.className = 'w-full h-full';
      ytContainerRef.current.appendChild(mountEl);

      ytPlayerRef.current = new window.YT.Player(mountEl, {
        videoId: activeSource.videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: () => {
            if (!cancelled) {
              onPlayStateChange(true);
            }
          },
          onStateChange: (event) => {
            if (cancelled) return;
            const endedState = window.YT?.PlayerState?.ENDED ?? 0;
            const playingState = window.YT?.PlayerState?.PLAYING ?? 1;
            const pausedState = window.YT?.PlayerState?.PAUSED ?? 2;

            if (event.data === playingState) {
              onPlayStateChange(true);
            } else if (event.data === pausedState) {
              onPlayStateChange(false);
            } else if (event.data === endedState) {
              if (autoAdvanceRef.current) {
                nextCartoonRef.current();
              } else {
                onPlayStateChange(false);
              }
            }
          },
          onError: () => {
            if (!cancelled && cartoon && activeSource) {
              sourceUnavailableRef.current(cartoon.id, activeSource);
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // Ignore
        }
        ytPlayerRef.current = null;
      }
    };
  }, [cartoon?.id, activeSource?.platform, activeSource?.videoId, onPlayStateChange]);

  // Listen for Dailymotion postMessage end events when available
  useEffect(() => {
    if (!activeSource || activeSource.platform !== 'dailymotion') return;

    const handleMessage = (event: MessageEvent) => {
      if (typeof event.origin !== 'string' || !event.origin.includes('dailymotion')) {
        return;
      }
      const data = event.data;
      const isEnded =
        (typeof data === 'string' &&
          (data.includes('video_end') || data.includes('end'))) ||
        (typeof data === 'object' &&
          data !== null &&
          (data.event === 'video_end' || data.event === 'end'));

      if (isEnded && autoAdvanceRef.current) {
        nextCartoonRef.current();
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [activeSource]);

  const renderActiveMedia = () => {
    if (!cartoon || !activeSource) {
      if (isTheaterFullscreen) {
        return (
          <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center bg-black">
            <Film className="h-10 w-10 text-[#E0B44C] mb-3" />
            <p className="text-base font-medium text-[#F5EFE6] mb-4">
              Geen actieve cartoon geselecteerd
            </p>
            <button
              type="button"
              onClick={onNextCartoon}
              disabled={catalogCount === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#E0B44C] text-[#120E10] text-sm font-semibold hover:bg-[#ebbf5e] disabled:opacity-40 cursor-pointer"
            >
              <Shuffle className="h-4 w-4" />
              Willekeurige cartoon
            </button>
          </div>
        );
      }

      return (
        /* Classic Cinema Idle Screen */
        <div className="relative w-full h-full flex flex-col items-center justify-center px-6 py-8 text-center bg-[radial-gradient(circle_at_center,#22191c_0%,#0c090a_75%)]">
          <div className="pointer-events-none absolute inset-4 border border-[#E0B44C]/20 rounded-sm" />
          <div className="pointer-events-none absolute inset-6 border border-[#E0B44C]/10 rounded-sm" />

          <div className="relative z-10 max-w-xl flex flex-col items-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#E0B44C]/40 bg-[#E0B44C]/10 text-[#E0B44C]">
              <Film className="h-7 w-7" />
            </div>

            <p className="text-xs tracking-[0.22em] text-[#E0B44C]/90 font-medium mb-2">
              Matinee &amp; Avondvoorstelling
            </p>

            <h2 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold text-[#F5EFE6] tracking-tight text-balance mb-3">
              Het doek wacht op de volgende klassieker
            </h2>

            <p className="text-sm sm:text-base text-[#C4B7AA] max-w-md mb-6 leading-relaxed">
              {catalogCount > 0
                ? `${catalogCount} geïndexeerde tekenfilms uit het archief staan klaar om af te spelen.`
                : 'De archieven worden geladen voor jouw nostalgische cartoon-voorstelling.'}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onNextCartoon}
                disabled={catalogCount === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#E0B44C] text-[#120E10] text-sm font-semibold hover:bg-[#ebbf5e] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shuffle className="h-4 w-4" />
                Willekeurige cartoon
              </button>

              <button
                type="button"
                onClick={onOpenCatalog}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-[#E0B44C]/35 bg-[#1C1618] text-[#F5EFE6] text-sm font-medium hover:bg-[#281F22] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Tv className="h-4 w-4 text-[#E0B44C]" />
                Open programma
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (activeSource.platform === 'youtube') {
      return (
        <div
          ref={ytContainerRef}
          className="w-full h-full bg-black"
          aria-label={`Videospeler voor ${cartoon.title}`}
        />
      );
    }

    if (activeSource.platform === 'internet_archive') {
      if (iaState.status === 'loading' || iaState.status === 'idle') {
        return (
          <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#090708] text-center px-6">
            {cartoon.thumbnailUrl && (
              <img
                src={cartoon.thumbnailUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-20 blur-sm"
              />
            )}
            <div className="relative z-10 flex flex-col items-center gap-3">
              <Loader2 className="h-9 w-9 text-[#E0B44C] animate-spin" />
              <p className="text-sm font-medium text-[#F5EFE6]">
                Filmrol laden...
              </p>
            </div>
          </div>
        );
      }

      if (iaState.status === 'ready' && activeArchiveUrl) {
        return (
          <div className="relative w-full h-full bg-black">
            <video
              ref={videoRef}
              key={activeArchiveUrl}
              src={activeArchiveUrl}
              poster={cartoon.thumbnailUrl || undefined}
              controls
              playsInline
              autoPlay
              preload="metadata"
              onLoadedData={() => setIsBuffering(false)}
              onCanPlay={() => setIsBuffering(false)}
              onWaiting={() => setIsBuffering(true)}
              onPlaying={() => {
                setIsBuffering(false);
                setNeedsTapToPlay(false);
                onPlayStateChange(true);
              }}
              onPlay={() => {
                setNeedsTapToPlay(false);
                onPlayStateChange(true);
              }}
              onPause={() => onPlayStateChange(false)}
              onEnded={handleNativeVideoEnded}
              onError={handleNativeVideoError}
              className="w-full h-full bg-black object-contain"
              aria-label={cartoon.title}
            />

            {isBuffering && !needsTapToPlay && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                <Loader2 className="h-9 w-9 text-[#E0B44C] animate-spin drop-shadow" />
              </div>
            )}

            {needsTapToPlay && (
              <button
                type="button"
                onClick={handleManualVideoPlay}
                className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/55 hover:bg-black/45 transition-colors cursor-pointer"
                aria-label={`Start ${cartoon.title}`}
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E0B44C] text-[#120E10] shadow-[0_8px_32px_rgba(0,0,0,0.65)]">
                  <Play className="h-7 w-7 fill-current ml-0.5" />
                </span>
                <span className="px-3.5 py-1.5 rounded-md bg-black/75 border border-[#E0B44C]/35 text-xs sm:text-sm font-semibold text-[#F5EFE6]">
                  Tik om af te spelen
                </span>
              </button>
            )}
          </div>
        );
      }

      // Fallback to Internet Archive iframe embed (without forced autoplay so mobile tap works)
      return (
        <iframe
          key={`ia-embed-${activeSource.videoId}`}
          src={getResolvedEmbedUrl(activeSource, dailymotionPlayerId)}
          title={cartoon.title}
          className="w-full h-full border-0 bg-black"
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      );
    }

    // Dailymotion player embed (only with registered Player ID; never load blocked anonymous iframe)
    const dmEmbedUrl = getResolvedEmbedUrl(activeSource, dailymotionPlayerId);
    if (!dmEmbedUrl) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center bg-[#0C090A]">
          <Film className="h-9 w-9 text-[#E0B44C] mb-3" />
          <p className="text-sm sm:text-base font-semibold text-[#F5EFE6] mb-1.5">
            Dailymotion vereist een eigen Player ID
          </p>
          <p className="text-xs sm:text-sm text-[#B7A99C] max-w-md mb-5 leading-relaxed">
            Zonder Dailymotion Studio Player ID blokkeert Dailymotion ingesloten video&apos;s. Stel een Player ID in bij Instellingen of open deze video direct op Dailymotion.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={`https://www.dailymotion.com/video/${encodeURIComponent(
                activeSource.videoId
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E0B44C] text-[#120E10] text-xs sm:text-sm font-semibold hover:bg-[#ebbf5e] transition-colors"
            >
              <ExternalLink className="h-4 w-4" />
              Open op Dailymotion
            </a>
            <button
              type="button"
              onClick={onNextCartoon}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-[#E0B44C]/35 bg-[#1C1618] text-[#F5EFE6] text-xs sm:text-sm font-medium hover:bg-[#281F22] transition-colors cursor-pointer"
            >
              <SkipForward className="h-4 w-4 text-[#E0B44C]" />
              Volgende cartoon
            </button>
          </div>
        </div>
      );
    }

    return (
      <iframe
        key={`${activeSource.platform}-${activeSource.videoId}-${dailymotionPlayerId}`}
        src={dmEmbedUrl}
        title={cartoon.title}
        className="w-full h-full border-0 bg-black"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  };

  return (
    <div
      className={
        isTheaterFullscreen
          ? 'fixed inset-0 z-50 w-screen h-[100dvh] bg-black overflow-hidden'
          : 'relative w-full flex flex-col'
      }
    >
      {/* Silver Screen Frame (single persistent mount across normal & fullscreen) */}
      <div
        className={
          isTheaterFullscreen
            ? 'relative w-full h-full bg-black overflow-hidden'
            : 'relative w-full aspect-video bg-[#070607] rounded-md overflow-hidden border border-[#E0B44C]/30 shadow-[0_0_70px_rgba(245,239,230,0.08)]'
        }
      >
        {renderActiveMedia()}
      </div>

      {/* Menu-free fullscreen exit button: hidden until hover/focus on desktop, subtle corner tap on touch */}
      {isTheaterFullscreen && (
        <div className="group fixed top-0 right-0 z-50 p-3">
          <button
            type="button"
            onClick={onToggleFullscreen}
            title="Bioscoopzaal tonen (F of Esc)"
            aria-label="Bioscoopzaal tonen"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-black/75 border border-white/20 text-xs font-medium text-white/90 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-60 transition-opacity duration-200 cursor-pointer backdrop-blur-sm"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sluit volledig scherm</span>
          </button>
        </div>
      )}

      {/* Control Strip Directly Below Screen (hidden in Levensgroot webapp mode) */}
      {!isTheaterFullscreen && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md bg-[#161113]/95 border border-[#E0B44C]/18">
          <div className="min-w-0 flex-1">
            {cartoon && activeSource ? (
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm sm:text-base font-semibold text-[#F5EFE6] truncate">
                    {cartoon.title}
                  </h3>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#B7A99C]">
                  <span>{STUDIO_LABELS[cartoon.studio]}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {cartoon.themes.map((t) => THEME_LABELS[t]).join(', ')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#E0B44C]">
                    Bron: {PLATFORM_LABELS[activeSource.platform]}
                  </span>
                  {playlistPosition && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#F5EFE6] font-mono-nums">
                        Afspeellijst {playlistPosition.index + 1}/{playlistPosition.total}
                      </span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-xs sm:text-sm text-[#B7A99C]">
                Kies een cartoon uit het programma of start een willekeurige voorstelling.
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Multi-episode selector for Internet Archive collections */}
            {activeSource?.platform === 'internet_archive' &&
              iaState.status === 'ready' &&
              iaState.episodes.length > 1 && (
                <label className="inline-flex items-center gap-1.5 text-xs text-[#B7A99C]">
                  <span className="hidden sm:inline">Aflevering:</span>
                  <select
                    aria-label="Kies aflevering"
                    value={iaState.activeEpisodeIndex}
                    onChange={(e) =>
                      setIaState((prev) => ({
                        ...prev,
                        activeEpisodeIndex: Number(e.target.value),
                        activeVariantIndex: 0,
                      }))
                    }
                    className="max-w-[200px] sm:max-w-[240px] truncate px-2.5 py-1.5 rounded-md bg-[#0E0B0C] border border-[#E0B44C]/25 text-xs text-[#F5EFE6] focus:outline-none focus:border-[#E0B44C]"
                  >
                    {iaState.episodes.map((ep, idx) => (
                      <option key={ep.key} value={idx}>
                        {idx + 1}. {ep.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

            {/* Direct escape link if a browser/adblocker blocks Dailymotion embed */}
            {cartoon && activeSource?.platform === 'dailymotion' && (
              <a
                href={`https://www.dailymotion.com/video/${encodeURIComponent(
                  activeSource.videoId
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#221A1D] border border-[#E0B44C]/20 text-xs font-medium text-[#D6C9BC] hover:text-[#F5EFE6] hover:border-[#E0B44C]/45 transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#E0B44C]" />
                Open op Dailymotion
              </a>
            )}

            {/* Switch Source Control when multiple sources exist */}
            {cartoon && cartoon.sources.length > 1 && activeSource && (
              <div
                className="flex items-center gap-1 p-1 rounded-md bg-[#0E0B0C] border border-[#E0B44C]/20"
                role="group"
                aria-label="Wissel bron"
              >
                <span className="hidden sm:inline-flex items-center gap-1 px-2 text-xs text-[#B7A99C] whitespace-nowrap">
                  <RefreshCw className="h-3 w-3 text-[#E0B44C]" />
                  Wissel bron:
                </span>
                {cartoon.sources.map((src) => {
                  const isSelected =
                    src.platform === activeSource.platform &&
                    src.videoId === activeSource.videoId;
                  return (
                    <button
                      key={`${src.platform}-${src.videoId}`}
                      type="button"
                      onClick={() => onSwitchSource(src)}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected
                          ? 'bg-[#E0B44C] text-[#120E10]'
                          : 'text-[#D6C9BC] hover:bg-[#261E21] hover:text-[#F5EFE6]'
                      }`}
                    >
                      {PLATFORM_LABELS[src.platform]}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Next Cartoon (playlist next or random next) */}
            {cartoon && (
              <button
                type="button"
                onClick={onNextCartoon}
                disabled={catalogCount === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#221A1D] border border-[#E0B44C]/25 text-xs font-medium text-[#F5EFE6] hover:bg-[#2E2327] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={
                  playlistPosition
                    ? 'Speel de volgende cartoon uit de afspeellijst'
                    : 'Speel de volgende willekeurige cartoon'
                }
              >
                <SkipForward className="h-3.5 w-3.5 text-[#E0B44C]" />
                {playlistPosition ? 'Volgende uit lijst' : 'Volgende cartoon'}
              </button>
            )}

            {/* Stop playback & bring curtains/lights back */}
            {cartoon && isPlaying && (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#221A1D] border border-[#F5EFE6]/15 text-xs font-medium text-[#D6C9BC] hover:bg-[#2E2327] hover:text-[#F5EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Stop video en zet zaallicht weer aan"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
            )}

            {/* Fullscreen / Theater Fill Button */}
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#E0B44C] text-[#120E10] text-xs font-semibold hover:bg-[#ebbf5e] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Levensgroot / Volledig scherm zonder menu (toets F)"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Levensgroot (F)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
