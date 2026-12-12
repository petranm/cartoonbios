import React, { useEffect, useRef } from 'react';
import {
  Film,
  Maximize2,
  Minimize2,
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

interface VideoPlayerProps {
  cartoon: CartoonItem | null;
  activeSource: CartoonSource | null;
  isPlaying: boolean;
  isTheaterFullscreen: boolean;
  isMarathonMode: boolean;
  playlistPosition: { index: number; total: number } | null;
  catalogCount: number;
  onPlayStateChange: (playing: boolean) => void;
  onSwitchSource: (source: CartoonSource) => void;
  onSourceUnavailable: (cartoonId: string, source: CartoonSource) => void;
  onNextCartoon: () => void;
  onOpenCatalog: () => void;
  onToggleFullscreen: () => void;
  onStop: () => void;
}

function getResolvedEmbedUrl(source: CartoonSource): string {
  if (source.platform === 'dailymotion') {
    if (source.embedUrl.startsWith('https://geo.dailymotion.com/')) {
      return source.embedUrl;
    }
    return `https://geo.dailymotion.com/player.html?video=${encodeURIComponent(
      source.videoId
    )}`;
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

  // Verify Internet Archive item is not dark/restricted/private-only before/during playback
  useEffect(() => {
    if (!cartoon || !activeSource || activeSource.platform !== 'internet_archive') {
      return;
    }

    let cancelled = false;
    const currentCartoonId = cartoon.id;
    const currentSource = activeSource;

    fetch(
      `https://archive.org/metadata/${encodeURIComponent(currentSource.videoId)}`,
      { signal: AbortSignal.timeout(7000) }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((meta) => {
        if (cancelled || !meta) return;

        const isDark = Boolean(meta.is_dark);
        const isRestricted =
          meta.metadata?.['access-restricted-item'] === 'true' ||
          meta.metadata?.['access-restricted-item'] === true;

        const files: Array<{ name?: string; private?: string | boolean }> =
          Array.isArray(meta.files) ? meta.files : [];
        const hasPublicVideo =
          files.length === 0 ||
          files.some(
            (f) =>
              typeof f.name === 'string' &&
              /\.(mp4|ogv|webm|mkv|mov)$/i.test(f.name) &&
              f.private !== 'true' &&
              f.private !== true
          );

        if (isDark || isRestricted || !hasPublicVideo) {
          sourceUnavailableRef.current(currentCartoonId, currentSource);
        }
      })
      .catch(() => {
        // Ignore transient network timeouts during metadata check
      });

    return () => {
      cancelled = true;
    };
  }, [cartoon?.id, activeSource?.platform, activeSource?.videoId]);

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

  // Menu-free full-bleed webapp/fullscreen experience
  if (isTheaterFullscreen) {
    return (
      <div className="fixed inset-0 z-50 w-screen h-screen bg-black overflow-hidden">
        {cartoon && activeSource ? (
          activeSource.platform === 'youtube' ? (
            <div
              ref={ytContainerRef}
              className="w-full h-full bg-black"
              aria-label={`Videospeler voor ${cartoon.title}`}
            />
          ) : (
            <iframe
              key={`${activeSource.platform}-${activeSource.videoId}`}
              src={getResolvedEmbedUrl(activeSource)}
              title={cartoon.title}
              className="w-full h-full border-0 bg-black"
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )
        ) : (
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
        )}

        {/* Invisible corner exit trigger: only revealed on hover or focus, zero persistent bar */}
        <div className="group fixed top-0 right-0 z-50 p-3">
          <button
            type="button"
            onClick={onToggleFullscreen}
            title="Bioscoopzaal tonen (F of Esc)"
            aria-label="Bioscoopzaal tonen"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-black/75 border border-white/20 text-xs font-medium text-white/90 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-200 cursor-pointer backdrop-blur-sm"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Sluit volledig scherm
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        isTheaterFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-black'
          : 'relative w-full flex flex-col'
      }
    >
      {/* Silver Screen Frame */}
      <div
        className={
          isTheaterFullscreen
            ? 'relative flex-1 w-full bg-black overflow-hidden'
            : 'relative w-full aspect-video bg-[#070607] rounded-md overflow-hidden border border-[#E0B44C]/30 shadow-[0_0_70px_rgba(245,239,230,0.08)]'
        }
      >
        {cartoon && activeSource ? (
          activeSource.platform === 'youtube' ? (
            <div
              ref={ytContainerRef}
              className="w-full h-full bg-black"
              aria-label={`Videospeler voor ${cartoon.title}`}
            />
          ) : (
            <iframe
              key={`${activeSource.platform}-${activeSource.videoId}`}
              src={getResolvedEmbedUrl(activeSource)}
              title={cartoon.title}
              className="w-full h-full border-0 bg-black"
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )
        ) : (
          /* Classic Cinema Idle Screen */
          <div className="relative w-full h-full flex flex-col items-center justify-center px-6 py-8 text-center bg-[radial-gradient(circle_at_center,#22191c_0%,#0c090a_75%)]">
            {/* Subtle vintage film border lines */}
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
        )}
      </div>

      {/* Control Strip Directly Below Screen */}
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
    </div>
  );
};
