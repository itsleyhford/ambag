// frontend/src/components/Enso.jsx
// The hand-painted green brush ring (ensō) from the approved welcome design.
// It "paints itself" once when it appears (see .enso-stroke in motion.css).
// pathLength="1" lets the CSS draw it with stroke-dashoffset 1 -> 0.
import { useId } from "react";

export default function Enso({ className = "" }) {
  // Unique ids, in case two rings are on the same page.
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 300 300" className={className} aria-hidden="true" focusable="false">
      <defs>
        <filter id={`rough-${id}`} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="9" />
        </filter>
      </defs>
      <g filter={`url(#rough-${id})`} fill="none" strokeLinecap="round">
        <path
          className="enso-stroke"
          pathLength="1"
          d="M206 58 C150 22 66 44 46 120 C28 190 82 256 156 256 C226 256 270 196 256 132 C248 98 232 80 214 70"
          stroke="var(--color-forest)"
          strokeWidth="18"
        />
        <path
          className="enso-stroke enso-stroke--thin"
          pathLength="1"
          d="M200 64 C150 34 76 54 58 122 C42 186 90 244 156 244 C220 244 258 192 246 134"
          stroke="var(--color-leaf)"
          strokeWidth="5"
          opacity=".5"
        />
      </g>
    </svg>
  );
}
