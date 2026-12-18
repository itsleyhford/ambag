// frontend/src/components/SlothLogo.jsx
// The AMBAG sloth, built from 3 stacked image layers cut from the official
// logo: the sloth with the finished pieces, the puzzle piece it is holding,
// and the little sparks.
//
// Interactive version (landing page):
// - Tap / click / Enter / Space: the sloth hugs, lifts the piece and clicks it
//   down, sparks burst, a "+1" flies up and the speech bubble shows a new
//   example of a counted contribution. That is the idea of AMBAG in one tap.
// - Mouse movement: the layers shift a little at different speeds (parallax).
// All motion stops when the device asks for reduced motion (motion.css).
import { useRef, useState } from "react";
import Enso from "./Enso.jsx";
import slothImg from "../assets/logo/logo-sloth.png";
import pieceImg from "../assets/logo/logo-piece.png";
import raysImg from "../assets/logo/logo-rays.png";

// Sample moments the bubble cycles through (made-up demo team).
const MOMENTS = [
  "Tap me. Every piece counts.",
  "Maria claimed “Survey questions.”",
  "Receipt attached. Proof saved.",
  "Juan confirmed Ana's invisible work.",
  "Carlo's share: 30%. Ana's: 70%.",
  "Logged. It can't be erased.",
  "Your teacher sees who did what.",
];

export default function SlothLogo({ interactive = false, className = "" }) {
  const rootRef = useRef(null);
  const [count, setCount] = useState(0);
  const [plusKeys, setPlusKeys] = useState([]);

  const layers = (
    <div
      // A new key on every tap re-creates this box, which restarts the
      // tap animation even if the previous one is still playing.
      key={count}
      className="sloth-logo absolute inset-[20%_19%_22%_21%]"
      data-pop={count > 0}
      ref={rootRef}
    >
      <img src={slothImg} alt="" className="sloth-layer sloth-layer--body" draggable="false" />
      <img src={pieceImg} alt="" className="sloth-layer sloth-layer--piece" draggable="false" />
      <img src={raysImg} alt="" className="sloth-layer sloth-layer--rays" draggable="false" />
    </div>
  );

  const ring = (
    <>
      {/* Cream disc behind the sloth, then the green brush ring */}
      <div className="absolute inset-[16%] rounded-full bg-cream shadow-[inset_0_0_0_1px_rgba(107,79,58,0.08)]" />
      <Enso className="absolute inset-0 h-full w-full" />
    </>
  );

  if (!interactive) {
    return (
      <div className={`relative aspect-square ${className}`} aria-hidden="true">
        {ring}
        {layers}
      </div>
    );
  }

  function handleTap() {
    setCount((n) => n + 1);
    const key = Date.now();
    setPlusKeys((keys) => [...keys.slice(-3), key]);
  }

  function handlePointerMove(event) {
    // Parallax only for a real mouse (phones have no hover).
    if (event.pointerType !== "mouse" || !rootRef.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 2 - 1;
    const y = ((event.clientY - box.top) / box.height) * 2 - 1;
    rootRef.current.style.setProperty("--px", x.toFixed(3));
    rootRef.current.style.setProperty("--py", y.toFixed(3));
  }

  function handlePointerLeave() {
    rootRef.current?.style.setProperty("--px", "0");
    rootRef.current?.style.setProperty("--py", "0");
  }

  const message = MOMENTS[count % MOMENTS.length];

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={handleTap}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="group relative block aspect-square w-full cursor-pointer rounded-full"
        aria-label="Tap the AMBAG sloth to add a contribution"
        aria-describedby="sloth-bubble"
      >
        {ring}
        {layers}
        {/* Fading "+1" pieces, one per tap */}
        {plusKeys.map((key) => (
          <span
            key={key}
            onAnimationEnd={() => setPlusKeys((keys) => keys.filter((k) => k !== key))}
            className="ambag-plus pointer-events-none absolute top-[18%] left-[72%] rounded-full bg-amber px-2.5 py-0.5 font-display text-sm font-bold text-ink shadow-sm"
            aria-hidden="true"
          >
            +1
          </span>
        ))}
      </button>

      {/* Speech bubble: aria-live reads each new message to screen readers */}
      <p
        id="sloth-bubble"
        key={count}
        aria-live="polite"
        className="bubble-in absolute -bottom-1 left-1/2 w-max max-w-[92%] -translate-x-1/2 rounded-2xl border border-sloth/15 bg-surface px-4 py-2 text-center text-sm font-medium text-ink shadow-[0_6px_18px_rgba(107,79,58,0.14)] sm:left-auto sm:right-0 sm:translate-x-0"
      >
        {message}
        {count > 0 && (
          <span className="ml-2 rounded-full bg-mint px-2 py-0.5 text-xs font-semibold text-forest">
            {count} {count === 1 ? "piece" : "pieces"}
          </span>
        )}
      </p>
    </div>
  );
}
