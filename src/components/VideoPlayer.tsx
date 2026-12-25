import React, { useEffect, useRef, useState } from 'react';
import {
  Cast,
  Check,
  Copy,
  ExternalLink,
  Film,
  Heart,
  ListPlus,
  Loader2,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Play,
  RefreshCw,
  Share2,
  Shuffle,
  SkipForward,
  Square,
  Tv,
  X,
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

interface ArchiveServerHints {
  d1?: string;
  d2?: string;
  dir?: string;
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

interface CastableVideoElement extends HTMLVideoElement {
  webkitShowPlaybackTargetPicker?: () => void;
  webkitCurrentPlaybackTargetIsWireless?: boolean;
  webkitSupportsPresentationMode?: (mode: string) => boolean;
  webkitSetPresentationMode?: (mode: string) => void;
  webkitPresentationMode?: string;
}

interface VideoPlayerProps {
  cartoon: CartoonItem | null;
  activeSource: CartoonSource | null;
  isPlaying: boolean;
  curtainsOpen: boolean;
  isTheaterFullscreen: boolean;
  isLandscapeTheater: boolean;
  isMarathonMode: boolean;
  isFavorite: boolean;
  isInPlaylist: boolean;
  playlistPosition: { index: number; total: number } | null;
  catalogCount: number;
  onPlayStateChange: (playing: boolean) => void;
  onSwitchSource: (source: CartoonSource) => void;
  onSourceUnavailable: (cartoonId: string, source: CartoonSource) => void;
  onToggleFavorite: () => void;
  onTogglePlaylist: () => void;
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

function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return isIOSDevice() || /Android|Mobile/i.test(navigator.userAgent || '');
}

function isSafariEngine(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return isIOSDevice() || (/Safari/i.test(ua) && !/Chrome|Chromium|Edg|Firefox/i.test(ua));
}

function encodeArchivePath(fileName: string): string {
  return fileName
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function buildArchiveStreamUrls(
  videoId: string,
  fileName: string,
  hints?: ArchiveServerHints
): string[] {
  const encodedPath = encodeArchivePath(fileName);
  const urls: string[] = [];

  // Direct Archive.org storage node URLs eliminate cross-origin 302 redirects on byte-range requests
  // which frequently stall CoreMedia/AVPlayer on iOS Safari.
  if (hints?.dir && hints.dir.startsWith('/')) {
    const cleanDir = hints.dir.replace(/\/+$/, '');
    if (hints.d1 && /^[a-z0-9.-]+$/i.test(hints.d1)) {
      urls.push(`https://${hints.d1}${cleanDir}/${encodedPath}`);
    }
    if (
      hints.d2 &&
      hints.d2 !== hints.d1 &&
      /^[a-z0-9.-]+$/i.test(hints.d2)
    ) {
      urls.push(`https://${hints.d2}${cleanDir}/${encodedPath}`);
    }
  }

  urls.push(
    `https://archive.org/download/${encodeURIComponent(videoId)}/${encodedPath}`
  );
  return urls;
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

function scoreArchiveMp4(
  file: ArchiveMetadataFile,
  preferCompactMobile: boolean
): number {
  const format = (file.format || '').toLowerCase();
  const nameLower = (file.name || '').toLowerCase();
  const sizeBytes = Number(file.size) || 0;

  const isIaH264 = format.includes('h.264 ia') || nameLower.endsWith('.ia.mp4');
  const is512kb = format.includes('512kb') || nameLower.endsWith('_512kb.mp4');
  const isH264 = format.includes('h.264') || format.includes('mpeg4');

  // _512kb.mp4 files are faststart H.264 baseline (~25 MB) and start near-instantly on mobile
  if (preferCompactMobile) {
    if (is512kb) return 110;
    if (isIaH264 && (sizeBytes === 0 || sizeBytes <= 140_000_000)) return 98;
    if (isH264 && (sizeBytes === 0 || sizeBytes <= 120_000_000)) return 90;
    if (isIaH264 && sizeBytes <= 400_000_000) return 75;
    if (sizeBytes === 0 || sizeBytes <= 350_000_000) return 60;
    return 25;
  }

  if (isIaH264 && (sizeBytes === 0 || sizeBytes <= 180_000_000)) return 105;
  if (is512kb) return 96;
  if (isIaH264 && sizeBytes <= 500_000_000) return 90;
  if (isH264 && (sizeBytes === 0 || sizeBytes <= 250_000_000)) return 84;
  if (sizeBytes === 0 || sizeBytes <= 500_000_000) return 65;
  return 30;
}

function extractArchiveEpisodes(
  videoId: string,
  files: ArchiveMetadataFile[],
  hints?: ArchiveServerHints
): ResolvedEpisode[] {
  const preferCompactMobile = isMobileDevice();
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
    const candidateUrls = buildArchiveStreamUrls(videoId, file.name, hints);
    const baseScore = scoreArchiveMp4(file, preferCompactMobile);

    const existing = grouped.get(key) ?? {
      label: prettifyEpisodeLabel(file.name, file.title),
      variants: [],
    };

    // Add direct CDN node first, then mirror, then /download/ fallback with slight score step
    candidateUrls.forEach((url, idx) => {
      if (!existing.variants.some((v) => v.url === url)) {
        existing.variants.push({ url, score: baseScore - idx * 2 });
      }
    });

    if (file.title && file.title.trim().length > 1) {
      existing.label = file.title.trim();
    }
    grouped.set(key, existing);
  }

  return Array.from(grouped.entries())
    .map(([key, entry]) => {
      entry.variants.sort((a, b) => b.score - a.score);
      // Cap at 5 best ordered fallback URLs per episode
      return {
        key,
        label: entry.label,
        streams: entry.variants
          .slice(0, 5)
          .map((v) => ({ url: v.url, type: 'video/mp4' })),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'nl', { numeric: true }));
}

function orderStreamsForBrowser(
  streams: MediaStreamOption[]
): MediaStreamOption[] {
  if (streams.length <= 1) return streams;
  const safari = isSafariEngine();
  if (!safari) return streams;

  // On Safari / iOS, prefer MP4 / HLS / QuickTime over WebM (older iOS Safari cannot decode VP9 WebM)
  const score = (s: MediaStreamOption) => {
    const t = s.type.toLowerCase();
    if (t.includes('mp4')) return 100;
    if (t.includes('mpegurl')) return 95;
    if (t.includes('quicktime')) return 85;
    if (t.includes('webm')) return 30;
    return 50;
  };
  return [...streams].sort((a, b) => score(b) - score(a));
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
  if (source.platform === 'vimeo') {
    try {
      const url = new URL(source.embedUrl);
      url.searchParams.set('autoplay', '1');
      url.searchParams.set('dnt', '1');
      url.searchParams.set('title', '0');
      url.searchParams.set('byline', '0');
      url.searchParams.set('portrait', '0');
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
  isLandscapeTheater,
  isMarathonMode,
  isFavorite,
  isInPlaylist,
  playlistPosition,
  catalogCount,
  onPlayStateChange,
  onSwitchSource,
  onSourceUnavailable,
  onToggleFavorite,
  onTogglePlaylist,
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
  const [isSlowBuffer, setIsSlowBuffer] = useState<boolean>(false);
  const [isStreamModalOpen, setIsStreamModalOpen] = useState<boolean>(false);
  const [isRemoteCasting, setIsRemoteCasting] = useState<boolean>(false);
  const [remoteAvailable, setRemoteAvailable] = useState<boolean>(false);
  const [streamFeedback, setStreamFeedback] = useState<string | null>(null);
  const [copiedStream, setCopiedStream] = useState<boolean>(false);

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
      setIsSlowBuffer(false);
      return;
    }

    let cancelled = false;
    const currentCartoonId = cartoon.id;
    const currentSource = activeSource;

    setNeedsTapToPlay(false);
    setIsBuffering(false);
    setIsSlowBuffer(false);

    // 1. SuperCartoons & Wikimedia Commons: direct HTML5 MP4/media streams
    if (
      currentSource.platform === 'supercartoons' ||
      currentSource.platform === 'wikimedia'
    ) {
      const streams = orderStreamsForBrowser(currentSource.mediaStreams ?? []);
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

    // 1b. Vimeo: verified embeddable player.vimeo.com iframe
    if (currentSource.platform === 'vimeo') {
      setPlayback({
        status: 'fallback_embed',
        episodes: [],
        activeEpisodeIndex: 0,
        activeVariantIndex: 0,
      });
      return;
    }

    // 2. PeerTube: check both data.files AND data.streamingPlaylists[].files (+ native HLS on Safari)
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

      fetch(apiUrl, { signal: AbortSignal.timeout(6000) })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (cancelled) return;
          type PeerTubeFile = {
            fileUrl?: string;
            resolution?: { id?: number };
          };
          type PeerTubePlaylist = {
            playlistUrl?: string;
            files?: PeerTubeFile[];
          };

          const topFiles: PeerTubeFile[] = Array.isArray(data?.files)
            ? data.files
            : [];
          const playlists: PeerTubePlaylist[] = Array.isArray(
            data?.streamingPlaylists
          )
            ? data.streamingPlaylists
            : [];
          const playlistFiles: PeerTubeFile[] = playlists.flatMap((pl) =>
            Array.isArray(pl.files) ? pl.files : []
          );

          const preferCompact = isMobileDevice();
          const allMp4s = [...topFiles, ...playlistFiles]
            .filter(
              (f) =>
                typeof f.fileUrl === 'string' &&
                f.fileUrl.startsWith('https://') &&
                /\.mp4(\?|$)/i.test(f.fileUrl)
            )
            .sort((a, b) => {
              const score = (res = 0) => {
                if (preferCompact) {
                  if (res >= 360 && res <= 480) return 105;
                  if (res > 480 && res <= 720) return 90;
                  if (res > 0 && res < 360) return 75;
                  return 45;
                }
                if (res >= 480 && res <= 720) return 100;
                if (res > 720 && res <= 1080) return 85;
                if (res >= 360) return 70;
                return 40;
              };
              return score(b.resolution?.id) - score(a.resolution?.id);
            });

          const streams: MediaStreamOption[] = [];
          const seenUrls = new Set<string>();
          for (const f of allMp4s) {
            if (f.fileUrl && !seenUrls.has(f.fileUrl)) {
              seenUrls.add(f.fileUrl);
              streams.push({ url: f.fileUrl, type: 'video/mp4' });
            }
          }

          // Safari / iOS natively plays HLS playlists when MP4 progressive download is unavailable
          if (isSafariEngine()) {
            for (const pl of playlists) {
              if (
                typeof pl.playlistUrl === 'string' &&
                pl.playlistUrl.startsWith('https://') &&
                !seenUrls.has(pl.playlistUrl)
              ) {
                seenUrls.add(pl.playlistUrl);
                streams.push({
                  url: pl.playlistUrl,
                  type: 'application/vnd.apple.mpegurl',
                });
              }
            }
          }

          if (streams.length > 0) {
            setPlayback({
              status: 'ready',
              episodes: [
                {
                  key: currentSource.videoId,
                  label: cartoon.title,
                  streams: streams.slice(0, 4),
                },
              ],
              activeEpisodeIndex: 0,
              activeVariantIndex: 0,
            });
          } else {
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

    // 3. Internet Archive: resolve direct CDN MP4 stream(s) from public metadata API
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
        const serverHints: ArchiveServerHints = {
          d1: typeof meta.d1 === 'string' ? meta.d1 : typeof meta.server === 'string' ? meta.server : undefined,
          d2: typeof meta.d2 === 'string' ? meta.d2 : undefined,
          dir: typeof meta.dir === 'string' ? meta.dir : undefined,
        };
        const episodes = extractArchiveEpisodes(
          currentSource.videoId,
          files,
          serverHints
        );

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

  const activeSingleStream =
    activeEpisode
      ? activeEpisode.streams[playback.activeVariantIndex] ?? null
      : null;

  const activePlaybackKey = activeSingleStream?.url ?? '';
  const isIOS = isIOSDevice();

  // Advance to the next stream variant (or open iframe fallback) when a stream errors or stalls
  const advanceToFallbackStream = () => {
    setIsBuffering(false);
    setIsSlowBuffer(false);
    if (!activeEpisode || !activeSource || !cartoon) return;

    if (playback.activeVariantIndex + 1 < activeEpisode.streams.length) {
      setPlayback((prev) => ({
        ...prev,
        activeVariantIndex: prev.activeVariantIndex + 1,
      }));
      return;
    }

    if (
      activeSource.platform === 'wikimedia' ||
      activeSource.platform === 'supercartoons'
    ) {
      sourceUnavailableRef.current(cartoon.id, activeSource);
      return;
    }

    setPlayback((prev) => ({
      ...prev,
      status: 'fallback_embed',
    }));
  };

  const advanceToFallbackRef = useRef(advanceToFallbackStream);
  advanceToFallbackRef.current = advanceToFallbackStream;

  // On iOS Safari, unmuted autoplay after an async metadata fetch hangs indefinitely in buffering state.
  // Show a crisp direct tap-to-play button immediately on iOS so videoEl.play() runs inside a real user tap.
  // On desktop / Android, attempt autoplay and fall back to tap-to-play quickly if blocked.
  useEffect(() => {
    if (!activePlaybackKey) return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    setIsSlowBuffer(false);

    if (isIOS) {
      setNeedsTapToPlay(true);
      setIsBuffering(false);
      return;
    }

    setNeedsTapToPlay(false);
    setIsBuffering(true);

    let cancelled = false;
    const autoplayGuard = window.setTimeout(() => {
      if (cancelled) return;
      if (videoEl.paused && videoEl.readyState < 2) {
        setNeedsTapToPlay(true);
        setIsBuffering(false);
      }
    }, 3500);

    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise
        .then(() => {
          if (cancelled) return;
          window.clearTimeout(autoplayGuard);
          setNeedsTapToPlay(false);
        })
        .catch(() => {
          if (cancelled) return;
          window.clearTimeout(autoplayGuard);
          setNeedsTapToPlay(true);
          setIsBuffering(false);
        });
    }

    return () => {
      cancelled = true;
      window.clearTimeout(autoplayGuard);
    };
  }, [activePlaybackKey, isIOS]);

  // Stall / slow-server watchdog: never let a stream spin endlessly without delivering a frame
  useEffect(() => {
    if (!isBuffering || needsTapToPlay || playback.status !== 'ready') {
      setIsSlowBuffer(false);
      return;
    }

    const slowTimer = window.setTimeout(() => {
      setIsSlowBuffer(true);
    }, 4000);

    const stallTimer = window.setTimeout(() => {
      const videoEl = videoRef.current;
      if (!videoEl) return;
      // If still no playable video frame after 10 seconds of active loading, switch variant / fallback
      if (videoEl.readyState < 2 && videoEl.currentTime === 0) {
        advanceToFallbackRef.current();
      }
    }, 10000);

    return () => {
      window.clearTimeout(slowTimer);
      window.clearTimeout(stallTimer);
    };
  }, [isBuffering, needsTapToPlay, playback.status, activePlaybackKey]);

  const handleManualVideoPlay = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    setNeedsTapToPlay(false);
    setIsBuffering(true);
    setIsSlowBuffer(false);

    if (videoEl.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
      videoEl.load();
    }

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
  };

  const handleNativeVideoError = () => {
    advanceToFallbackStream();
  };

  // Track AirPlay / Remote Playback availability and live casting connection state
  useEffect(() => {
    const videoEl = videoRef.current as CastableVideoElement | null;
    if (!videoEl || !activePlaybackKey) {
      setIsRemoteCasting(false);
      setRemoteAvailable(false);
      return;
    }

    let watchId: number | undefined;
    const remote = videoEl.remote;

    const handleConnect = () => setIsRemoteCasting(true);
    const handleDisconnect = () => setIsRemoteCasting(false);
    const handleAirPlayChange = () => {
      setIsRemoteCasting(Boolean(videoEl.webkitCurrentPlaybackTargetIsWireless));
    };

    if (remote) {
      setIsRemoteCasting(remote.state === 'connected');
      remote.addEventListener?.('connect', handleConnect);
      remote.addEventListener?.('disconnect', handleDisconnect);
      if (typeof remote.watchAvailability === 'function') {
        remote
          .watchAvailability((available) => {
            setRemoteAvailable(available);
          })
          .then((id) => {
            watchId = id;
          })
          .catch(() => {
            // Some browsers disable background availability polling but still allow remote.prompt()
            setRemoteAvailable(true);
          });
      }
    }

    videoEl.addEventListener(
      'webkitcurrentplaybacktargetiswirelesschanged',
      handleAirPlayChange
    );

    return () => {
      if (remote) {
        remote.removeEventListener?.('connect', handleConnect);
        remote.removeEventListener?.('disconnect', handleDisconnect);
        if (watchId !== undefined && typeof remote.cancelWatchAvailability === 'function') {
          remote.cancelWatchAvailability(watchId).catch(() => {});
        }
      }
      videoEl.removeEventListener(
        'webkitcurrentplaybacktargetiswirelesschanged',
        handleAirPlayChange
      );
    };
  }, [activePlaybackKey]);

  // Close stream sheet when cartoon changes or stops
  useEffect(() => {
    setIsStreamModalOpen(false);
    setStreamFeedback(null);
    setCopiedStream(false);
  }, [cartoon?.id]);

  const directStreamUrl =
    activeSingleStream?.url ||
    (activeSource ? getFallbackEmbedUrl(activeSource) : '');

  const castableVideo = videoRef.current as CastableVideoElement | null;
  const supportsAirPlay = Boolean(
    playback.status === 'ready' &&
      castableVideo &&
      typeof castableVideo.webkitShowPlaybackTargetPicker === 'function'
  );
  const supportsRemotePlayback = Boolean(
    playback.status === 'ready' &&
      castableVideo &&
      castableVideo.remote &&
      typeof castableVideo.remote.prompt === 'function'
  );
  const supportsPiP = Boolean(
    playback.status === 'ready' &&
      castableVideo &&
      ((typeof document !== 'undefined' &&
        document.pictureInPictureEnabled &&
        typeof castableVideo.requestPictureInPicture === 'function') ||
        (typeof castableVideo.webkitSupportsPresentationMode === 'function' &&
          castableVideo.webkitSupportsPresentationMode('picture-in-picture')))
  );
  const supportsWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleTriggerAirPlay = () => {
    const videoEl = videoRef.current as CastableVideoElement | null;
    if (!videoEl?.webkitShowPlaybackTargetPicker) return;
    setStreamFeedback(null);
    try {
      videoEl.webkitShowPlaybackTargetPicker();
    } catch {
      setStreamFeedback(
        'AirPlay-kiezer kon niet worden geopend. Controleer of je op hetzelfde wifi-netwerk zit als je Apple TV of AirPlay-tv.'
      );
    }
  };

  const handleTriggerRemoteCast = async () => {
    const videoEl = videoRef.current as CastableVideoElement | null;
    if (!videoEl?.remote?.prompt) return;
    setStreamFeedback(null);
    try {
      await videoEl.remote.prompt();
      setIsStreamModalOpen(false);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError') {
        return; // User cancelled picker
      }
      setStreamFeedback(
        'Geen Chromecast of draadloze tv op dit wifi-netwerk gevonden. Zorg dat je apparaat op hetzelfde netwerk zit, of kopieer de directe stream-link voor VLC / Smart TV.'
      );
    }
  };

  const handleTogglePiP = async () => {
    const videoEl = videoRef.current as CastableVideoElement | null;
    if (!videoEl) return;
    setStreamFeedback(null);
    try {
      if (
        typeof videoEl.webkitSupportsPresentationMode === 'function' &&
        videoEl.webkitSupportsPresentationMode('picture-in-picture') &&
        typeof videoEl.webkitSetPresentationMode === 'function'
      ) {
        const nextMode =
          videoEl.webkitPresentationMode === 'picture-in-picture'
            ? 'inline'
            : 'picture-in-picture';
        videoEl.webkitSetPresentationMode(nextMode);
        setIsStreamModalOpen(false);
        return;
      }

      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (typeof videoEl.requestPictureInPicture === 'function') {
        await videoEl.requestPictureInPicture();
      }
      setIsStreamModalOpen(false);
    } catch {
      setStreamFeedback(
        'Beeld-in-beeld kon niet worden gestart. Start eerst de video en probeer opnieuw.'
      );
    }
  };

  const handleCopyStreamUrl = async () => {
    if (!directStreamUrl) return;
    try {
      await navigator.clipboard.writeText(directStreamUrl);
      setCopiedStream(true);
      setStreamFeedback(
        'Stream-link gekopieerd! Plak deze in VLC, Infuse, Kodi of de browser van je Smart TV.'
      );
      window.setTimeout(() => setCopiedStream(false), 2500);
    } catch {
      setStreamFeedback(
        'Kopiëren mislukte. Selecteer en kopieer de stream-link hieronder handmatig.'
      );
    }
  };

  const handleShareStream = async () => {
    if (!directStreamUrl || !cartoon || !navigator.share) return;
    try {
      await navigator.share({
        title: cartoon.title,
        text: `Bekijk ${cartoon.title} op Het Klassieke Cartoon Theater`,
        url: directStreamUrl,
      });
    } catch {
      // User dismissed share sheet
    }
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

    if (playback.status === 'ready' && activeEpisode && activeSingleStream) {
      return (
        <div className="relative w-full h-full bg-black">
          <video
            ref={videoRef}
            key={activePlaybackKey}
            src={activeSingleStream.url}
            poster={cartoon.thumbnailUrl || undefined}
            controls
            playsInline
            autoPlay={!isIOS}
            preload={isIOS ? 'metadata' : 'auto'}
            disableRemotePlayback={false}
            {...{ 'x-webkit-airplay': 'allow' }}
            onLoadedMetadata={() => {
              if (!isIOS) setIsBuffering(false);
            }}
            onLoadedData={() => {
              setIsBuffering(false);
              setIsSlowBuffer(false);
            }}
            onCanPlay={() => {
              setIsBuffering(false);
              setIsSlowBuffer(false);
            }}
            onCanPlayThrough={() => {
              setIsBuffering(false);
              setIsSlowBuffer(false);
            }}
            onTimeUpdate={(e) => {
              if (e.currentTarget.currentTime > 0) {
                setIsBuffering(false);
                setIsSlowBuffer(false);
              }
            }}
            onWaiting={() => {
              const videoEl = videoRef.current;
              if (videoEl && !videoEl.paused) {
                setIsBuffering(true);
              }
            }}
            onPlaying={() => {
              setIsBuffering(false);
              setIsSlowBuffer(false);
              setNeedsTapToPlay(false);
              onPlayStateChange(true);
            }}
            onPlay={() => {
              setNeedsTapToPlay(false);
              onPlayStateChange(true);
            }}
            onPause={() => {
              setIsBuffering(false);
              setIsSlowBuffer(false);
              onPlayStateChange(false);
            }}
            onEnded={handleNativeVideoEnded}
            onError={handleNativeVideoError}
            className="w-full h-full bg-black object-contain"
            aria-label={cartoon.title}
          />

          {isBuffering && !needsTapToPlay && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/35 pointer-events-none">
              <Loader2 className="h-9 w-9 text-[#E0B44C] animate-spin drop-shadow" />
              {isSlowBuffer && (
                <button
                  type="button"
                  onClick={advanceToFallbackStream}
                  className="pointer-events-auto px-3.5 py-1.5 rounded-md bg-black/80 border border-[#E0B44C]/40 text-xs font-medium text-[#F5EFE6] hover:bg-[#1D1619] transition-colors cursor-pointer"
                >
                  Andere stream / speler proberen
                </button>
              )}
            </div>
          )}

          {needsTapToPlay && (
            <button
              type="button"
              onClick={handleManualVideoPlay}
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/45 hover:bg-black/35 transition-colors cursor-pointer"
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
  const showProsceniumChrome = !isTheaterFullscreen;

  return (
    <div
      className={
        isTheaterFullscreen
          ? 'fixed inset-0 z-50 w-screen h-[100dvh] bg-black overflow-hidden'
          : isLandscapeTheater
          ? 'fixed inset-0 z-30 w-screen h-[100dvh] bg-[#0B090A] flex flex-col overflow-hidden'
          : 'relative w-full flex flex-col'
      }
    >
      {/* Velvet Proscenium Box framing ONLY the Silver Screen (expands edge-to-edge with slim velvet curtains in mobile landscape) */}
      <div
        className={
          isTheaterFullscreen
            ? 'w-full h-full'
            : isLandscapeTheater
            ? 'relative flex-1 min-h-0 w-full h-full flex flex-col overflow-hidden bg-[#0E0A0B]'
            : 'relative rounded-lg overflow-hidden bg-[#0E0A0B] border border-[#E0B44C]/18 shadow-[0_24px_80px_rgba(0,0,0,0.85)]'
        }
      >
        {/* Top Velvet Valance */}
        {showProsceniumChrome && (
          <div
            aria-hidden="true"
            className={`relative z-30 w-full shrink-0 velvet-valance border-b border-[#E0B44C]/25 ${
              isLandscapeTheater ? 'h-2.5' : 'h-4 sm:h-5'
            }`}
          />
        )}

        {/* Screen Stage with Side Velvet Curtains */}
        <div
          className={
            isTheaterFullscreen
              ? 'w-full h-full'
              : isLandscapeTheater
              ? 'relative flex-1 min-h-0 w-full px-7 py-2 flex items-center justify-center'
              : 'relative px-4 sm:px-10 md:px-14 lg:px-20 py-2.5 sm:py-4'
          }
        >
          {/* Left Velvet Curtain (slim decorative frame in landscape, dramatic curtains in normal hall) */}
          {showProsceniumChrome && (
            <div
              aria-hidden="true"
              className={
                isLandscapeTheater
                  ? 'pointer-events-none absolute top-0 bottom-0 left-0 w-7 z-20 velvet-curtain-left'
                  : `pointer-events-none absolute top-0 bottom-0 left-0 w-4 sm:w-14 md:w-20 lg:w-28 z-20 velvet-curtain-left curtain-transition transition-transform duration-700 ease-out ${
                      curtainsOpen ? '-translate-x-[75%]' : 'translate-x-0'
                    }`
              }
            />
          )}

          {/* Right Velvet Curtain */}
          {showProsceniumChrome && (
            <div
              aria-hidden="true"
              className={
                isLandscapeTheater
                  ? 'pointer-events-none absolute top-0 bottom-0 right-0 w-7 z-20 velvet-curtain-right'
                  : `pointer-events-none absolute top-0 bottom-0 right-0 w-4 sm:w-14 md:w-20 lg:w-28 z-20 velvet-curtain-right curtain-transition transition-transform duration-700 ease-out ${
                      curtainsOpen ? 'translate-x-[75%]' : 'translate-x-0'
                    }`
              }
            />
          )}

          {/* Silver Screen Frame (single persistent mount across normal, landscape & fullscreen) */}
          <div
            className={
              isTheaterFullscreen
                ? 'relative z-10 w-full h-full bg-black overflow-hidden'
                : isLandscapeTheater
                ? 'relative z-10 w-full h-full bg-[#070607] rounded-md overflow-hidden border border-[#E0B44C]/35 shadow-[0_0_50px_rgba(245,239,230,0.08)]'
                : `relative z-10 w-full ${
                    hasActiveMedia
                      ? 'aspect-video'
                      : 'min-h-[280px] sm:min-h-0 sm:aspect-video'
                  } bg-[#070607] rounded-md overflow-hidden border border-[#E0B44C]/30 shadow-[0_0_70px_rgba(245,239,230,0.08)]`
            }
          >
            {renderActiveMedia()}
          </div>

          {/* Discreet Floating Quick Actions in Mobile Landscape (add to playlist / favorite / next / program) */}
          {isLandscapeTheater && cartoon && (
            <div className="absolute top-3.5 right-9 z-40 flex items-center gap-1.5">
              <button
                type="button"
                onClick={onTogglePlaylist}
                aria-label={
                  isInPlaylist
                    ? 'Verwijder uit afspeellijst'
                    : 'Voeg toe aan afspeellijst'
                }
                title={
                  isInPlaylist
                    ? 'In afspeellijst — tik om te verwijderen'
                    : 'Toevoegen aan afspeellijst'
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold backdrop-blur-sm transition-colors cursor-pointer ${
                  isInPlaylist
                    ? 'bg-[#E0B44C] border-[#E0B44C] text-[#120E10]'
                    : 'bg-black/65 border-[#E0B44C]/35 text-[#F5EFE6] hover:bg-black/80'
                }`}
              >
                {isInPlaylist ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ListPlus className="h-3.5 w-3.5 text-[#E0B44C] shrink-0" />
                )}
                <span>{isInPlaylist ? 'In lijst' : '+ Lijst'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label={
                  isFavorite
                    ? 'Verwijder uit favorieten'
                    : 'Voeg toe aan favorieten'
                }
                className={`inline-flex items-center justify-center p-1.5 rounded-md border backdrop-blur-sm transition-colors cursor-pointer ${
                  isFavorite
                    ? 'bg-[#6B0F1A]/90 border-[#C93B4B] text-[#F5EFE6]'
                    : 'bg-black/65 border-white/20 text-[#D6C9BC] hover:text-[#F5EFE6]'
                }`}
              >
                <Heart
                  className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`}
                />
              </button>

              <button
                type="button"
                onClick={onNextCartoon}
                disabled={catalogCount === 0}
                aria-label="Volgende cartoon"
                title="Volgende cartoon"
                className="inline-flex items-center justify-center p-1.5 rounded-md bg-black/65 border border-white/20 text-[#F5EFE6] hover:bg-black/80 backdrop-blur-sm transition-colors cursor-pointer"
              >
                <SkipForward className="h-3.5 w-3.5 text-[#E0B44C]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setStreamFeedback(null);
                  setIsStreamModalOpen(true);
                }}
                aria-label="Streamen naar tv of scherm"
                title="Streamen naar tv, Chromecast of AirPlay"
                className={`inline-flex items-center justify-center p-1.5 rounded-md border backdrop-blur-sm transition-colors cursor-pointer ${
                  isRemoteCasting
                    ? 'bg-[#E0B44C] border-[#E0B44C] text-[#120E10]'
                    : 'bg-black/65 border-white/20 text-[#F5EFE6] hover:bg-black/80'
                }`}
              >
                <Cast className={`h-3.5 w-3.5 ${isRemoteCasting ? '' : 'text-[#E0B44C]'}`} />
              </button>

              <button
                type="button"
                onClick={onOpenCatalog}
                aria-label="Open programma"
                title="Programma & afspeellijst"
                className="inline-flex items-center justify-center p-1.5 rounded-md bg-black/65 border border-white/20 text-[#F5EFE6] hover:bg-black/80 backdrop-blur-sm transition-colors cursor-pointer"
              >
                <Tv className="h-3.5 w-3.5 text-[#E0B44C]" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Menu-free fullscreen corner actions: hidden until hover/focus on desktop, subtle corner tap on touch */}
      {isTheaterFullscreen && (
        <div className="group fixed top-0 right-0 z-50 p-3 flex items-center gap-2">
          {cartoon && (
            <>
              <button
                type="button"
                onClick={() => {
                  setStreamFeedback(null);
                  setIsStreamModalOpen(true);
                }}
                title="Streamen naar tv, Chromecast of AirPlay"
                aria-label="Streamen naar tv of scherm"
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-medium opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-65 transition-opacity duration-200 cursor-pointer backdrop-blur-sm ${
                  isRemoteCasting
                    ? 'bg-[#E0B44C] border-[#E0B44C] text-[#120E10]'
                    : 'bg-black/75 border-white/20 text-white/90'
                }`}
              >
                <Cast className={`h-3.5 w-3.5 ${isRemoteCasting ? '' : 'text-[#E0B44C]'}`} />
                <span className="hidden sm:inline">
                  {isRemoteCasting ? 'Wordt gestreamd' : 'Streamen'}
                </span>
              </button>
              <button
                type="button"
                onClick={onTogglePlaylist}
                title={
                  isInPlaylist
                    ? 'Verwijder uit afspeellijst'
                    : 'Toevoegen aan afspeellijst'
                }
                aria-label={
                  isInPlaylist
                    ? 'Verwijder uit afspeellijst'
                    : 'Toevoegen aan afspeellijst'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-medium opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-65 transition-opacity duration-200 cursor-pointer backdrop-blur-sm ${
                  isInPlaylist
                    ? 'bg-[#E0B44C] border-[#E0B44C] text-[#120E10]'
                    : 'bg-black/75 border-white/20 text-white/90'
                }`}
              >
                {isInPlaylist ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <ListPlus className="h-3.5 w-3.5 text-[#E0B44C]" />
                )}
                <span>{isInPlaylist ? 'In afspeellijst' : '+ Afspeellijst'}</span>
              </button>
            </>
          )}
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

      {/* Control Strip Directly Below Proscenium (always unobstructed in normal portrait & desktop view) */}
      {!isTheaterFullscreen && !isLandscapeTheater && (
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

            {/* Add / Remove Active Cartoon from Playlist right while watching */}
            {cartoon && (
              <button
                type="button"
                onClick={onTogglePlaylist}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isInPlaylist
                    ? 'bg-[#E0B44C]/18 border-[#E0B44C] text-[#E0B44C] hover:bg-[#E0B44C]/25'
                    : 'bg-[#221A1D] border-[#E0B44C]/25 text-[#F5EFE6] hover:bg-[#2E2327]'
                }`}
                title={
                  isInPlaylist
                    ? 'Verwijder huidige cartoon uit afspeellijst'
                    : 'Voeg huidige cartoon toe aan afspeellijst'
                }
              >
                {isInPlaylist ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <ListPlus className="h-3.5 w-3.5 text-[#E0B44C]" />
                )}
                <span>{isInPlaylist ? 'In afspeellijst' : '+ Afspeellijst'}</span>
              </button>
            )}

            {/* Favorite Toggle while watching */}
            {cartoon && (
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label={
                  isFavorite
                    ? 'Verwijder uit favorieten'
                    : 'Voeg toe aan favorieten'
                }
                title={
                  isFavorite
                    ? 'Verwijder uit favorieten'
                    : 'Voeg toe aan favorieten'
                }
                className={`inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-1.5 rounded-md border transition-colors shrink-0 cursor-pointer ${
                  isFavorite
                    ? 'bg-[#6B0F1A]/80 border-[#C93B4B] text-[#F5EFE6]'
                    : 'bg-[#221A1D] border-[#F5EFE6]/15 text-[#D6C9BC] hover:text-[#F5EFE6] hover:bg-[#2E2327]'
                }`}
              >
                <Heart
                  className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`}
                />
              </button>
            )}

            {/* Next Cartoon (playlist next or random next) */}
            {cartoon && (
              <button
                type="button"
                onClick={onNextCartoon}
                disabled={catalogCount === 0}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md bg-[#221A1D] border border-[#E0B44C]/25 text-xs font-medium text-[#F5EFE6] hover:bg-[#2E2327] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md bg-[#221A1D] border border-[#F5EFE6]/15 text-xs font-medium text-[#D6C9BC] hover:bg-[#2E2327] hover:text-[#F5EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Stop video en zet zaallicht weer aan"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
            )}

            {/* Stream / Cast to TV, AirPlay, Chromecast, PiP or External Player */}
            {cartoon && activeSource && (
              <button
                type="button"
                onClick={() => {
                  setStreamFeedback(null);
                  setIsStreamModalOpen(true);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isRemoteCasting
                    ? 'bg-[#E0B44C]/18 border-[#E0B44C] text-[#E0B44C] hover:bg-[#E0B44C]/25'
                    : 'bg-[#221A1D] border-[#E0B44C]/25 text-[#F5EFE6] hover:bg-[#2E2327]'
                }`}
                title="Stream naar tv, Chromecast, AirPlay of externe speler"
              >
                <Cast
                  className={`h-3.5 w-3.5 ${
                    isRemoteCasting ? 'text-[#E0B44C]' : 'text-[#E0B44C]'
                  }`}
                />
                <span>{isRemoteCasting ? 'Wordt gestreamd' : 'Streamen'}</span>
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

      {/* Stream / Cast Options Modal (AirPlay, Chromecast / Remote Playback, PiP, Direct Stream Link) */}
      {isStreamModalOpen && cartoon && activeSource && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Streamen naar tv of ander scherm"
          onClick={() => setIsStreamModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-lg bg-[#161113] border border-[#E0B44C]/30 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E0B44C]/18 bg-[#1B1417] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Cast className="h-4 w-4 text-[#E0B44C] shrink-0" />
                <h3 className="font-display text-base font-bold text-[#F5EFE6] truncate">
                  Streamen naar tv of scherm
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsStreamModalOpen(false)}
                aria-label="Sluit stream-opties"
                className="p-1.5 rounded-md text-[#B7A99C] hover:text-[#F5EFE6] hover:bg-white/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-xs text-[#C4B7AA] leading-relaxed">
                <span className="font-semibold text-[#F5EFE6]">{cartoon.title}</span>
                {activeEpisode && playback.episodes.length > 1
                  ? ` — ${activeEpisode.label}`
                  : ''}
              </p>

              <div className="space-y-2">
                {supportsAirPlay && (
                  <button
                    type="button"
                    onClick={handleTriggerAirPlay}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-[#E0B44C] text-[#120E10] text-sm font-semibold hover:bg-[#ebbf5e] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Cast className="h-4 w-4 shrink-0" />
                      Stream via AirPlay (Apple TV / Smart TV)
                    </span>
                  </button>
                )}

                {supportsRemotePlayback && (
                  <button
                    type="button"
                    onClick={handleTriggerRemoteCast}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
                      supportsAirPlay
                        ? 'bg-[#221A1D] border border-[#E0B44C]/30 text-[#F5EFE6] hover:bg-[#2E2327]'
                        : 'bg-[#E0B44C] text-[#120E10] hover:bg-[#ebbf5e]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Cast className="h-4 w-4 shrink-0" />
                      {isRemoteCasting
                        ? 'Verbonden met extern scherm (wijzig)'
                        : 'Casten naar tv / Chromecast'}
                    </span>
                    {remoteAvailable && !isRemoteCasting && (
                      <span className="text-[11px] font-medium opacity-80">
                        Beschikbaar
                      </span>
                    )}
                  </button>
                )}

                {supportsPiP && (
                  <button
                    type="button"
                    onClick={handleTogglePiP}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-[#221A1D] border border-[#E0B44C]/25 text-xs sm:text-sm font-medium text-[#F5EFE6] hover:bg-[#2E2327] transition-colors cursor-pointer"
                  >
                    <PictureInPicture2 className="h-4 w-4 text-[#E0B44C] shrink-0" />
                    Beeld-in-beeld (zwevend videoscherm)
                  </button>
                )}

                {directStreamUrl && (
                  <div className="pt-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyStreamUrl}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-md bg-[#221A1D] border border-[#E0B44C]/25 text-xs sm:text-sm font-medium text-[#F5EFE6] hover:bg-[#2E2327] transition-colors cursor-pointer"
                      >
                        {copiedStream ? (
                          <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Copy className="h-4 w-4 text-[#E0B44C] shrink-0" />
                        )}
                        {copiedStream ? 'Stream-link gekopieerd' : 'Kopieer directe stream-link'}
                      </button>

                      {supportsWebShare && (
                        <button
                          type="button"
                          onClick={handleShareStream}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-md bg-[#221A1D] border border-[#E0B44C]/25 text-xs sm:text-sm font-medium text-[#F5EFE6] hover:bg-[#2E2327] transition-colors cursor-pointer"
                          title="Deel stream naar andere app of apparaat"
                        >
                          <Share2 className="h-4 w-4 text-[#E0B44C]" />
                          Deel
                        </button>
                      )}
                    </div>

                    <a
                      href={directStreamUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-md bg-[#110D0F] border border-white/12 text-xs font-medium text-[#D6C9BC] hover:text-[#F5EFE6] hover:border-[#E0B44C]/40 transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#E0B44C]" />
                      Open directe videostream in extern venster / VLC
                    </a>
                  </div>
                )}
              </div>

              {!supportsAirPlay && !supportsRemotePlayback && (
                <p className="text-[11px] text-[#A89A8E] leading-relaxed">
                  Tip: Open deze site in Chrome (Android/desktop) voor direct casten naar Chromecast, of in Safari (iPhone/iPad/Mac) voor AirPlay — of plak de gekopieerde stream-link in VLC of je Smart TV.
                </p>
              )}

              {streamFeedback && (
                <div className="p-3 rounded-md bg-[#0E0B0C] border border-[#E0B44C]/25 text-xs text-[#E0B44C] leading-relaxed">
                  {streamFeedback}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
