// backend/src/utils/requestContext.js
// Per-request values that deep code (like the activity log) needs without
// passing them through every function. Node's AsyncLocalStorage keeps them
// for the whole request, including after every `await`.
import { AsyncLocalStorage } from "node:async_hooks";

const storage = new AsyncLocalStorage();

/** Runs `fn` with `context` available to getRequestContext(). */
export function runWithContext(context, fn) {
  return storage.run(context, fn);
}

/** The current request's context, or {} outside a request (tests, scripts). */
export function getRequestContext() {
  return storage.getStore() ?? {};
}
