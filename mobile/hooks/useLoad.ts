import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';

import { errorMessage } from '@/api/client';

/**
 * Loads data when `deps` change. State is only set when the request finishes,
 * and a newer load (or unmount) aborts the older one.
 * `reload()` returns a promise that resolves when the reload is done (for pull-to-refresh).
 */
export function useLoad<T>(fn: (signal: AbortSignal) => Promise<T>, deps: DependencyList) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const waiters = useRef<(() => void)[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fn(controller.signal)
      .then((d) => {
        if (controller.signal.aborted) return;
        setData(d);
        setError(null);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      })
      .finally(() => waiters.current.splice(0).forEach((resolve) => resolve()));
    return () => controller.abort();
    // `fn` is recreated every render; `deps` says when to reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(
    () =>
      new Promise<void>((resolve) => {
        waiters.current.push(resolve);
        setTick((t) => t + 1);
      }),
    [],
  );

  return { data, error, reload };
}
