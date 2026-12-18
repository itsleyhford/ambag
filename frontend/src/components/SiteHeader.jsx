// frontend/src/components/SiteHeader.jsx
// Top bar for public pages (landing). Same pattern as ELOMS: brand left,
// section links in the middle, Log in / Create account on the right.
import { Link } from "react-router";
import BrandMark from "./BrandMark.jsx";
import { useAuth } from "../hooks/useAuth.js";

export default function SiteHeader() {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-sloth/10 bg-cream/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <BrandMark />
        <nav aria-label="Sections" className="hidden items-center gap-8 text-sm font-medium text-ink md:flex">
          <a href="#how" className="rounded hover:text-forest">
            How it works
          </a>
          <a href="#roles" className="rounded hover:text-forest">
            For classes
          </a>
        </nav>
        <div className="flex items-center gap-2">
          {user ? (
            <Link to="/dashboard" className="press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf">
              Open AMBAG
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                viewTransition
                className="press rounded-xl border border-sloth/15 bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-forest"
              >
                Log in
              </Link>
              <Link
                to="/register"
                viewTransition
                className="press hidden rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf sm:inline-block"
              >
                Create account
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
