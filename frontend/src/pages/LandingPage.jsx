// frontend/src/pages/LandingPage.jsx
// Public welcome page. Layout follows the ELOMS landing (hero, three steps,
// roles, closing call-to-action) but with AMBAG's own identity: paper grain,
// Fraunces headlines, the ensō ring and the tappable sloth.
import { Link } from "react-router";
import SiteHeader from "../components/SiteHeader.jsx";
import SlothLogo from "../components/SlothLogo.jsx";
import { useReveal } from "../hooks/useReveal.js";

const STEPS = [
  {
    title: "Claim it",
    text: "Pick a task from the board and set who shares it. Every task has one owner, and co-owner shares always add up to 100%.",
    icon: (
      <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V12m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.2a6 6 0 0 1-4.6-2.2L4.6 16a1.6 1.6 0 0 1 2.4-2l1 1" />
    ),
  },
  {
    title: "Prove it",
    text: "Attach a work receipt: a file, a link or a note. A task can't be marked Done without one, even when you file it offline.",
    icon: (
      <>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
        <path d="M9 8h6M9 12h6M9 16h3" />
      </>
    ),
  },
  {
    title: "Count it fairly",
    text: "The log can't be edited, peer ratings stay private, and your teacher gets a fairness report. AI only suggests. The teacher decides.",
    icon: (
      <>
        <path d="M12 4v16M5 20h14M12 7l-7 2m7-2 7 2" />
        <path d="M5 9l-3 6a3 3 0 0 0 6 0zM19 9l-3 6a3 3 0 0 0 6 0z" />
      </>
    ),
  },
];

const ROLES = [
  {
    title: "Students",
    text: "Join with a class code, claim tasks, attach proof, rate teammates in private, and see your own fair share.",
  },
  {
    title: "Teachers",
    text: "Set up classes and milestones, see every group's real split, review flags and excuses, and grade with evidence.",
  },
  {
    title: "Admins",
    text: "Approve teacher accounts and keep the school's AMBAG running. They never touch grades.",
  },
];

function StepIcon({ children, accent }) {
  return (
    <span
      className={`relative z-10 grid h-14 w-14 flex-none place-items-center rounded-full border-2 bg-cream ${
        accent ? "border-amber text-sloth" : "border-forest text-forest"
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </span>
  );
}

export default function LandingPage() {
  const stepsRef = useReveal();
  const rolesRef = useReveal();
  const ctaRef = useReveal();

  return (
    <div className="paper min-h-dvh">
      <SiteHeader />

      <main id="main">
        {/* ---------- Hero ---------- */}
        <section className="relative overflow-hidden">
          {/* Big faint background word (approved style) */}
          <p
            aria-hidden="true"
            className="pointer-events-none absolute -top-6 right-[-4%] font-display text-[34vw] leading-none font-extrabold text-sloth opacity-[0.06] select-none md:text-[22vw]"
          >
            Ambag
          </p>

          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pt-8 pb-16 sm:px-8 md:grid-cols-[1.1fr_1fr] md:pt-16 md:pb-24">
            <div className="order-2 md:order-1">
              <p className="rise-in inline-flex items-center gap-2 rounded-full border border-sloth/15 bg-surface/70 px-3 py-1 text-xs font-semibold text-sloth">
                <span className="h-2 w-2 rounded-full bg-leaf" aria-hidden="true" />
                For group projects · Free for students
              </p>
              <h1
                className="rise-in mt-5 font-display text-[2.75rem] leading-[1.02] font-extrabold tracking-tight text-ink sm:text-6xl lg:text-7xl"
                style={{ "--delay": "0.1s" }}
              >
                Every contribution, counted <span className="brush-mark">fairly.</span>
              </h1>
              <p className="rise-in mt-5 max-w-xl text-lg text-ink/85" style={{ "--delay": "0.2s" }}>
                AMBAG records who did what in your group project, with proof, so your teacher can grade
                each member for the work they really did.
              </p>
              <div className="rise-in mt-8 flex flex-wrap gap-3" style={{ "--delay": "0.3s" }}>
                <Link
                  to="/register"
                  viewTransition
                  className="press inline-flex h-12 items-center gap-2 rounded-xl bg-forest px-6 font-semibold text-white shadow-[0_6px_16px_rgba(47,93,58,0.25)] hover:bg-leaf"
                >
                  Create account
                  <span aria-hidden="true">→</span>
                </Link>
                <Link
                  to="/login"
                  viewTransition
                  className="press inline-flex h-12 items-center rounded-xl border-[1.5px] border-forest bg-surface/70 px-6 font-semibold text-forest hover:bg-mint"
                >
                  Log in
                </Link>
              </div>
              <p className="rise-in mt-4 text-sm text-ink/75" style={{ "--delay": "0.4s" }}>
                Students join with a class code from their teacher.
              </p>
            </div>

            <div
              className="rise-in order-1 mx-auto w-full max-w-[22rem] md:order-2 md:max-w-md"
              style={{ "--delay": "0.05s", viewTransitionName: "ambag-logo" }}
            >
              <SlothLogo interactive className="pb-10" />
            </div>
          </div>
        </section>

        {/* ---------- How it works ---------- */}
        <section id="how" className="scroll-mt-20 border-t border-sloth/10">
          <div ref={stepsRef} className="reveal mx-auto max-w-6xl px-5 py-16 sm:px-8 md:py-24">
            <p className="text-sm font-semibold tracking-wide text-leaf uppercase">How it works</p>
            <h2 className="mt-2 max-w-2xl font-display text-3xl font-bold sm:text-4xl">
              From group chat to fair grade, in three moves
            </h2>

            <ol className="relative mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
              {/* Connecting line: across on desktop, down on phones */}
              <span
                aria-hidden="true"
                className="step-line absolute top-7 bottom-7 left-7 w-0.5 bg-forest/40 md:top-7 md:right-[8%] md:bottom-auto md:left-7 md:h-0.5 md:w-auto"
              />
              {STEPS.map((step, index) => (
                <li key={step.title} className="relative flex gap-5 md:flex-col md:gap-4">
                  <StepIcon accent={index === STEPS.length - 1}>{step.icon}</StepIcon>
                  <div>
                    <h3 className="font-display text-xl font-bold">
                      <span className="mr-2 text-sm font-semibold text-leaf">0{index + 1}</span>
                      {step.title}
                    </h3>
                    <p className="mt-2 text-ink/85">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- Roles ---------- */}
        <section id="roles" className="scroll-mt-20 border-t border-sloth/10">
          <div ref={rolesRef} className="reveal mx-auto max-w-6xl px-5 py-16 sm:px-8 md:py-24">
            <h2 className="font-display text-3xl font-bold sm:text-4xl">Built for the whole class</h2>
            <div className="mt-10 grid border-t-2 border-ink md:grid-cols-3">
              {ROLES.map((role, index) => (
                <article
                  key={role.title}
                  className={`py-6 md:px-6 md:first:pl-0 ${index > 0 ? "border-t border-sloth/15 md:border-t-0 md:border-l" : ""}`}
                >
                  <h3 className="text-lg font-semibold text-ink">{role.title}</h3>
                  <p className="mt-2 text-ink/80">{role.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Closing call-to-action ---------- */}
        <section className="px-5 pb-16 sm:px-8">
          <div
            ref={ctaRef}
            className="reveal relative mx-auto flex max-w-6xl flex-col gap-6 overflow-hidden rounded-3xl bg-forest px-7 py-10 text-white md:flex-row md:items-center md:justify-between md:px-12 md:py-14"
          >
            <p
              aria-hidden="true"
              className="pointer-events-none absolute -right-6 -bottom-10 font-display text-[9rem] leading-none font-extrabold text-white opacity-[0.06]"
            >
              Ambag
            </p>
            <h2 className="relative font-display text-3xl font-bold text-white sm:text-4xl">
              Give every member <span className="text-gold">the credit they earned.</span>
            </h2>
            <div className="relative flex flex-wrap gap-3">
              <Link
                to="/register"
                viewTransition
                className="press inline-flex h-12 items-center rounded-xl bg-cream px-6 font-semibold text-forest hover:bg-white"
              >
                Create account
              </Link>
              <a
                href="#how"
                className="press inline-flex h-12 items-center rounded-xl border border-white/40 px-6 font-semibold text-white hover:bg-white/10"
              >
                See how it works
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-sloth/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-sm text-ink/75 sm:flex-row sm:justify-between sm:px-8">
          <p>
            <span className="font-display font-bold text-sloth">AMBAG</span> · “Ambag” means contribution.
          </p>
          <p>Made for fair group work.</p>
        </div>
      </footer>
    </div>
  );
}
