import { RawCartoonEntry, StudioId } from '../types/cartoon';

interface PeerTubeSearchVideo {
  uuid?: string;
  name?: string;
  description?: string | null;
  duration?: number;
  embedUrl?: string;
  url?: string;
  thumbnailUrl?: string;
  previewUrl?: string;
  nsfw?: boolean;
  isLive?: boolean;
}

interface PeerTubeSearchResponse {
  total?: number;
  data?: PeerTubeSearchVideo[];
}

const PEERTUBE_QUERIES: Array<{
  studio: StudioId;
  term: string;
  titleMatch?: RegExp;
}> = [
  { studio: 'warner', term: 'Looney Tunes classic cartoon' },
  { studio: 'warner', term: 'Bugs Bunny cartoon' },
  { studio: 'warner', term: 'Daffy Duck Porky Pig cartoon' },
  { studio: 'warner', term: 'Merrie Melodies cartoon' },
  {
    studio: 'warner',
    term: 'Road Runner Wile E Coyote cartoon',
    titleMatch: /\b(road ?runner|wile e\.? coyote|coyote)\b/i,
  },
  { studio: 'fleischer', term: 'Betty Boop cartoon' },
  { studio: 'fleischer', term: 'Popeye the Sailor classic cartoon' },
  { studio: 'fleischer', term: 'Superman Fleischer 1941' },
  { studio: 'disney', term: 'Mickey Mouse classic cartoon' },
  { studio: 'disney', term: 'Donald Duck classic cartoon' },
  { studio: 'disney', term: 'Silly Symphonies Disney' },
  {
    studio: 'disney',
    term: 'Goofy Walt Disney classic cartoon',
    titleMatch: /\b(goofy|walt disney|pluto|donald duck|mickey mouse)\b/i,
  },
  {
    studio: 'disney',
    term: 'Walt Disney classic cartoon short',
    titleMatch: /\b(walt disney|disney|mickey|donald|goofy|pluto|silly symphon)\b/i,
  },
  {
    studio: 'disney',
    term: 'Dagobert Duck DuckTales Scrooge McDuck',
    titleMatch: /\b(dagobert|ducktales|duck tales|scrooge mcduck)\b/i,
  },
  {
    studio: 'peanuts',
    term: 'Charlie Brown Snoopy cartoon',
    titleMatch: /\b(snoopy|charlie brown|peanuts|woodstock)\b/i,
  },
  {
    studio: 'pink_panther',
    term: 'Pink Panther Pink Panter cartoon',
    titleMatch: /\b(pink panth?er|roze panter|pantera rosa|panth[eè]re rose|pink phink|depatie)\b/i,
  },
  {
    studio: 'tom_jerry',
    term: 'Tom and Jerry classic cartoon',
    titleMatch: /\b(tom\s*(and|&|en|y)?\s*jerry|spike\s*(and|&)\s*tyke|tuffy|nibbles)\b/i,
  },
  {
    studio: 'flintstones',
    term: 'The Flintstones Fred Flintstone Barney Rubble cartoon',
    titleMatch: /\b(flintstones?|flinstones?|fred flintstone|barney rubble|wilma flintstone|betty rubble|bamm[- ]?bamm)\b/i,
  },
];

const JUNK_PATTERN =
  /\b(gameplay|playthrough|let'?s play|walkthrough|speedrun|lost in time|minecraft|roblox|multiversus|fandub|reaction|unboxing|trailer|ytp|parody|meme|tiktok|podcast|review|tier list|ranking|disneyland|disney world|apollo|lunar module|speedmaster|omega|saxophone|piano cover|guitar cover|theme song|tv intro|closing to|opening and closing|commercial collection|winston|cigarette|tobacco|promotion video|concert|spitting images|peter sellers|steve martin|strikes again|shot in the dark|return of the pink panther|code jam|toddler techno|clubhouse|haze 420|hiphop|panzer)\b/i;

export async function fetchPeertubeCartoons(): Promise<{
  items: RawCartoonEntry[];
  errors: string[];
}> {
  const items: RawCartoonEntry[] = [];
  const errors: string[] = [];
  const seenEmbeds = new Set<string>();

  await Promise.all(
    PEERTUBE_QUERIES.map(async ({ studio, term, titleMatch }) => {
      try {
        const params = new URLSearchParams({
          search: term,
          count: '25',
          nsfw: 'false',
          sort: '-match',
        });

        const url = `https://sepiasearch.org/api/v1/search/videos?${params.toString()}`;
        const response = await fetch(url, {
          signal: AbortSignal.timeout(15000),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = (await response.json()) as PeerTubeSearchResponse;
        const list = data?.data ?? [];

        for (const video of list) {
          if (!video.uuid || !video.name || !video.embedUrl) continue;
          if (video.nsfw || video.isLive) continue;
          if (!video.embedUrl.startsWith('https://')) continue;
          if (seenEmbeds.has(video.embedUrl)) continue;
          if (JUNK_PATTERN.test(video.name)) continue;
          if (titleMatch && !titleMatch.test(video.name)) continue;

          if (
            typeof video.duration === 'number' &&
            (video.duration < 45 || video.duration > 4800)
          ) {
            continue;
          }

          seenEmbeds.add(video.embedUrl);

          const thumbnailUrl = video.thumbnailUrl || video.previewUrl || '';
          const description = (video.description || '').slice(0, 240);

          items.push({
            title: video.name,
            description,
            studio,
            thumbnailUrl,
            source: {
              platform: 'peertube',
              videoId: video.uuid,
              embedUrl: video.embedUrl,
              thumbnailUrl,
              durationSeconds: video.duration,
            },
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Netwerkfout';
        errors.push(`PeerTube (${studio}): ${msg}`);
      }
    })
  );

  return { items, errors };
}
