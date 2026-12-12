import { RawCartoonEntry, StudioId } from '../types/cartoon';

interface YouTubeSearchItem {
  id?: {
    videoId?: string;
  };
  snippet?: {
    title?: string;
    description?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

interface YouTubeSearchResponse {
  items?: YouTubeSearchItem[];
  error?: {
    message?: string;
  };
}

const YOUTUBE_QUERIES: Array<{ studio: StudioId; query: string }> = [
  {
    studio: 'warner',
    query: 'Bugs Bunny Daffy Duck Porky Pig Tweety Sylvester Looney Tunes classic cartoon',
  },
  {
    studio: 'warner',
    query: 'Road Runner Wile E Coyote Animaniacs Pinky and the Brain classic cartoon',
  },
  {
    studio: 'fleischer',
    query: 'Betty Boop Popeye Superman Fleischer classic cartoon',
  },
  {
    studio: 'disney',
    query: 'Mickey Mouse Donald Duck Goofy Pluto Silly Symphonies Disney classic cartoon',
  },
];

export async function fetchYouTubeCartoons(apiKey: string): Promise<{
  items: RawCartoonEntry[];
  errors: string[];
  skipped: boolean;
}> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { items: [], errors: [], skipped: true };
  }

  const items: RawCartoonEntry[] = [];
  const errors: string[] = [];

  await Promise.all(
    YOUTUBE_QUERIES.map(async ({ studio, query }) => {
      try {
        const params = new URLSearchParams({
          part: 'snippet',
          type: 'video',
          videoEmbeddable: 'true',
          safeSearch: 'strict',
          maxResults: '25',
          q: query,
          key: trimmedKey,
        });

        const url = `https://www.googleapis.com/youtube/v3/search?${params.toString()}`;
        const response = await fetch(url, {
          signal: AbortSignal.timeout(12000),
        });

        const data = (await response.json()) as YouTubeSearchResponse;

        if (!response.ok || data.error) {
          throw new Error(data.error?.message || `HTTP ${response.status}`);
        }

        const results = data.items ?? [];
        for (const entry of results) {
          const videoId = entry.id?.videoId;
          const title = entry.snippet?.title;
          if (!videoId || !title) continue;

          const thumbnailUrl =
            entry.snippet?.thumbnails?.high?.url ||
            entry.snippet?.thumbnails?.medium?.url ||
            entry.snippet?.thumbnails?.default?.url ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

          const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(
            videoId
          )}?autoplay=1&enablejsapi=1`;

          items.push({
            title,
            description: (entry.snippet?.description || '').slice(0, 420),
            studio,
            thumbnailUrl,
            source: {
              platform: 'youtube',
              videoId,
              embedUrl,
              thumbnailUrl,
            },
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'YouTube API-fout';
        errors.push(`YouTube (${studio}): ${msg}`);
      }
    })
  );

  return { items, errors, skipped: false };
}
