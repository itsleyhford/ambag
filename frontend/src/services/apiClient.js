// frontend/src/services/apiClient.js
// One place for every call to the AMBAG backend.
// - Sends and receives JSON.
// - `credentials: "include"` sends the httpOnly login cookie. The page's
//   JavaScript never sees the token itself, which protects it from XSS.
// - Turns failures into an ApiError with a friendly message the UI can show.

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

/**
 * `body` is sent as JSON. `formData` (a FormData with a file) is sent as
 * multipart; the browser sets its Content-Type header itself.
 */
export async function apiRequest(path, { method = "GET", body, formData } = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method,
      credentials: "include",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: formData ?? (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    // fetch only throws when the network fails (offline, server down).
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    throw new ApiError(
      offline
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
  return data;
}
