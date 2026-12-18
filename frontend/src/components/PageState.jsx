// frontend/src/components/PageState.jsx
// The loading, error and empty states every page needs (project rule).
import SlothLogo from "./SlothLogo.jsx";

/** Grey placeholder blocks shaped like the page while it loads. */
export function LoadingState({ label = "Loading your dashboard…" }) {
  return (
    <div role="status" aria-live="polite" className="animate-pulse">
      <span className="sr-only">{label}</span>
      <div className="h-4 w-48 rounded bg-sloth/10" />
      <div className="mt-3 h-10 w-80 rounded-lg bg-sloth/10" />
      <div className="mt-8 grid gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 rounded-2xl bg-sloth/10" />
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="h-80 rounded-2xl bg-sloth/10 lg:col-span-2" />
        <div className="h-80 rounded-2xl bg-sloth/10" />
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center rounded-3xl bg-surface px-8 py-10 text-center shadow-sm">
      <SlothLogo className="w-28" />
      <h2 className="mt-4 font-display text-2xl font-bold">We couldn't load this page.</h2>
      <p className="mt-2 text-ink/85">{message || "Something went wrong. Please try again."}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="press mt-6 rounded-xl bg-forest px-5 py-2.5 font-semibold text-white hover:bg-leaf"
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center rounded-3xl border border-dashed border-sloth/25 bg-surface/70 px-8 py-12 text-center">
      <SlothLogo className="w-32" />
      <h2 className="mt-4 font-display text-2xl font-bold">{title}</h2>
      <div className="mt-2 text-ink/85">{children}</div>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
