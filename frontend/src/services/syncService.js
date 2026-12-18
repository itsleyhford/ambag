// frontend/src/services/syncService.js
// Sends the offline queue to the server, oldest change first, once the
// connection is back. Each change carries X-Offline-At (the device time when
// it was made) so the contribution log shows when the work really happened,
// marked "Synced later".
//
// - Network still down: stop and keep the rest for the next try.
// - Logged out (401): stop; the queue waits for the next login.
// - The server refuses a change (for example someone else claimed the task
//   first): drop it and report it, so the user knows it didn't go through.
import { apiRequest } from "./apiClient.js";
import { getQueue, removeFromQueue } from "./offlineStore.js";

let running = null;

export function syncQueue() {
  // Only one sync at a time; a second call waits for the running one.
  if (!running) running = runSync().finally(() => (running = null));
  return running;
}

async function runSync() {
  const result = { synced: 0, failed: [] };
  for (const item of [...getQueue()]) {
    try {
      await apiRequest(item.path, {
        method: item.method,
        body: item.body ?? undefined,
        headers: { "X-Offline-At": item.occurredAt },
      });
      removeFromQueue(item.id);
      result.synced += 1;
    } catch (err) {
      if (err.status === 0 || err.status === 401 || err.status === 429 || err.status >= 500) break; // try again later
      removeFromQueue(item.id);
      result.failed.push({ label: item.label, message: err.message });
    }
  }
  return result;
}
