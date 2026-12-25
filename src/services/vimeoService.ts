import { RawCartoonEntry, StudioId } from '../types/cartoon';

interface VimeoChannelVideo {
  id?: number;
  title?: string;
  description?: string;
  url?: string;
  thumbnail_large?: string;
  thumbnail_medium?: string;
  duration?: number;
  embed_privacy?: string;
  tags?: string;
}

const VIMEO_CHANNELS: Array<{ channel: string; requireAnimationTag: boolean }> = [
  { channel: 'animation', requireAnimationTag: false },
  { channel: 'staffpicks', requireAnimationTag: true },
];

const ANIMATION_HINT =
  /\b(animation|animated|cartoon|2d animation|stop[- ]?motion|claymation|hand[- ]?drawn|anime|short film|tekenfilm)\b/i;

const JUNK_PATTERN =
  /\b(trailer|teaser|commercial|advertisement|promo|showreel|demo reel|breakdown|making of|behind the scenes|tutorial|music video|lyric video)\b/i;

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyVimeoStudio(text: string): StudioId {
  const lower = text.toLowerCase();
  if (/looney tunes|bugs bunny|daffy duck|road runner|warner/.test(lower)) return 'warner';
  if (/popeye|betty boop|fleischer|superman/.test(lower)) return 'fleischer';
  if (/disney|mickey mouse|donald duck|goofy/.test(lower)) return 'disney';
  if (/snoopy|charlie brown|peanuts/.test(lower)) return 'peanuts';
  if (/pink panth?er|roze panter/.test(lower)) return 'pink_panther';
  if (/tom\s*(and|&)\s*jerry/.test(lower)) return 'tom_jerry';
  if (/flintstone|flinstone/.test(lower)) return 'flintstones';
  return 'klassiek';
}

async function verifyVimeoEmbedPlayable(videoId: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(
        `https://vimeo.com/${videoId}`
      )}`,
      { signal: AbortSignal.timeout(5000) }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchVimeoCartoons(): Promise<{
  items: RawCartoonEntry[];
  errors: string[];
}> {
  const candidates: Array<{
    id: string;
    title: string;
    description: string;
    thumbnailUrl: string;
    durationSeconds?: number;
    studio: StudioId;
  }> = [];
  const errors: string[] = [];
  const seenIds = new Set<string>();

  for (const { channel, requireAnimationTag } of VIMEO_CHANNELS) {
    try {
      const response = await fetch(
        `https://vimeo.com/api/v2/channel/${encodeURIComponent(channel)}/videos.json`,
        { signal: AbortSignal.timeout(12000) }
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const list = (await response.json()) as VimeoChannelVideo[];
      if (!Array.isArray(list)) continue;

      for (const video of list) {
        if (!video.id || !video.title) continue;
        if (video.embed_privacy && video.embed_privacy !== 'anywhere') continue;

        const id = String(video.id);
        if (seenIds.has(id)) continue;

        const title = video.title.trim();
        const description = stripHtml(video.description || '').slice(0, 260);
        const combined = `${title} ${description} ${video.tags || ''}`;

        if (JUNK_PATTERN.test(title)) continue;
        if (requireAnimationTag && !ANIMATION_HINT.test(combined)) continue;

        if (
          typeof video.duration === 'number' &&
          (video.duration < 45 || video.duration > 3600)
        ) {
          continue;
        }

        seenIds.add(id);
        const thumb = video.thumbnail_large || video.thumbnail_medium || '';
        candidates.push({
          id,
          title,
          description: description || 'Animatiefilm uit Vimeo Animation & Staff Picks.',
          thumbnailUrl: thumb.startsWith('https://') ? thumb : '',
          durationSeconds:
            typeof video.duration === 'number' && video.duration > 0
              ? Math.round(video.duration)
              : undefined,
          studio: classifyVimeoStudio(combined),
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Netwerkfout';
      errors.push(`Vimeo (${channel}): ${msg}`);
    }
  }

  // Verify live embed playability via Vimeo oEmbed in polite batches so zero 401/private videos enter the catalog
  const items: RawCartoonEntry[] = [];
  const BATCH_SIZE = 5;
  for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
    const batch = candidates.slice(i, i + BATCH_SIZE);
    const checks = await Promise.all(
      batch.map(async (cand) => ({
        cand,
        playable: await verifyVimeoEmbedPlayable(cand.id),
      }))
    );
    for (const { cand, playable } of checks) {
      if (!playable) continue;
      items.push({
        title: cand.title,
        description: cand.description,
        studio: cand.studio,
        thumbnailUrl: cand.thumbnailUrl,
        source: {
          platform: 'vimeo',
          videoId: cand.id,
          embedUrl: `https://player.vimeo.com/video/${encodeURIComponent(cand.id)}`,
          thumbnailUrl: cand.thumbnailUrl,
          durationSeconds: cand.durationSeconds,
        },
      });
    }
  }

  return { items, errors };
}
