import React, { useEffect, useRef, useState } from 'react';
import {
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
  MediaStreamOption,
  PLATFORM_LABELS,
  STUDIO_LABELS,
  THEME_LABELS,
} from '../types/cartoon';

interface ArchiveMetadataFile {
  name?: string;
  format?: string;
  size?: string | number;
  private?: string | boolean;
  title?: string;
}

interface ResolvedEpisode {
  key: string;
  label: string;
  streams: MediaStreamOption[];
}

interface NativePlaybackState {
  status: 'idle' | 'loading' | 'ready' | 'fallback_embed';
  episodes: ResolvedEpisode[];
  activeEpisodeIndex: number;
  activeVariantIndex: number;
}

interface VideoPlayerProps {
  cartoon: CartoonItem | null;
  activeSource: CartoonSource | null;
  isPlaying: boolean;
  curtainsOpen: boolean;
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

const INITIAL_NATIVE_STATE: NativePlaybackState = {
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

function scoreArchiveMp4(file: ArchiveMetadataFile): number {
  const format = (file.format || '').toLowerCase();
  const nameLower = (file.name || '').toLowerCase();
  const sizeBytes = Number(file.size) || 0;

  const isIaH264 = format.includes('h.264 ia') || nameLower.endsWith('.ia.mp4');
  const is512kb = format.includes('512kb') || nameLower.endsWith('_512kb.mp4');
  const isH264 = format.includes('h.264') || format.includes('mpeg4');

  if (isIaH264 && (sizeBytes === 0 || sizeBytes <= 600_000_000)) return 100;
  if (is512kb) return 92;
  if (isH264 && (sizeBytes === 0 || sizeBytes <= 350_000_000)) return 85;
  if (sizeBytes === 0 || sizeBytes <= 500_000_000) return 65;
  return 30;
}

function extractArchiveEpisodes(
  videoId: string,
  files: ArchiveMetadataFile[]
): ResolvedEpisode[] {
  const grouped = new Map<
    string,
    { label: string; variants: Array<{ url: string; score: number }> }
  >();

  for (const file of files) {
    if (typeof file.name !== 'string' || !/\.mp4$/i.test(file.name)) continue;
    if (file.private === 'true' || file.private === true) continue;
    if (file.name.includes('__MACOSX') || /(^|\/)\._/.test(file.name)) continue;
    const sizeBytes = Number(file.size) || 0;
    if (sizeBytes > 0 && sizeBytes < 50_000) continue;

    const baseName = file.name.split('/').pop() || file.name;
    const stem = baseName
      .replace(/(\.ia|_512kb|\.h264)?\.mp4$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    const key = stem || baseName.toLowerCase();
    const url = buildArchiveDownloadUrl(videoId, file.name);
    const score = scoreArchiveMp4(file);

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
        streams: entry.variants.map((v) => ({ url: v.url, type: 'video/mp4' })),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'nl', { numeric: true }));
}

function getFallbackEmbedUrl(source: CartoonSource): string {
  if (source.platform === 'internet_archive') {
    return `https://archive.org/embed/${encodeURIComponent(source.videoId)}`;
  }
  if (source.platform === 'peertube') {
    try {
      const url = new URL(source.embedUrl);
      url.searchParams.set('autoplay', '1');
      url.searchParams.set('peertubeLink', '0');
      return url.toString();
    } catch {
      return source.embedUrl;
    }
  }
  return source.embedUrl;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  cartoon,
  activeSource,
  isPlaying,
  curtainsOpen,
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
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [playback, setPlayback] =
    useState<NativePlaybackState>(INITIAL_NATIVE_STATE);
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

  // Resolve direct HTML5 stream(s) for Internet Archive, Wikimedia Commons, and PeerTube
  useEffect(() => {
    if (!cartoon || !activeSource) {
      setPlayback(INITIAL_NATIVE_STATE);
      setNeedsTapToPlay(false);
      setIsBuffering(false);
      return;
    }

    let cancelled = false;
    const currentCartoonId = cartoon.id;
    const currentSource = activeSource;

    setNeedsTapToPlay(false);
    setIsBuffering(false);

    // 1. Wikimedia Commons: streams (WebM VP9 + QuickTime MOV) are already indexed
    if (currentSource.platform === 'wikimedia') {
      const streams = currentSource.mediaStreams ?? [];
      if (streams.length > 0) {
        setPlayback({
          status: 'ready',
          episodes: [
            {
              key: currentSource.videoId,
              label: cartoon.title,
              streams,
            },
          ],
          activeEpisodeIndex: 0,
          activeVariantIndex: 0,
        });
      } else {
        sourceUnavailableRef.current(currentCartoonId, currentSource);
      }
      return;
    }

    // 2. PeerTube: try resolving direct MP4 stream via open PeerTube API, fallback cleanly to PeerTube embed iframe
    if (currentSource.platform === 'peertube') {
      setPlayback({
        status: 'loading',
        episodes: [],
        activeEpisodeIndex: 0,
        activeVariantIndex: 0,
      });

      let apiUrl = '';
      try {
        apiUrl = new URL(
          `/api/v1/videos/${encodeURIComponent(currentSource.videoId)}`,
          currentSource.embedUrl
        ).toString();
      } catch {
        setPlayback({
          status: 'fallback_embed',
          episodes: [],
          activeEpisodeIndex: 0,
          activeVariantIndex: 0,
        });
        return;
      }

      fetch(apiUrl, { signal: AbortSignal.timeout(5000) })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (cancelled) return;
          const files: Array<{
            fileUrl?: string;
            resolution?: { id?: number };
          }> = Array.isArray(data?.files) ? data.files : [];

          const mp4Files = files
            .filter(
              (f) =>
                typeof f.fileUrl === 'string' &&
                f.fileUrl.startsWith('https://') &&
                /\.mp4(\?|$)/i.test(f.fileUrl)
            )
            .sort((a, b) => {
              const score = (res = 0) => {
                if (res >= 480 && res <= 720) return 100;
                if (res > 720 && res <= 1080) return 85;
                if (res >= 360) return 70;
                return 40;
              };
              return score(b.resolution?.id) - score(a.resolution?.id);
            });

          if (mp4Files.length > 0) {
            setPlayback({
              status: 'ready',
              episodes: [
                {
                  key: currentSource.videoId,
                  label: cartoon.title,
                  streams: mp4Files.map((f) => ({
                    url: f.fileUrl as string,
                    type: 'video/mp4',
                  })),
                },
              ],
              activeEpisodeIndex: 0,
              activeVariantIndex: 0,
            });
          } else {
            // HLS-only or embed-only PeerTube instance: use clean open PeerTube iframe
            setPlayback({
              status: 'fallback_embed',
              episodes: [],
              activeEpisodeIndex: 0,
              activeVariantIndex: 0,
            });
          }
        })
        .catch(() => {
          if (cancelled) return;
          setPlayback({
            status: 'fallback_embed',
            episodes: [],
            activeEpisodeIndex: 0,
            activeVariantIndex: 0,
          });
        });

      return () => {
        cancelled = true;
      };
    }

    // 3. Internet Archive: resolve direct MP4 stream(s) from public metadata API
    setPlayback({
      status: 'loading',
      episodes: [],
      activeEpisodeIndex: 0,
      activeVariantIndex: 0,
    });

    fetch(
      `https://archive.org/metadata/${encodeURIComponent(currentSource.videoId)}`,
      { signal: AbortSignal.timeout(9000) }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((meta) => {
        if (cancelled) return;
        if (!meta) {
          setPlayback({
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
          setPlayback({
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
          setPlayback({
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
        setPlayback({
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

  const activeEpisode =
    playback.status === 'ready'
      ? playback.episodes[playback.activeEpisodeIndex] ?? null
      : null;

  const isMultiSourceWikimedia =
    activeSource?.platform === 'wikimedia' &&
    Boolean(activeEpisode && activeEpisode.streams.length > 1);

  const activeSingleStream =
    activeEpisode && !isMultiSourceWikimedia
      ? activeEpisode.streams[playback.activeVariantIndex] ?? null
      : null;

  const activePlaybackKey = isMultiSourceWikimedia
    ? `wm-${activeSource?.videoId}-${playback.activeEpisodeIndex}`
    : activeSingleStream?.url ?? '';

  // Attempt autoplay whenever a native HTML5 stream mounts; show tap-to-play overlay if mobile Safari blocks autoplay
  useEffect(() => {
    if (!activePlaybackKey) return;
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
          setNeedsTapToPlay(true);
          setIsBuffering(false);
        });
    }
  }, [activePlaybackKey]);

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
    if (!activeEpisode || !activeSource || !cartoon) return;

    if (
      !isMultiSourceWikimedia &&
      playback.activeVariantIndex + 1 < activeEpisode.streams.length
    ) {
      setPlayback((prev) => ({
        ...prev,
        activeVariantIndex: prev.activeVariantIndex + 1,
      }));
      return;
    }

    if (activeSource.platform === 'wikimedia') {
      sourceUnavailableRef.current(cartoon.id, activeSource);
      return;
    }

    // Fallback to open iframe embed (Internet Archive or PeerTube)
    setPlayback((prev) => ({
      ...prev,
      status: 'fallback_embed',
    }));
  };

  const handleNativeVideoEnded = () => {
    if (
      playback.status === 'ready' &&
      playback.episodes.length > 1 &&
      playback.activeEpisodeIndex + 1 < playback.episodes.length &&
      !autoAdvanceRef.current
    ) {
      setPlayback((prev) => ({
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
        /* Classic Cinema Idle Screen (responsive scaling so text & CTA buttons never clip on any viewport) */
        <div className="relative w-full h-full flex flex-col items-center justify-center px-4 py-6 sm:px-6 sm:py-5 text-center bg-[radial-gradient(circle_at_center,#22191c_0%,#0c090a_75%)]">
          <div className="pointer-events-none absolute inset-2.5 sm:inset-3.5 border border-[#E0B44C]/20 rounded-sm" />
          <div className="pointer-events-none absolute inset-4 sm:inset-5 border border-[#E0B44C]/10 rounded-sm" />

          <div className="relative z-10 max-w-xl flex flex-col items-center">
            <div className="mb-2.5 sm:mb-3 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-[#E0B44C]/40 bg-[#E0B44C]/10 text-[#E0B44C]">
              <Film className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>

            <p className="text-[11px] sm:text-xs tracking-[0.18em] sm:tracking-[0.22em] text-[#E0B44C]/90 font-medium mb-1 sm:mb-1.5">
              Matinee &amp; Avondvoorstelling
            </p>

            <h2 className="font-display text-xl sm:text-2xl lg:text-3xl xl:text-4xl font-bold text-[#F5EFE6] tracking-tight text-balance mb-2 sm:mb-2.5 leading-snug">
              Het doek wacht op de volgende klassieker
            </h2>

            <p className="text-xs sm:text-sm lg:text-base text-[#C4B7AA] max-w-md mb-4 sm:mb-5 leading-relaxed">
              {catalogCount > 0
                ? `${catalogCount} geïndexeerde tekenfilms uit open archieven staan klaar om af te spelen.`
                : 'De archieven worden geladen voor jouw nostalgische cartoon-voorstelling.'}
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 sm:gap-3 w-full sm:w-auto max-w-[260px] sm:max-w-none">
              <button
                type="button"
                onClick={onNextCartoon}
                disabled={catalogCount === 0}
                className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 sm:px-5 py-2 rounded-md bg-[#E0B44C] text-[#120E10] text-xs sm:text-sm font-semibold hover:bg-[#ebbf5e] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shuffle className="h-4 w-4" />
                Willekeurige cartoon
              </button>

              <button
                type="button"
                onClick={onOpenCatalog}
                className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 sm:px-5 py-2 rounded-md border border-[#E0B44C]/35 bg-[#1C1618] text-[#F5EFE6] text-xs sm:text-sm font-medium hover:bg-[#281F22] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Tv className="h-4 w-4 text-[#E0B44C]" />
                Open programma
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (playback.status === 'loading' || playback.status === 'idle') {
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

    if (playback.status === 'ready' && activeEpisode) {
      return (
        <div className="relative w-full h-full bg-black">
          <video
            ref={videoRef}
            key={activePlaybackKey}
            src={isMultiSourceWikimedia ? undefined : activeSingleStream?.url}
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
          >
            {isMultiSourceWikimedia &&
              activeEpisode.streams.map((stream) => (
                <source key={stream.url} src={stream.url} type={stream.type} />
              ))}
          </video>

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

    // Open fallback iframe embed (Internet Archive or PeerTube)
    return (
      <iframe
        key={`embed-${activeSource.platform}-${activeSource.videoId}`}
        src={getFallbackEmbedUrl(activeSource)}
        title={cartoon.title}
        className="w-full h-full border-0 bg-black"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  };

  const hasActiveMedia = Boolean(cartoon && activeSource);

  return (
    <div
      className={
        isTheaterFullscreen
          ? 'fixed inset-0 z-50 w-screen h-[100dvh] bg-black overflow-hidden'
          : 'relative w-full flex flex-col'
      }
    >
      {/* Velvet Proscenium Box framing ONLY the Silver Screen (never covering the control strip below) */}
      <div
        className={
          isTheaterFullscreen
            ? 'w-full h-full'
            : 'relative rounded-lg overflow-hidden bg-[#0E0A0B] border border-[#E0B44C]/18 shadow-[0_24px_80px_rgba(0,0,0,0.85)]'
        }
      >
        {/* Top Velvet Valance */}
        {!isTheaterFullscreen && (
          <div
            aria-hidden="true"
            className="relative z-30 h-4 sm:h-5 w-full velvet-valance border-b border-[#E0B44C]/25"
          />
        )}

        {/* Screen Stage with Side Velvet Curtains */}
        <div
          className={
            isTheaterFullscreen
              ? 'w-full h-full'
              : 'relative px-4 sm:px-10 md:px-14 lg:px-20 py-2.5 sm:py-4'
          }
        >
          {/* Left Velvet Curtain (flush frame so zero text/video is ever hidden) */}
          {!isTheaterFullscreen && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute top-0 bottom-0 left-0 w-4 sm:w-14 md:w-20 lg:w-28 z-20 velvet-curtain-left curtain-transition transition-transform duration-700 ease-out ${
                curtainsOpen ? '-translate-x-[75%]' : 'translate-x-0'
              }`}
            />
          )}

          {/* Right Velvet Curtain */}
          {!isTheaterFullscreen && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute top-0 bottom-0 right-0 w-4 sm:w-14 md:w-20 lg:w-28 z-20 velvet-curtain-right curtain-transition transition-transform duration-700 ease-out ${
                curtainsOpen ? 'translate-x-[75%]' : 'translate-x-0'
              }`}
            />
          )}

          {/* Silver Screen Frame (single persistent mount across normal & fullscreen) */}
          <div
            className={
              isTheaterFullscreen
                ? 'relative z-10 w-full h-full bg-black overflow-hidden'
                : `relative z-10 w-full ${
                    hasActiveMedia
                      ? 'aspect-video'
                      : 'min-h-[280px] sm:min-h-0 sm:aspect-video'
                  } bg-[#070607] rounded-md overflow-hidden border border-[#E0B44C]/30 shadow-[0_0_70px_rgba(245,239,230,0.08)]`
            }
          >
            {renderActiveMedia()}
          </div>
        </div>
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

      {/* Control Strip Directly Below Proscenium (always unobstructed on mobile & desktop) */}
      {!isTheaterFullscreen && (
        <div className="mt-2.5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 rounded-md bg-[#161113]/95 border border-[#E0B44C]/18">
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
            {playback.status === 'ready' && playback.episodes.length > 1 && (
              <label className="inline-flex items-center gap-1.5 text-xs text-[#B7A99C]">
                <span className="hidden sm:inline">Aflevering:</span>
                <select
                  aria-label="Kies aflevering"
                  value={playback.activeEpisodeIndex}
                  onChange={(e) =>
                    setPlayback((prev) => ({
                      ...prev,
                      activeEpisodeIndex: Number(e.target.value),
                      activeVariantIndex: 0,
                    }))
                  }
                  className="max-w-[200px] sm:max-w-[240px] truncate px-2.5 py-1.5 rounded-md bg-[#0E0B0C] border border-[#E0B44C]/25 text-xs text-[#F5EFE6] focus:outline-none focus:border-[#E0B44C]"
                >
                  {playback.episodes.map((ep, idx) => (
                    <option key={ep.key} value={idx}>
                      {idx + 1}. {ep.label}
                    </option>
                  ))}
                </select>
              </label>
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
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md bg-[#E0B44C] text-[#120E10] text-xs font-semibold hover:bg-[#ebbf5e] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Levensgroot / Volledig scherm zonder menu (toets F)"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>
                Levensgroot<span className="hidden sm:inline"> (F)</span>
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
