// frontend/src/components/OfflineBanner.jsx
// Offline status bar (project rule: show clearly when the connection drops).
//
// - Offline: says so, and how many changes are waiting on this device.
// - Back online: sends the waiting changes (services/syncService.js), then
//   says how many were synced, and lists any the server refused.
import { useCallback, useEffect, useState } from "react";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { useOfflineQueue } from "../hooks/useOfflineQueue.js";
import { useAuth } from "../hooks/useAuth.js";
import { syncQueue } from "../services/syncService.js";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function OfflineBanner() {
  const online = useOnlineStatus();
  const queue = useOfflineQueue();
  const { user } = useAuth();
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState(null); // { synced, failed: [{ label, message }] }

  const sync = useCallback(async () => {
    setSyncing(true);
    const outcome = await syncQueue();
    setSyncing(false);
    if (outcome.synced || outcome.failed.length) {
      setResult(outcome);
      // Pages reload their data so they show the synced changes.
      window.dispatchEvent(new Event("ambag:synced"));
    }
  }, []);

  // Sync shortly after the connection is back and something is waiting
  // (the short wait lets a flaky connection settle first).
  const waiting = queue.length;
  useEffect(() => {
    if (!online || !user || waiting === 0) return undefined;
    const timer = setTimeout(sync, 800);
    return () => clearTimeout(timer);
  }, [online, user, waiting, sync]);

  // A plain "all synced" message hides itself after a few seconds.
  useEffect(() => {
    if (!result || result.failed.length) return;
    const timer = setTimeout(() => setResult(null), 6000);
    return () => clearTimeout(timer);
  }, [result]);

  if (!online) {
    return (
      <div role="status" className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-x-3 bg-gold px-4 py-2 text-center text-sm font-semibold text-ink">
        <span aria-hidden="true" className="inline-block size-2 rounded-full bg-ink/70" />
        <span>You're offline. Claims, moves, comments and notes are saved on this device and sync when you're back.</span>
        {waiting > 0 && <span className="rounded-full bg-ink/10 px-2.5 py-0.5">{plural(waiting, "change")} waiting</span>}
      </div>
    );
  }

  if (syncing) {
    return (
      <div role="status" className="sticky top-0 z-50 bg-mint px-4 py-2 text-center text-sm font-semibold text-forest">
        Back online. Syncing {plural(waiting, "change")} made offline…
      </div>
    );
  }

  if (result) {
    const failed = result.failed;
    return (
      <div
        role={failed.length ? "alert" : "status"}
        className={`sticky top-0 z-50 px-4 py-2 text-sm ${failed.length ? "bg-[#F9E3E1] text-ink" : "bg-mint text-forest"}`}
      >
        <div className="mx-auto flex max-w-4xl flex-wrap items-start justify-center gap-x-4 gap-y-1">
          <p className="font-semibold">
            {result.synced > 0 && `Synced ${plural(result.synced, "change")} made offline. They show as "Synced later" in the log.`}
            {result.synced > 0 && failed.length > 0 && " "}
            {failed.length > 0 && `${plural(failed.length, "change")} couldn't be saved:`}
          </p>
          {failed.length > 0 && (
            <>
              <ul className="w-full text-center">
                {failed.map((f, i) => (
                  <li key={i}>
                    <span className="font-semibold">{f.label}</span>: {f.message}
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => setResult(null)} className="rounded-lg px-2 font-semibold text-danger underline underline-offset-2">
                Dismiss
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // Online, but changes are still waiting (for example the server was down).
  if (waiting > 0 && user) {
    return (
      <div role="status" className="sticky top-0 z-50 flex items-center justify-center gap-3 bg-gold px-4 py-2 text-sm font-semibold text-ink">
        {plural(waiting, "change")} made offline still waiting to sync.
        <button type="button" onClick={sync} className="rounded-lg bg-ink px-3 py-1 text-cream">
          Sync now
        </button>
      </div>
    );
  }
  return null;
}
