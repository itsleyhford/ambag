// frontend/src/pages/HomePage.jsx
// First page after logging in. For now it confirms who is logged in and lets
// them log out. The student home (Fair-Share Meter) and the task board will
// be built here in the next steps.
import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import BrandMark from "../components/BrandMark.jsx";
import SlothLogo from "../components/SlothLogo.jsx";

const ROLE_LABEL = { student: "Student", teacher: "Teacher", admin: "Admin" };

export default function HomePage() {
  const { user, logOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const joinedClass = location.state?.joinedClass;
  const [busy, setBusy] = useState(false);
  const firstName = user.name.split(" ")[0];

  async function handleLogOut() {
    setBusy(true);
    await logOut();
    navigate("/", { replace: true });
  }

  return (
    <div className="paper min-h-dvh">
      <header className="border-b border-sloth/10">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
          <BrandMark />
          <button
            type="button"
            onClick={handleLogOut}
            disabled={busy}
            className="press rounded-xl border border-sloth/15 bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-forest disabled:opacity-70"
          >
            {busy ? "Logging out…" : "Log out"}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <div className="rise-in flex flex-col items-start gap-6 rounded-3xl bg-surface p-6 shadow-sm sm:flex-row sm:items-center sm:p-10">
          <SlothLogo className="w-28 flex-none" />
          <div>
            <p className="inline-flex rounded-full bg-mint px-3 py-1 text-xs font-semibold text-forest">
              {ROLE_LABEL[user.role]}
            </p>
            <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">Hi, {firstName}!</h1>
            <p className="mt-2 text-ink/85">
              You're logged in as <span className="font-semibold">{user.email}</span>.
            </p>
            {joinedClass && (
              <p role="status" className="mt-3 rounded-xl bg-gold px-3 py-2 text-sm font-medium text-ink">
                You joined <span className="font-semibold">{joinedClass}</span>. Your teacher will put you in a group.
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
