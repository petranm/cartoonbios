import { MediaStreamOption, RawCartoonEntry, StudioId } from '../types/cartoon';

interface WikimediaDerivative {
  src?: string;
  type?: string;
  transcodekey?: string;
  width?: number;
}

interface WikimediaVideoInfo {
  url?: string;
  mime?: string;
  thumburl?: string;
  duration?: number;
  derivatives?: WikimediaDerivative[];
  extmetadata?: {
    ImageDescription?: { value?: string };
  };
}

interface WikimediaPage {
  pageid?: number;
  title?: string;
  videoinfo?: WikimediaVideoInfo[];
}

interface WikimediaResponse {
  query?: {
    pages?: Record<string, WikimediaPage>;
  };
}

const WIKIMEDIA_QUERIES: Array<{ studio: StudioId; query: string }> = [
  { studio: 'warner', query: '"Looney Tunes" OR "Merrie Melodies" filetype:video' },
  { studio: 'warner', query: '"Bugs Bunny" OR "Daffy Duck" OR "Porky Pig" OR "Private Snafu" filetype:video' },
  { studio: 'warner', query: '"Road Runner" OR "Wile E. Coyote" filetype:video' },
  { studio: 'fleischer', query: '"Betty Boop" OR "Koko the Clown" filetype:video' },
  { studio: 'fleischer', query: '"Popeye" OR "Popeye the Sailor" OR "Fleischer" filetype:video' },
  { studio: 'fleischer', query: '"Superman" ("1941" OR "1942" OR "Mechanical Monsters" OR "Mad Scientist" OR "Volcano") filetype:video' },
  { studio: 'disney', query: '"Steamboat Willie" OR "Mickey Mouse" OR "Oswald the Lucky Rabbit" filetype:video' },
  { studio: 'disney', query: '"Silly Symphonies" OR "Silly Symphony" OR "Donald Duck" OR "Goofy" OR "Walt Disney" cartoon filetype:video' },
  { studio: 'disney', query: '"Dagobert Duck" OR "Scrooge McDuck" OR "DuckTales" filetype:video' },
  { studio: 'peanuts', query: '"Snoopy" OR "Charlie Brown" OR "Peanuts" cartoon filetype:video' },
  { studio: 'pink_panther', query: '"Pink Panther" OR "Pink Panter" OR "Roze Panter" OR "DePatie-Freleng" cartoon filetype:video' },
  { studio: 'tom_jerry', query: '"Tom and Jerry" OR "Tom & Jerry" filetype:video' },
  { studio: 'flintstones', query: '"Flintstones" OR "Flinstones" OR "Fred Flintstone" OR "Barney Rubble" filetype:video' },
  { studio: 'klassiek', query: '"Felix the Cat" OR "Gertie the Dinosaur" OR "Woody Woodpecker" OR "Mighty Mouse" OR "The Dover Boys" filetype:video' },
];

const JUNK_PATTERN =
  /\b(multiversus|trailer|gameplay|walkthrough|interview|speech|parade|cosplay|disneyland|disney world|theme park|roller ?coaster|fireworks|toy|unboxing|news|documentary|apollo|lunar module|speedmaster|saxophone|piano cover|theme song|concert|winston|cigarette|tobacco|commercial)\b/i;

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanFileTitle(rawTitle: string): string {
  return rawTitle
    .replace(/^File:/i, '')
    .replace(/\.(webm|ogv|ogg|mp4|mov)$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractStreams(vi: WikimediaVideoInfo): MediaStreamOption[] {
  const streams: MediaStreamOption[] = [];
  const derivatives = Array.isArray(vi.derivatives) ? vi.derivatives : [];

  // Pick a crisp, fast-loading WebM VP9 derivative (480p -> 720p -> 360p -> 1080p -> 240p)
  const webmCandidates = derivatives
    .filter(
      (d) =>
        typeof d.src === 'string' &&
        d.src.startsWith('https://') &&
        /\.webm$/i.test(d.src)
    )
    .sort((a, b) => {
      const score = (w = 0) => {
        if (w >= 480 && w <= 720) return 100;
        if (w > 720 && w <= 1080) return 85;
        if (w >= 360) return 75;
        return 50;
      };
      return score(b.width) - score(a.width);
    });

  for (const w of webmCandidates.slice(0, 2)) {
    if (w.src) {
      streams.push({ url: w.src, type: 'video/webm' });
    }
  }

  // Include Wikimedia's QuickTime MPEG-4 derivative for broad Safari / iOS playback
  const movCandidate = derivatives.find(
    (d) =>
      typeof d.src === 'string' &&
      d.src.startsWith('https://') &&
      /\.mov$/i.test(d.src)
  );
  if (movCandidate?.src) {
    streams.push({ url: movCandidate.src, type: 'video/quicktime' });
  }

  // Fallback to original file if it's MP4 or WebM
  if (
    vi.url &&
    vi.url.startsWith('https://') &&
    /\.(mp4|webm)$/i.test(vi.url) &&
    !streams.some((s) => s.url === vi.url)
  ) {
    streams.push({
      url: vi.url,
      type: vi.url.toLowerCase().endsWith('.mp4') ? 'video/mp4' : 'video/webm',
    });
  }

  return streams;
}

export async function fetchWikimediaCartoons(): Promise<{
  items: RawCartoonEntry[];
  errors: string[];
}> {
  const items: RawCartoonEntry[] = [];
  const errors: string[] = [];
  const seenTitles = new Set<string>();

  const BATCH_SIZE = 3;
  for (let i = 0; i < WIKIMEDIA_QUERIES.length; i += BATCH_SIZE) {
    const batch = WIKIMEDIA_QUERIES.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async ({ studio, query }) => {
      try {
        const params = new URLSearchParams({
          action: 'query',
          generator: 'search',
          gsrnamespace: '6',
          gsrsearch: query,
          gsrlimit: '25',
          prop: 'videoinfo',
          viprop: 'url|mime|derivatives|thumburl|duration|extmetadata',
          viurlwidth: '480',
          format: 'json',
          origin: '*',
        });

        const url = `https://commons.wikimedia.org/w/api.php?${params.toString()}`;
        const response = await fetch(url, {
          signal: AbortSignal.timeout(15000),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = (await response.json()) as WikimediaResponse;
        const pages = Object.values(data.query?.pages ?? {});

        for (const page of pages) {
          const rawTitle = page.title?.trim();
          const vi = page.videoinfo?.[0];
          if (!rawTitle || !vi) continue;
          if (seenTitles.has(rawTitle)) continue;

          const title = cleanFileTitle(rawTitle);
          if (!title || JUNK_PATTERN.test(title)) continue;

          if (
            typeof vi.duration === 'number' &&
            (vi.duration < 25 || vi.duration > 4800)
          ) {
            continue;
          }

          const streams = extractStreams(vi);
          if (streams.length === 0) continue;

          seenTitles.add(rawTitle);

          const rawDesc = vi.extmetadata?.ImageDescription?.value ?? '';
          const description = stripHtmlTags(rawDesc).slice(0, 240);
          const thumbnailUrl = vi.thumburl || '';
          const pageUrl = `https://commons.wikimedia.org/wiki/${encodeURIComponent(
            rawTitle.replace(/\s+/g, '_')
          )}`;

          items.push({
            title,
            description,
            studio,
            thumbnailUrl,
            source: {
              platform: 'wikimedia',
              videoId: rawTitle,
              embedUrl: pageUrl,
              thumbnailUrl,
              durationSeconds:
                typeof vi.duration === 'number' ? Math.round(vi.duration) : undefined,
              mediaStreams: streams,
            },
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Netwerkfout';
        errors.push(`Wikimedia (${studio}): ${msg}`);
      }
      })
    );
    if (i + BATCH_SIZE < WIKIMEDIA_QUERIES.length) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  return { items, errors };
}
