import { RawCartoonEntry, StudioId } from '../types/cartoon';

interface ArchiveDoc {
  identifier?: string;
  title?: string | string[];
  description?: string | string[];
}

interface ArchiveResponse {
  response?: {
    docs?: ArchiveDoc[];
  };
}

const STUDIO_QUERIES: Array<{ studio: StudioId; query: string }> = [
  {
    studio: 'warner',
    query:
      '("Looney Tunes" OR "Bugs Bunny" OR "Daffy Duck" OR "Merrie Melodies" OR "Animaniacs" OR "Pinky and the Brain" OR "Batman The Animated Series") AND mediatype:movies',
  },
  {
    studio: 'fleischer',
    query:
      '("Betty Boop" OR "Popeye" OR "Fleischer" OR "Superman 1941") AND mediatype:movies',
  },
  {
    studio: 'disney',
    query:
      '("Mickey Mouse" OR "Donald Duck" OR "Silly Symphonies" OR "Goofy" OR "Walt Disney") AND mediatype:movies',
  },
];

function normalizeField(val: string | string[] | undefined): string {
  if (!val) return '';
  if (Array.isArray(val)) return val.join(' ');
  return val;
}

export async function fetchArchiveCartoons(): Promise<{
  items: RawCartoonEntry[];
  errors: string[];
}> {
  const items: RawCartoonEntry[] = [];
  const errors: string[] = [];

  await Promise.all(
    STUDIO_QUERIES.map(async ({ studio, query }) => {
      try {
        const params = new URLSearchParams({
          q: query,
          output: 'json',
          rows: '20',
          page: '1',
          'sort[]': 'downloads desc',
        });
        params.append('fl[]', 'identifier');
        params.append('fl[]', 'title');
        params.append('fl[]', 'description');

        const url = `https://archive.org/advancedsearch.php?${params.toString()}`;
        const response = await fetch(url, {
          signal: AbortSignal.timeout(12000),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = (await response.json()) as ArchiveResponse;
        const docs = data?.response?.docs ?? [];

        for (const doc of docs) {
          const identifier = doc.identifier?.trim();
          const title = normalizeField(doc.title).trim();
          const description = normalizeField(doc.description).trim();

          if (!identifier || !title) continue;
          // Skip non-video items or audio-only commentary if clearly labeled
          if (/\b(soundtrack only|audiobook|pdf)\b/i.test(title)) continue;

          const thumbnailUrl = `https://archive.org/services/img/${encodeURIComponent(identifier)}`;
          const embedUrl = `https://archive.org/embed/${encodeURIComponent(identifier)}?autoplay=1`;

          items.push({
            title,
            description: description.slice(0, 420),
            studio,
            thumbnailUrl,
            source: {
              platform: 'internet_archive',
              videoId: identifier,
              embedUrl,
              thumbnailUrl,
            },
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Netwerkfout';
        errors.push(`Internet Archive (${studio}): ${msg}`);
      }
    })
  );

  return { items, errors };
}
