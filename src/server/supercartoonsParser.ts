import type { RawCartoonEntry, StudioId } from '../types/cartoon';

const SITEMAP_URL = 'https://www.supercartoons.net/yoast-video-sitemap.xml';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

let cachedPayload: { items: RawCartoonEntry[]; fetchedAt: number } | null = null;

function decodeXml(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#8217;/g, '’')
    .replace(/&#8216;/g, '‘')
    .replace(/&#8220;/g, '“')
    .replace(/&#8221;/g, '”')
    .replace(/&#8211;/g, '–')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const rx = new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`, 'i');
  const m = block.match(rx);
  return m?.[1] ? decodeXml(m[1]) : '';
}

function extractAllTags(block: string, tagName: string): string[] {
  const rx = new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`, 'gi');
  const results: string[] = [];
  for (const m of block.matchAll(rx)) {
    if (m[1]) {
      const cleaned = decodeXml(m[1]);
      if (cleaned) results.push(cleaned);
    }
  }
  return results;
}

function resolveStudio(mp4Url: string, tags: string[], title: string): StudioId {
  const joined = `${mp4Url} ${tags.join(' ')} ${title}`.toLowerCase();
  if (/tom-and-jerry|tom and jerry|tom & jerry|spike|tyke|tuffy|nibbles/.test(joined)) {
    return 'tom_jerry';
  }
  if (/pink-panther|pink panther|pink phink|ant and the aardvark|depatie/.test(joined)) {
    return 'pink_panther';
  }
  if (/flintstone|barney rubble|wilma|pebbles/.test(joined)) {
    return 'flintstones';
  }
  if (/snoopy|charlie brown|peanuts/.test(joined)) {
    return 'peanuts';
  }
  if (/\/popeye\/|popeye|betty boop|fleischer|superman/.test(joined)) {
    return 'fleischer';
  }
  if (/\/disney\/|disney|mickey mouse|donald duck|goofy|pluto|minnie mouse|chip|dale|scrooge|ducktales/.test(joined)) {
    return 'disney';
  }
  if (
    /looney-tunes|merrie-melodies|duck-dodgers|bugs bunny|daffy duck|porky pig|road runner|wile e\.? coyote|tweety|sylvester|elmer fudd|yosemite sam|foghorn|pepe le pew|speedy gonzales|taz/.test(
      joined
    )
  ) {
    return 'warner';
  }
  return 'klassiek';
}

export function parseSupercartoonsSitemap(xml: string): RawCartoonEntry[] {
  const blocks = xml.split('<url>').slice(1);
  const items: RawCartoonEntry[] = [];
  const seenSlugs = new Set<string>();

  for (const block of blocks) {
    const loc = extractTag(block, 'loc');
    const title = extractTag(block, 'video:title');
    const rawDesc = extractTag(block, 'video:description');
    const thumb = extractTag(block, 'video:thumbnail_loc');
    const contentLoc = extractTag(block, 'video:content_loc');
    const durationRaw = extractTag(block, 'video:duration');
    const tags = extractAllTags(block, 'video:tag');

    // Strictly allow verified HTTPS SuperCartoons MP4 streams only
    if (
      !title ||
      !contentLoc.startsWith('https://www.supercartoons.net/') ||
      !/\.mp4$/i.test(contentLoc)
    ) {
      continue;
    }

    const slugMatch = loc.match(/\/cartoon\/([^/?#]+)\/?$/i);
    const videoId = slugMatch?.[1]
      ? slugMatch[1].toLowerCase()
      : contentLoc
          .replace(/^https:\/\/www\.supercartoons\.net\//i, '')
          .replace(/\.mp4$/i, '')
          .replace(/[^a-z0-9_-]+/gi, '-');

    if (!videoId || seenSlugs.has(videoId)) continue;
    seenSlugs.add(videoId);

    const studio = resolveStudio(contentLoc, tags, title);
    const durationSeconds = Number(durationRaw);

    // Preserve character tags in the description when missing so character filters find every episode
    const missingTags = tags.filter(
      (tag) =>
        !/^(looney tunes|merrie melodies|disney|the pink panther show|tom and jerry tales|the tom and jerry show|the looney tunes show|popeye the sailor)$/i.test(
          tag
        ) &&
        !`${title} ${rawDesc}`.toLowerCase().includes(tag.toLowerCase())
    );
    const enrichedDesc =
      missingTags.length > 0
        ? `${rawDesc}${rawDesc ? ' — ' : ''}${missingTags.join(', ')}`
        : rawDesc;

    const safeThumb = thumb.startsWith('https://') ? thumb : '';
    const safePageUrl = loc.startsWith('https://www.supercartoons.net/')
      ? loc
      : contentLoc;

    items.push({
      title,
      description: enrichedDesc.slice(0, 320),
      studio,
      thumbnailUrl: safeThumb,
      source: {
        platform: 'supercartoons',
        videoId,
        embedUrl: safePageUrl,
        thumbnailUrl: safeThumb,
        durationSeconds:
          Number.isFinite(durationSeconds) && durationSeconds > 0
            ? Math.round(durationSeconds)
            : undefined,
        mediaStreams: [{ url: contentLoc, type: 'video/mp4' }],
      },
    });
  }

  return items;
}

export async function getCachedSupercartoons(): Promise<{
  items: RawCartoonEntry[];
  fetchedAt: number;
}> {
  const now = Date.now();
  if (cachedPayload && now - cachedPayload.fetchedAt < CACHE_TTL_MS) {
    return cachedPayload;
  }

  const response = await fetch(SITEMAP_URL, {
    headers: {
      'User-Agent': 'KlassiekeCartoonTheater/1.0 (+https://archive.org)',
      Accept: 'application/xml,text/xml;q=0.9,*/*;q=0.8',
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`SuperCartoons HTTP ${response.status}`);
  }

  const xml = await response.text();
  const items = parseSupercartoonsSitemap(xml);
  cachedPayload = { items, fetchedAt: now };
  return cachedPayload;
}
