import { RawCartoonEntry, StudioId } from '../types/cartoon';

interface DailymotionVideo {
  id: string;
  title: string;
  description?: string;
  thumbnail_240_url?: string;
  duration?: number;
  allow_embed?: boolean;
  status?: string;
  private?: boolean;
  password_protected?: boolean;
  geoblocking?: string[];
  embed_url?: string;
}

interface DailymotionResponse {
  list?: DailymotionVideo[];
}

const DAILYMOTION_QUERIES: Array<{ studio: StudioId; term: string }> = [
  { studio: 'warner', term: 'Bugs Bunny classic cartoon' },
  { studio: 'warner', term: 'Daffy Duck Porky Pig Looney Tunes' },
  { studio: 'warner', term: 'Tweety Sylvester cartoon' },
  { studio: 'warner', term: 'Road Runner Wile E Coyote cartoon' },
  { studio: 'warner', term: 'Foghorn Leghorn Yosemite Sam Elmer Fudd' },
  { studio: 'warner', term: 'Animaniacs Pinky and the Brain' },
  { studio: 'warner', term: 'Batman The Animated Series' },
  { studio: 'fleischer', term: 'Betty Boop classic cartoon' },
  { studio: 'fleischer', term: 'Popeye Olive Oyl Bluto classic cartoon' },
  { studio: 'fleischer', term: 'Superman Fleischer 1941 cartoon' },
  { studio: 'fleischer', term: 'Fleischer Color Classics Koko the Clown' },
  { studio: 'disney', term: 'Mickey Mouse Minnie Mouse classic cartoon' },
  { studio: 'disney', term: 'Donald Duck Scrooge McDuck classic cartoon' },
  { studio: 'disney', term: 'Goofy Pluto Chip Dale Silly Symphonies' },
];

function isGeoblocked(geoblocking?: string[]): boolean {
  if (!Array.isArray(geoblocking) || geoblocking.length === 0) return false;
  // ['allow'] means worldwide allowed. Any 'deny' rule or country-restricted allowlist risks 403.
  if (geoblocking[0] === 'deny') return true;
  if (geoblocking[0] === 'allow' && geoblocking.length > 1) return true;
  return false;
}

export async function fetchDailymotionCartoons(playerId?: string): Promise<{
  items: RawCartoonEntry[];
  errors: string[];
  skipped: boolean;
}> {
  const cleanPlayerId = (playerId || '').trim();
  // Dailymotion blocks all anonymous geo.dailymotion.com/player.html embeds with HTTP 403 Forbidden.
  // Only index Dailymotion when a valid Dailymotion Studio Player ID is configured.
  if (!cleanPlayerId) {
    return { items: [], errors: [], skipped: true };
  }

  const items: RawCartoonEntry[] = [];
  const errors: string[] = [];

  await Promise.all(
    DAILYMOTION_QUERIES.map(async ({ studio, term }) => {
      try {
        const url = `https://api.dailymotion.com/videos?search=${encodeURIComponent(
          term
        )}&fields=id,title,description,thumbnail_240_url,duration,allow_embed,status,private,password_protected,geoblocking&flags=no_live&limit=30`;

        const response = await fetch(url, {
          signal: AbortSignal.timeout(15000),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = (await response.json()) as DailymotionResponse;
        const list = data?.list ?? [];

        for (const video of list) {
          if (!video.id || !video.title) continue;
          // Exclude videos that cannot be embedded publicly without 403 Forbidden
          if (video.allow_embed === false) continue;
          if (video.private === true || video.password_protected === true) continue;
          if (video.status && video.status !== 'published') continue;
          if (isGeoblocked(video.geoblocking)) continue;

          // Filter out ultra-short clips or multi-hour streams
          if (
            typeof video.duration === 'number' &&
            (video.duration < 25 || video.duration > 3600)
          ) {
            continue;
          }

          const thumbnailUrl = video.thumbnail_240_url || '';
          const embedUrl = `https://geo.dailymotion.com/player/${encodeURIComponent(
            cleanPlayerId
          )}.html?video=${encodeURIComponent(video.id)}`;

          items.push({
            title: video.title,
            description: (video.description || '').slice(0, 240),
            studio,
            thumbnailUrl,
            source: {
              platform: 'dailymotion',
              videoId: video.id,
              embedUrl,
              thumbnailUrl,
              durationSeconds: video.duration,
            },
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Netwerkfout';
        errors.push(`Dailymotion (${studio}): ${msg}`);
      }
    })
  );

  return { items, errors, skipped: false };
}
