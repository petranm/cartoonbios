import { CartoonItem, CartoonSource, RawCartoonEntry } from '../types/cartoon';

export interface VerificationResult {
  survivingExisting: CartoonItem[];
  removedIds: string[];
  verifiedCount: number;
  prunedSourcesCount: number;
}

const PLAYABLE_ARCHIVE_FORMAT = /(mp4|h\.264|mpeg4)/i;
const BLOCKED_ARCHIVE_COLLECTIONS = new Set([
  'inlibrary',
  'printdisabled',
  'tv',
  'tvarchive',
]);

function sourceKey(platform: CartoonSource['platform'], videoId: string): string {
  return `${platform}::${videoId}`;
}

function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

function toStringArray(val: unknown): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v): v is string => typeof v === 'string');
  return typeof val === 'string' ? [val] : [];
}

/**
 * Batch-verify Internet Archive identifiers (up to 45 per query) to detect
 * deleted, darkened, lending-restricted, or non-MP4 items.
 */
async function verifyArchiveSources(
  videoIds: string[]
): Promise<{ deadIds: Set<string>; checkedCount: number }> {
  const deadIds = new Set<string>();
  let checkedCount = 0;

  if (videoIds.length === 0) return { deadIds, checkedCount };

  const batches = chunkArray(videoIds, 45);
  await Promise.all(
    batches.map(async (batch) => {
      try {
        const quoted = batch
          .map((id) => `"${id.replace(/"/g, '')}"`)
          .join(' OR ');
        const params = new URLSearchParams({
          q: `identifier:(${quoted})`,
          output: 'json',
          rows: String(batch.length + 10),
        });
        params.append('fl[]', 'identifier');
        params.append('fl[]', 'format');
        params.append('fl[]', 'collection');
        params.append('fl[]', 'access-restricted-item');

        const res = await fetch(
          `https://archive.org/advancedsearch.php?${params.toString()}`,
          { signal: AbortSignal.timeout(12000) }
        );
        if (!res.ok) return;

        const data = (await res.json()) as {
          response?: {
            docs?: Array<{
              identifier?: string;
              format?: string | string[];
              collection?: string | string[];
              'access-restricted-item'?: string | boolean;
            }>;
          };
        };

        const foundById = new Map<
          string,
          {
            format?: string | string[];
            collection?: string | string[];
            'access-restricted-item'?: string | boolean;
          }
        >();
        for (const doc of data.response?.docs ?? []) {
          if (doc.identifier) {
            foundById.set(doc.identifier, doc);
          }
        }

        for (const id of batch) {
          checkedCount += 1;
          const doc = foundById.get(id);
          if (!doc) {
            // Item deleted or darkened on Internet Archive
            deadIds.add(id);
            continue;
          }

          if (
            doc['access-restricted-item'] === true ||
            doc['access-restricted-item'] === 'true'
          ) {
            deadIds.add(id);
            continue;
          }

          const collections = toStringArray(doc.collection).map((c) =>
            c.toLowerCase()
          );
          if (collections.some((c) => BLOCKED_ARCHIVE_COLLECTIONS.has(c))) {
            deadIds.add(id);
            continue;
          }

          const formats = toStringArray(doc.format);
          if (
            formats.length > 0 &&
            !formats.some((fmt) => PLAYABLE_ARCHIVE_FORMAT.test(fmt))
          ) {
            deadIds.add(id);
          }
        }
      } catch {
        // On transient network error, keep existing items conservatively
      }
    })
  );

  return { deadIds, checkedCount };
}

/**
 * Batch-verify Wikimedia Commons File titles (up to 45 per request).
 */
async function verifyWikimediaSources(
  titles: string[]
): Promise<{ deadIds: Set<string>; checkedCount: number }> {
  const deadIds = new Set<string>();
  let checkedCount = 0;

  if (titles.length === 0) return { deadIds, checkedCount };

  const batches = chunkArray(titles, 45);
  await Promise.all(
    batches.map(async (batch) => {
      try {
        const params = new URLSearchParams({
          action: 'query',
          titles: batch.join('|'),
          prop: 'videoinfo',
          viprop: 'url|derivatives',
          format: 'json',
          origin: '*',
        });

        const res = await fetch(
          `https://commons.wikimedia.org/w/api.php?${params.toString()}`,
          { signal: AbortSignal.timeout(12000) }
        );
        if (!res.ok) return;

        const data = (await res.json()) as {
          query?: {
            normalized?: Array<{ from: string; to: string }>;
            pages?: Record<
              string,
              {
                title?: string;
                missing?: string;
                videoinfo?: Array<{
                  url?: string;
                  derivatives?: Array<{ src?: string }>;
                }>;
              }
            >;
          };
        };

        const normMap = new Map<string, string>();
        for (const n of data.query?.normalized ?? []) {
          normMap.set(n.from, n.to);
        }

        const pageByTitle = new Map<
          string,
          {
            missing?: string;
            videoinfo?: Array<{
              url?: string;
              derivatives?: Array<{ src?: string }>;
            }>;
          }
        >();
        for (const page of Object.values(data.query?.pages ?? {})) {
          if (page.title) {
            pageByTitle.set(page.title, page);
          }
        }

        for (const rawTitle of batch) {
          checkedCount += 1;
          const resolvedTitle = normMap.get(rawTitle) || rawTitle;
          const page = pageByTitle.get(resolvedTitle);
          if (!page || page.missing !== undefined) {
            deadIds.add(rawTitle);
            continue;
          }
          const vi = page.videoinfo?.[0];
          const hasPlayable = Boolean(
            vi?.derivatives?.some(
              (d) =>
                typeof d.src === 'string' && /\.(webm|mov|mp4)$/i.test(d.src)
            ) || (vi?.url && /\.(webm|mp4)$/i.test(vi.url))
          );
          if (!hasPlayable) {
            deadIds.add(rawTitle);
          }
        }
      } catch {
        // Conservatively skip on network failure
      }
    })
  );

  return { deadIds, checkedCount };
}

/**
 * Verify a rolling batch of existing PeerTube sources against their instance API.
 * Only marks dead on explicit 404/403/410 (deleted/private/gone).
 */
async function verifyPeertubeSources(
  sources: Array<{ videoId: string; embedUrl: string }>
): Promise<{ deadIds: Set<string>; checkedCount: number }> {
  const deadIds = new Set<string>();
  let checkedCount = 0;

  if (sources.length === 0) return { deadIds, checkedCount };

  // Rolling verification cap of 30 PeerTube items per sync to keep re-indexing snappy
  const toCheck = sources.slice(0, 30);
  const batches = chunkArray(toCheck, 6);

  for (const batch of batches) {
    await Promise.all(
      batch.map(async (src) => {
        try {
          const apiUrl = new URL(
            `/api/v1/videos/${encodeURIComponent(src.videoId)}`,
            src.embedUrl
          ).toString();
          const res = await fetch(apiUrl, {
            signal: AbortSignal.timeout(4500),
          });
          checkedCount += 1;
          if (res.status === 404 || res.status === 403 || res.status === 410) {
            deadIds.add(src.videoId);
          }
        } catch {
          // Transient timeout or CORS block on a community instance — keep conservatively
        }
      })
    );
  }

  return { deadIds, checkedCount };
}

/**
 * Verify a rolling batch of existing Vimeo sources against Vimeo's public oEmbed API.
 */
async function verifyVimeoSources(
  videoIds: string[]
): Promise<{ deadIds: Set<string>; checkedCount: number }> {
  const deadIds = new Set<string>();
  let checkedCount = 0;

  if (videoIds.length === 0) return { deadIds, checkedCount };

  const toCheck = videoIds.slice(0, 20);
  const batches = chunkArray(toCheck, 5);

  for (const batch of batches) {
    await Promise.all(
      batch.map(async (videoId) => {
        try {
          const res = await fetch(
            `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(
              `https://vimeo.com/${videoId}`
            )}`,
            { signal: AbortSignal.timeout(4500) }
          );
          checkedCount += 1;
          if (res.status === 404 || res.status === 403 || res.status === 401) {
            deadIds.add(videoId);
          }
        } catch {
          // Transient timeout — keep conservatively
        }
      })
    );
  }

  return { deadIds, checkedCount };
}

/**
 * Verifies all existing catalog items that were not just returned in the fresh crawl,
 * prunes unavailable/restricted sources, and removes cartoons with zero remaining sources.
 */
export async function verifyAndPruneExistingCartoons(
  existingCartoons: CartoonItem[],
  freshEntries: RawCartoonEntry[]
): Promise<VerificationResult> {
  if (existingCartoons.length === 0) {
    return {
      survivingExisting: [],
      removedIds: [],
      verifiedCount: 0,
      prunedSourcesCount: 0,
    };
  }

  const freshSourceKeys = new Set<string>(
    freshEntries.map((entry) =>
      sourceKey(entry.source.platform, entry.source.videoId)
    )
  );

  const archiveToCheck = new Set<string>();
  const wikimediaToCheck = new Set<string>();
  const peertubeToCheck = new Map<string, { videoId: string; embedUrl: string }>();
  const vimeoToCheck = new Set<string>();

  // Prioritize items with the oldest lastVerifiedAt for rolling PeerTube / Vimeo checks
  const sortedByStaleness = [...existingCartoons].sort(
    (a, b) => (a.lastVerifiedAt ?? 0) - (b.lastVerifiedAt ?? 0)
  );

  for (const cartoon of sortedByStaleness) {
    for (const src of cartoon.sources) {
      const key = sourceKey(src.platform, src.videoId);
      if (freshSourceKeys.has(key)) continue;

      if (src.platform === 'internet_archive') {
        archiveToCheck.add(src.videoId);
      } else if (src.platform === 'wikimedia') {
        wikimediaToCheck.add(src.videoId);
      } else if (src.platform === 'peertube' && !peertubeToCheck.has(src.videoId)) {
        peertubeToCheck.set(src.videoId, {
          videoId: src.videoId,
          embedUrl: src.embedUrl,
        });
      } else if (src.platform === 'vimeo') {
        vimeoToCheck.add(src.videoId);
      }
    }
  }

  const [archiveRes, wikimediaRes, peertubeRes, vimeoRes] = await Promise.all([
    verifyArchiveSources(Array.from(archiveToCheck)),
    verifyWikimediaSources(Array.from(wikimediaToCheck)),
    verifyPeertubeSources(Array.from(peertubeToCheck.values())),
    verifyVimeoSources(Array.from(vimeoToCheck)),
  ]);

  const now = Date.now();
  const survivingExisting: CartoonItem[] = [];
  const removedIds: string[] = [];
  let prunedSourcesCount = 0;

  for (const cartoon of existingCartoons) {
    const validSources = cartoon.sources.filter((src) => {
      if (
        src.platform === 'internet_archive' &&
        archiveRes.deadIds.has(src.videoId)
      ) {
        prunedSourcesCount += 1;
        return false;
      }
      if (src.platform === 'wikimedia' && wikimediaRes.deadIds.has(src.videoId)) {
        prunedSourcesCount += 1;
        return false;
      }
      if (src.platform === 'peertube' && peertubeRes.deadIds.has(src.videoId)) {
        prunedSourcesCount += 1;
        return false;
      }
      if (src.platform === 'vimeo' && vimeoRes.deadIds.has(src.videoId)) {
        prunedSourcesCount += 1;
        return false;
      }
      return true;
    });

    if (validSources.length === 0) {
      removedIds.push(cartoon.id);
      continue;
    }

    survivingExisting.push({
      ...cartoon,
      sources: validSources,
      lastVerifiedAt: now,
    });
  }

  const freshVerifiedCount = existingCartoons.filter((c) =>
    c.sources.some((s) => freshSourceKeys.has(sourceKey(s.platform, s.videoId)))
  ).length;

  const verifiedCount = Math.min(
    existingCartoons.length,
    freshVerifiedCount +
      archiveRes.checkedCount +
      wikimediaRes.checkedCount +
      peertubeRes.checkedCount +
      vimeoRes.checkedCount
  );

  return {
    survivingExisting,
    removedIds,
    verifiedCount,
    prunedSourcesCount,
  };
}
