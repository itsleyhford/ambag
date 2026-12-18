// frontend/src/hooks/useApi.js
// Loads data from the API and tracks the three states every page must show:
// loading, error and the data itself.
//
//   const { data, error, loading, reload } = useApi(() => getThing(id), `thing:${id}`);
//
// `key` says WHICH data is wanted. When it changes (for example another class
// is picked), the data is loaded again. reload() loads the same key again.
import { useCallback, useEffect, useRef, useState } from "react";

export function useApi(load, key) {
  const [result, setResult] = useState({ key: null, data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${key}#${attempt}`;

  // Always call the newest `load` function without re-running the effect.
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    let cancelled = false;
    loadRef.current()
      .then((data) => {
        if (!cancelled) setResult({ key: requestKey, data, error: null });
      })
      .catch((error) => {
        // Keep the last good data on screen and show the error with it.
        if (!cancelled) setResult((r) => ({ key: requestKey, data: r.data, error }));
      });
    // An answer that arrives after the key changed is ignored (no stale data).
    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { data: result.data, error: result.error, loading: result.key !== requestKey, reload };
}
