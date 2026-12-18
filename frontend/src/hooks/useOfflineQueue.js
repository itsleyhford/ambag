// frontend/src/hooks/useOfflineQueue.js
// The changes waiting in the offline queue (re-renders when it changes).
import { useSyncExternalStore } from "react";
import { getQueue, subscribeQueue } from "../services/offlineStore.js";

export function useOfflineQueue() {
  return useSyncExternalStore(subscribeQueue, getQueue, getQueue);
}
