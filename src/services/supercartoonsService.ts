import { RawCartoonEntry } from '../types/cartoon';

interface SupercartoonsApiResponse {
  items?: RawCartoonEntry[];
  error?: string;
}

export async function fetchSupercartoonsCartoons(): Promise<{
  items: RawCartoonEntry[];
  errors: string[];
}> {
  try {
    const response = await fetch('/api/supercartoons', {
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as SupercartoonsApiResponse;
    const items = Array.isArray(data.items) ? data.items : [];
    const errors = data.error ? [`SuperCartoons: ${data.error}`] : [];
    return { items, errors };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Netwerkfout';
    return { items: [], errors: [`SuperCartoons: ${msg}`] };
  }
}
