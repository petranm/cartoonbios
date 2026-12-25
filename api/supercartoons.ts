import { getCachedSupercartoons } from '../src/server/supercartoonsParser';

interface MinimalRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { json: (body: unknown) => void };
}

export default async function handler(_req: unknown, res: MinimalRes) {
  try {
    const payload = await getCachedSupercartoons();
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json(payload);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'SuperCartoons onbereikbaar';
    res.status(502).json({ items: [], error: msg });
  }
}
