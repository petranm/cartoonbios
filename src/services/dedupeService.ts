import {
  CartoonItem,
  CartoonSource,
  RawCartoonEntry,
  SourcePlatform,
  ThemeId,
} from '../types/cartoon';

export const SOURCE_PRIORITY: SourcePlatform[] = [
  'internet_archive',
  'wikimedia',
  'peertube',
];

const NOISE_PHRASES = [
  /\bwarner\s*bros\.?\s*(animation|cartoons?)?\b/gi,
  /\bwarner\s*brothers\b/gi,
  /\blooney\s*tunes\b/gi,
  /\bmerrie\s*melodies\b/gi,
  /\bfleischer\s*studios?\b/gi,
  /\bfamous\s*studios?\b/gi,
  /\bwalt\s*disney\b/gi,
  /\bdisney\b/gi,
  /\bsilly\s*symphon(?:y|ies)\b/gi,
  /\bfull\s*episode\b/gi,
  /\bfull\s*cartoon\b/gi,
  /\bclassic\s*cartoons?\b/gi,
  /\bvintage\s*cartoon\b/gi,
  /\bpublic\s*domain\b/gi,
  /\bcolorized\b/gi,
  /\bremastered\b/gi,
  /\brestored\b/gi,
  /\b4k\b/gi,
  /\b1080p\b/gi,
  /\b720p\b/gi,
  /\bhd\b/gi,
  /\bcartoon\b/gi,
  /\banimation\b/gi,
  /\bepisode\b/gi,
];

const THEME_KEYWORDS: Record<Exclude<ThemeId, 'overig'>, string[]> = {
  kerst: [
    'christmas',
    'xmas',
    'santa',
    'snow',
    'winter',
    'kerst',
    'kerstmis',
    'sneeuw',
    'reindeer',
    'holiday',
  ],
  halloween: [
    'halloween',
    'pumpkin',
    'ghost',
    'spooky',
    'monster',
    'witch',
    'spook',
    'griezel',
    'haunted',
    'skeleton',
    'vampire',
  ],
  zomer: [
    'summer',
    'beach',
    'sun',
    'vacation',
    'zomer',
    'strand',
    'vakantie',
    'island',
    'picnic',
    'ocean',
  ],
  muziek: [
    'music',
    'symphony',
    'concert',
    'song',
    'opera',
    'muziek',
    'lied',
    'melody',
    'band',
    'jazz',
    'orchestra',
    'sing',
  ],
  dieren: [
    'cat',
    'dog',
    'duck',
    'rabbit',
    'chase',
    'dieren',
    'kat',
    'hond',
    'eend',
    'konijn',
    'bunny',
    'mouse',
    'muis',
    'wolf',
    'bear',
    'pig',
    'bird',
    'frog',
    'snoopy',
    'beagle',
    'panther',
    'aardvark',
  ],
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export function cleanDisplayTitle(rawTitle: string): string {
  return decodeHtmlEntities(rawTitle)
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeTitle(rawTitle: string): string {
  let cleaned = decodeHtmlEntities(rawTitle).toLowerCase();

  // Remove bracketed/parenthesized labels & years: (1941), [HD], (Classic Cartoon), etc.
  cleaned = cleaned.replace(/\(([^)]*)\)/g, ' ');
  cleaned = cleaned.replace(/\[([^\]]*)\]/g, ' ');

  // Remove standalone 4-digit years (1900-2099)
  cleaned = cleaned.replace(/\b(19|20)\d{2}\b/g, ' ');

  // Remove studio names and noise labels
  for (const pattern of NOISE_PHRASES) {
    cleaned = cleaned.replace(pattern, ' ');
  }

  // Strip punctuation and normalize whitespace
  cleaned = cleaned
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Safeguard if stripping removed everything (e.g. a compilation titled only "Looney Tunes")
  if (!cleaned) {
    cleaned = decodeHtmlEntities(rawTitle)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  return cleaned || 'onbekende-cartoon';
}

export function classifyThemes(title: string, description: string): ThemeId[] {
  const haystack = `${title} ${description}`.toLowerCase();
  const matched: ThemeId[] = [];

  (Object.keys(THEME_KEYWORDS) as Array<Exclude<ThemeId, 'overig'>>).forEach(
    (theme) => {
      const keywords = THEME_KEYWORDS[theme];
      const hasMatch = keywords.some((kw) => {
        const regex = new RegExp(`\\b${kw}`, 'i');
        return regex.test(haystack);
      });
      if (hasMatch) {
        matched.push(theme);
      }
    }
  );

  return matched.length > 0 ? matched : ['overig'];
}

export function sortSourcesByPriority(sources: CartoonSource[]): CartoonSource[] {
  return [...sources].sort((a, b) => {
    const idxA = SOURCE_PRIORITY.indexOf(a.platform);
    const idxB = SOURCE_PRIORITY.indexOf(b.platform);
    return idxA - idxB;
  });
}

export function getPreferredSource(cartoon: CartoonItem): CartoonSource {
  const sorted = sortSourcesByPriority(cartoon.sources);
  return sorted[0];
}

function createIdFromNormalized(normalized: string): string {
  const slug = normalized
    .replace(/\s+/g, '-')
    .slice(0, 48);
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return `${slug}-${hash.toString(36)}`;
}

function chooseBestTitle(currentTitle: string, candidateTitle: string): string {
  const cleanCandidate = cleanDisplayTitle(candidateTitle);
  if (!currentTitle) return cleanCandidate;
  // Prefer titles without ugly ALL CAPS or noisy tags when possible
  const currentScore =
    (/[HD]|4K|FULL EPISODE/i.test(currentTitle) ? 2 : 0) +
    (currentTitle === currentTitle.toUpperCase() ? 2 : 0);
  const candidateScore =
    (/[HD]|4K|FULL EPISODE/i.test(cleanCandidate) ? 2 : 0) +
    (cleanCandidate === cleanCandidate.toUpperCase() ? 2 : 0);

  if (candidateScore < currentScore) return cleanCandidate;
  if (candidateScore === currentScore && cleanCandidate.length < currentTitle.length && cleanCandidate.length >= 6) {
    return cleanCandidate;
  }
  return currentTitle;
}

export function mergeCartoons(
  existing: CartoonItem[],
  incoming: RawCartoonEntry[]
): CartoonItem[] {
  const byNormalized = new Map<string, CartoonItem>();

  for (const item of existing) {
    byNormalized.set(item.normalizedTitle, {
      ...item,
      sources: sortSourcesByPriority(item.sources),
    });
  }

  const now = Date.now();

  for (const raw of incoming) {
    const cleanTitle = cleanDisplayTitle(raw.title);
    if (!cleanTitle) continue;

    const norm = normalizeTitle(cleanTitle);
    const themes = classifyThemes(cleanTitle, raw.description || '');
    const existingItem = byNormalized.get(norm);

    if (existingItem) {
      const alreadyHasPlatform = existingItem.sources.some(
        (s) => s.platform === raw.source.platform
      );

      const nextSources = alreadyHasPlatform
        ? existingItem.sources
        : sortSourcesByPriority([...existingItem.sources, raw.source]);

      const mergedThemes = Array.from(
        new Set(
          [...existingItem.themes, ...themes].filter(
            (t, _, arr) => !(t === 'overig' && arr.length > 1)
          )
        )
      ) as ThemeId[];

      const bestDescription =
        (raw.description || '').length > (existingItem.description || '').length
          ? decodeHtmlEntities(raw.description).trim()
          : existingItem.description;

      const bestThumb =
        existingItem.thumbnailUrl ||
        raw.thumbnailUrl ||
        raw.source.thumbnailUrl ||
        '';

      byNormalized.set(norm, {
        ...existingItem,
        title: chooseBestTitle(existingItem.title, cleanTitle),
        description: bestDescription,
        themes: mergedThemes.length > 0 ? mergedThemes : ['overig'],
        thumbnailUrl: bestThumb,
        sources: nextSources,
      });
    } else {
      const thumb = raw.thumbnailUrl || raw.source.thumbnailUrl || '';
      byNormalized.set(norm, {
        id: createIdFromNormalized(norm),
        normalizedTitle: norm,
        title: cleanTitle,
        description: decodeHtmlEntities(raw.description || '').trim(),
        studio: raw.studio,
        themes,
        thumbnailUrl: thumb,
        sources: sortSourcesByPriority([raw.source]),
        addedAt: now,
      });
    }
  }

  return Array.from(byNormalized.values()).sort((a, b) => {
    const rank = (item: CartoonItem) => {
      if (item.sources.some((s) => s.platform === 'internet_archive')) return 2;
      if (item.sources.some((s) => s.platform === 'wikimedia')) return 1;
      return 0;
    };
    const rankDiff = rank(b) - rank(a);
    if (rankDiff !== 0) return rankDiff;

    const sourceDiff = b.sources.length - a.sources.length;
    if (sourceDiff !== 0) return sourceDiff;
    return a.title.localeCompare(b.title, 'nl');
  });
}
