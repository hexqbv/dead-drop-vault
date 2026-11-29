import AsyncStorage from '@react-native-async-storage/async-storage';

export interface CueData {
  quote: string;
  author: string;
}

export interface CachedCue {
  cue: CueData;
  fetchedAt: number;
}

export type FetchCueResult =
  | { ok: true; cue: CueData }
  | { ok: false; error: string; cachedCue?: CueData };

const CUE_API_ENDPOINT = 'https://dummyjson.com/quotes/random';
const REQUEST_TIMEOUT_MS = 8000;
const CUE_CACHE_KEY = '@dead_drop_vault_cached_cue';

/**
 * Reads the last successfully fetched cue and its fetchedAt timestamp from AsyncStorage.
 */
export async function getCachedCue(): Promise<CachedCue | null> {
  try {
    const raw = await AsyncStorage.getItem(CUE_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedCue;
  } catch {
    return null;
  }
}

/**
 * Persists the latest cue and timestamp in AsyncStorage using JSON.stringify.
 */
export async function saveCachedCue(cue: CueData): Promise<void> {
  try {
    const record: CachedCue = {
      cue,
      fetchedAt: Date.now(),
    };
    await AsyncStorage.setItem(CUE_CACHE_KEY, JSON.stringify(record));
  } catch {
    // Graceful fallback for cache write error
  }
}

/**
 * Fetches a random quote of the day / cue from the public read-only API.
 * Uses an 8-second AbortController timeout, never sends note data,
 * and never throws (returns a typed result object).
 */
export async function fetchCue(): Promise<FetchCueResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(CUE_API_ENDPOINT, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const cached = await getCachedCue();
      return {
        ok: false,
        error: `Server returned status ${response.status}`,
        cachedCue: cached?.cue,
      };
    }

    const data = (await response.json()) as { quote?: unknown; author?: unknown };

    if (!data || typeof data.quote !== 'string' || typeof data.author !== 'string') {
      const cached = await getCachedCue();
      return {
        ok: false,
        error: 'Invalid response payload from cue service',
        cachedCue: cached?.cue,
      };
    }

    const cue: CueData = {
      quote: data.quote,
      author: data.author,
    };

    await saveCachedCue(cue);

    return {
      ok: true,
      cue,
    };
  } catch (error) {
    const cached = await getCachedCue();
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        ok: false,
        error: 'Request timed out after 8 seconds',
        cachedCue: cached?.cue,
      };
    }
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Network request failed',
      cachedCue: cached?.cue,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
