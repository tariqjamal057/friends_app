import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';

export interface ApiState<T> {
  data: T | null;
  setData: Dispatch<SetStateAction<T | null>>;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

/**
 * Wraps a data-fetching function with loading / empty / error state handling.
 * Used by every page to satisfy the loading / empty / error requirement.
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = []): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetcherRef.current();
      setData(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [...deps, nonce, load]);

  const refetch = useCallback(() => setNonce((n) => n + 1), []);

  return { data, setData, loading, error, refetch };
}
