// frontend/src/hooks/useApi.js
// Loads data from the API and tracks the three states every page must show:
// loading, error and the data itself.
//
//   const { data, error, loading, reload } = useApi(() => getThing(id), `thing:${id}`);
//
// `key` says WHICH data is wanted. When it changes (for example another class
// is picked), the data is loaded again. reload() loads the same key again.
// When the connection drops, apiClient answers GETs from the last saved copy.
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

  // Load fresh data when the connection comes back and after the offline
  // queue has synced (see components/OfflineBanner.jsx).
  useEffect(() => {
    window.addEventListener("online", reload);
    window.addEventListener("ambag:synced", reload);
    return () => {
      window.removeEventListener("online", reload);
      window.removeEventListener("ambag:synced", reload);
    };
  }, [reload]);
  return { data: result.data, error: result.error, loading: result.key !== requestKey, reload };
}
