// frontend/src/components/AppShell.jsx
// The layout for every signed-in page: green sidebar on laptops (like the
// approved teacher mockup d1), a top bar with a slide-in menu on small screens.
// The menu items depend on the user's role. Items for pages that are not
// built yet are shown as "Soon" and are not links.
import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import Avatar from "./Avatar.jsx";
import logo from "../assets/logo/logo-full.png";

const ICONS = {
  dashboard: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  board: (
    <>
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="10" y="4" width="5" height="11" rx="1.5" />
      <rect x="17" y="4" width="4" height="7" rx="1.5" />
    </>
  ),
  log: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  shield: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />,
  report: (
    <>
      <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" />
      <path d="M14 3v5h5" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-2.5-5.1" />
    </>
  ),
  flag: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  eye: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
};

const NAV = {
  student: [
    { label: "Dashboard", icon: "dashboard", to: "/dashboard" },
    { label: "Classes", icon: "users", to: "/classes" },
    { label: "Task board", icon: "board", to: "/board" },
    { label: "Contribution log", icon: "log", to: "/log" },
    { label: "Invisible work", icon: "eye", to: "/invisible" },
    { label: "Peer rating", icon: "star", to: "/ratings" },
    { label: "Excuse request", icon: "shield", to: "/excuse" },
    { label: "My results", icon: "report", to: "/results" },
  ],
  teacher: [
    { label: "Dashboard", icon: "dashboard", to: "/dashboard" },
    { label: "Case review", icon: "flag", to: "/cases" },
    { label: "Excuses", icon: "shield", to: "/excuses" },
    { label: "Fairness reports", icon: "report", to: "/reports" },
    { label: "Classes", icon: "users", to: "/classes" },
  ],
  admin: [
    { label: "Dashboard", icon: "dashboard", to: "/dashboard" },
    { label: "Accounts", icon: "users", to: "/accounts" },
  ],
};

const ROLE_LABEL = { student: "Student", teacher: "Teacher", admin: "Admin" };

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 flex-none" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

function SidebarContent({ onNavigate }) {
  const { user, logOut } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function handleLogOut() {
    setBusy(true);
    await logOut();
    navigate("/", { replace: true });
  }

  return (
    <div className="flex h-full flex-col bg-forest px-4 py-6 text-white">
      <div className="flex items-center gap-2.5 px-3">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-cream">
          <img src={logo} alt="" className="w-8" />
        </span>
        <span className="font-display text-2xl font-extrabold tracking-wide">AMBAG</span>
      </div>

      <nav aria-label="Main" className="mt-8 flex-1">
        <ul className="space-y-1">
          {NAV[user.role].map((item) =>
            item.to ? (
              <li key={item.label}>
                <NavLink
                  to={item.to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2.5 font-semibold transition-colors ${
                      isActive ? "bg-white/15 text-white" : "text-white/85 hover:bg-white/10"
                    }`
                  }
                >
                  <Icon name={item.icon} />
                  {item.label}
                </NavLink>
              </li>
            ) : (
              <li key={item.label}>
                <span
                  aria-disabled="true"
                  className="flex cursor-default items-center gap-3 rounded-xl px-3 py-2.5 font-medium text-white/60"
                >
                  <Icon name={item.icon} />
                  {item.label}
                  <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/75">
                    Soon
                  </span>
                </span>
              </li>
            )
          )}
        </ul>
      </nav>

      <div className="border-t border-white/15 pt-4">
        <div className="flex items-center gap-3 px-2">
          <Avatar name={user.name} className="ring-2 ring-white/40" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="text-sm text-white/75">
              {ROLE_LABEL[user.role]} ·{" "}
              <Link to="/change-password" className="underline-offset-2 hover:text-white hover:underline">
                Change password
              </Link>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogOut}
          disabled={busy}
          className="press mt-4 w-full rounded-xl border border-white/25 px-3 py-2 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-70"
        >
          {busy ? "Logging out…" : "Log out"}
        </button>
      </div>
    </div>
  );
}

export default function AppShell({ children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  // Close the phone menu with Escape.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (event) => event.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div className="paper min-h-dvh lg:flex">
      {/* Laptop sidebar: the green column stretches with the page (so it never
          stops halfway down), and its content stays in view while scrolling. */}
      <aside className="hidden w-72 flex-none bg-forest lg:block print:hidden">
        <div className="sticky top-0 h-dvh overflow-y-auto">
          <SidebarContent />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Small screens: top bar + slide-in menu */}
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-sloth/10 bg-cream/90 px-4 backdrop-blur lg:hidden print:hidden">
          <span className="font-display text-xl font-extrabold text-sloth">AMBAG</span>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            aria-controls="app-menu"
            className="rounded-lg border border-sloth/15 bg-surface px-3 py-1.5 text-sm font-semibold text-ink"
          >
            Menu
          </button>
        </div>
        {menuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden" key={location.pathname}>
            <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} className="absolute inset-0 bg-ink/40" />
            <div id="app-menu" className="drawer-in absolute inset-y-0 left-0 w-72 max-w-[85vw]">
              <SidebarContent onNavigate={() => setMenuOpen(false)} />
            </div>
          </div>
        )}
        <main id="main" className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
