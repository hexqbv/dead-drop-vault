export interface CueData {
  quote: string;
  author: string;
}

export type FetchCueResult =
  | { ok: true; cue: CueData }
  | { ok: false; error: string };

const CUE_API_ENDPOINT = 'https://dummyjson.com/quotes/random';
const REQUEST_TIMEOUT_MS = 8000;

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
      return {
        ok: false,
        error: `Server returned status ${response.status}`,
      };
    }

    const data = (await response.json()) as { quote?: unknown; author?: unknown };

    if (!data || typeof data.quote !== 'string' || typeof data.author !== 'string') {
      return {
        ok: false,
        error: 'Invalid response payload from cue service',
      };
    }

    return {
      ok: true,
      cue: {
        quote: data.quote,
        author: data.author,
      },
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        ok: false,
        error: 'Request timed out after 8 seconds',
      };
    }
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Network request failed',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
