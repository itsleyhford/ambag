// frontend/src/services/apiClient.js
// One place for every call to the AMBAG backend.
// - Sends and receives JSON.
// - `credentials: "include"` sends the httpOnly login cookie. The page's
//   JavaScript never sees the token itself, which protects it from XSS.
// - Turns failures into an ApiError with a friendly message the UI can show.
// - Offline mode: GET answers are cached on this device and shown when the
//   connection drops. A change sent with `queue: "label"` is kept in the
//   offline queue instead of failing, and the call answers { queued: true }.
import { enqueue, getOwner, readCache, writeCache } from "./offlineStore.js";

const API_URL = import.meta.env.VITE_API_URL ?? "";

export class ApiError extends Error {
  constructor(message, { status = 0, fields = {} } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status; // 0 means "could not reach the server"
    this.fields = fields; // per-field messages from the server, e.g. { email: "..." }
  }
}

/** Full URL of an API path, e.g. for a download link. */
export function apiUrl(path) {
  return `${API_URL}/api${path}`;
}

/** True when the browser says there is no connection. */
const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * `body` is sent as JSON. `formData` (a FormData with a file) is sent as
 * multipart; the browser sets its Content-Type header itself.
 * `queue`: a short label; if there is no connection, the change is queued.
 * `headers`: extra headers (the sync sends X-Offline-At).
 */
export async function apiRequest(path, { method = "GET", body, formData, queue, headers } = {}) {
  const canQueue = Boolean(queue) && !formData && getOwner() !== null;
  if (canQueue && isOffline()) {
    enqueue({ path, method, body, label: queue });
    return { queued: true };
  }

  let response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method,
      credentials: "include",
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
      body: formData ?? (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    // fetch only throws when the network fails (offline, server down).
    if (canQueue) {
      enqueue({ path, method, body, label: queue });
      return { queued: true };
    }
    if (method === "GET") {
      const cached = readCache(path);
      if (cached) return cached; // last answer saved on this device
    }
    throw new ApiError(
      isOffline()
        ? "You're offline. Check your connection and try again."
        : "We couldn't reach AMBAG. Please try again in a moment."
    );
  }

  if (response.status === 204) return null;

  // The server always answers with JSON, but a proxy error page might not.
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(data?.error || "Something went wrong. Please try again.", {
      status: response.status,
      fields: data?.fields || {},
    });
  }
  if (method === "GET" && path !== "/auth/me") writeCache(path, data);
  return data;
}
