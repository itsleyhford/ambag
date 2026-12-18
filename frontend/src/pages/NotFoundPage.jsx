// frontend/src/pages/NotFoundPage.jsx
import { Link } from "react-router";
import SlothLogo from "../components/SlothLogo.jsx";

export default function NotFoundPage() {
  return (
    <main id="main" className="paper grid min-h-dvh place-items-center px-6 text-center">
      <div className="flex flex-col items-center">
        <SlothLogo className="w-36" />
        <h1 className="mt-4 font-display text-3xl font-extrabold">This page went missing.</h1>
        <p className="mt-2 text-ink/85">Even sloths take a wrong turn sometimes.</p>
        <Link to="/" className="press mt-6 rounded-xl bg-forest px-6 py-3 font-semibold text-white hover:bg-leaf">
          Back to AMBAG
        </Link>
      </div>
    </main>
  );
}
