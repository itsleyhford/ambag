// frontend/src/components/LoadingScreen.jsx
// Friendly full-page loading state with the sloth.
import SlothLogo from "./SlothLogo.jsx";

export default function LoadingScreen({ message = "Loading AMBAG…" }) {
  return (
    <main className="paper grid min-h-dvh place-items-center px-6" aria-busy="true">
      <div className="flex flex-col items-center gap-4">
        <SlothLogo className="w-40" />
        <p role="status" className="font-medium text-sloth">
          {message}
        </p>
      </div>
    </main>
  );
}
