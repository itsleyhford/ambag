// frontend/src/components/BrandMark.jsx
// Small logo + "AMBAG" word used in headers. Links home.
import { Link } from "react-router";
import logo from "../assets/logo/logo-full.png";

export default function BrandMark({ tone = "dark" }) {
  const text = tone === "light" ? "text-cream" : "text-sloth";
  return (
    <Link
      to="/"
      viewTransition
      className={`inline-flex items-center gap-2 rounded-lg font-display text-xl font-extrabold tracking-wide ${text}`}
    >
      <span
        className={`grid h-9 w-9 place-items-center rounded-full ${tone === "light" ? "bg-cream" : "bg-surface"} shadow-sm`}
      >
        <img src={logo} alt="" className="w-7" />
      </span>
      AMBAG
    </Link>
  );
}
