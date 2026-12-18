// frontend/src/services/offlineStore.js
// Offline mode, the parts kept on this device (localStorage):
//
// 1. A QUEUE of changes made while offline (claim a task, move it, comment,
//    add a link or note receipt, log or confirm invisible work). Each change
//    keeps the time it was made on the device. When the connection is back,
//    services/syncService.js sends them in order.
// 2. A CACHE of the last answers the server gave, so pages still show the
//    board, tasks and log when the connection drops.
//
// Both are kept per user and the cache is wiped on log out. Nothing secret is
// stored: the login token stays in its httpOnly cookie, which JavaScript
// can't read. The server checks every queued change again when it arrives.

const QUEUE_KEY = (userId) => `ambag.queue.${userId}`;
const CACHE_KEY = (userId) => `ambag.cache.${userId}`;
const LAST_USER_KEY = "ambag.lastUser";
const MAX_CACHE_ENTRIES = 60;

let ownerId = null; // the logged-in user's id, set by AuthProvider
let queueSnapshot = [];
const listeners = new Set();

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback; // storage blocked or broken: act as if empty
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked. Offline mode then only works for this visit.
  }
}

function emit() {
  queueSnapshot = ownerId ? readJson(QUEUE_KEY(ownerId), []) : [];
  listeners.forEach((listener) => listener());
}

/* ---------- Who owns the queue and cache ---------- */

/** Called by AuthProvider whenever the logged-in user changes. */
export function setOwner(user) {
  ownerId = user?.id ?? null;
  if (user) writeJson(LAST_USER_KEY, { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status });
  emit();
}

export function getOwner() {
  return ownerId;
}

/** The last user seen on this device, used when the page reloads offline. */
export function getLastUser() {
  return readJson(LAST_USER_KEY, null);
}

/** On log out: forget the cached pages and the remembered user. The queue stays for the next login. */
export function forgetDeviceData(userId) {
  try {
    localStorage.removeItem(CACHE_KEY(userId));
    localStorage.removeItem(LAST_USER_KEY);
  } catch {
    // nothing to clean
  }
}

/* ---------- Queue ---------- */

export function subscribeQueue(listener) {
  listeners.add(listener);
  // Another tab changed the queue.
  const onStorage = (event) => {
    if (ownerId && event.key === QUEUE_KEY(ownerId)) emit();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The current queue (same array until it changes, for useSyncExternalStore). */
export function getQueue() {
  return queueSnapshot;
}

/** Adds one change. `label` is what the user sees, e.g. 'Comment on "Survey"'. */
export function enqueue({ path, method, body, label }) {
  if (!ownerId) return null;
  const item = {
    id: crypto.randomUUID(),
    path,
    method,
    body: body ?? null,
    label,
    occurredAt: new Date().toISOString(), // device time of the action
  };
  writeJson(QUEUE_KEY(ownerId), [...readJson(QUEUE_KEY(ownerId), []), item]);
  emit();
  return item;
}

export function removeFromQueue(itemId) {
  if (!ownerId) return;
  writeJson(
    QUEUE_KEY(ownerId),
    readJson(QUEUE_KEY(ownerId), []).filter((item) => item.id !== itemId)
  );
  emit();
}

/* ---------- Cache of GET answers ---------- */

export function readCache(path) {
  if (!ownerId) return null;
  return readJson(CACHE_KEY(ownerId), {})[path]?.data ?? null;
}

export function writeCache(path, data) {
  if (!ownerId) return;
  const cache = readJson(CACHE_KEY(ownerId), {});
  cache[path] = { data, savedAt: Date.now() };
  // Keep only the newest entries so storage doesn't fill up.
  const newest = Object.entries(cache)
    .sort((a, b) => b[1].savedAt - a[1].savedAt)
    .slice(0, MAX_CACHE_ENTRIES);
  writeJson(CACHE_KEY(ownerId), Object.fromEntries(newest));
}
