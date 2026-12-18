// frontend/src/components/OfflineBanner.jsx
// Shows a clear bar at the top whenever the connection drops (project rule).
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";

export default function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div role="status" className="sticky top-0 z-50 bg-gold px-4 py-2 text-center text-sm font-semibold text-ink">
      You're offline. Your work is safe; AMBAG will reconnect when you're back online.
    </div>
  );
}
