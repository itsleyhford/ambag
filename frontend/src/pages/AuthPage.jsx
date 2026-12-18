// frontend/src/pages/AuthPage.jsx
// Log in (/login) and Create account (/register) share this one page, so the
// switch between them can animate instead of jumping to a new screen:
//
// - Laptop: a card with a green panel. The panel slides from one side to the
//   other and the forms fade across (same pattern as ELOMS, AMBAG style).
// - Phone: the sloth header stays and the form underneath changes (like the
//   approved mockups s02 and s03).
//
// Both forms check input here for quick feedback, but the server checks
// everything again (the browser can never be trusted).
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { useAuth } from "../hooks/useAuth.js";
import BrandMark from "../components/BrandMark.jsx";
import SlothLogo from "../components/SlothLogo.jsx";
import TextField, { InfoIcon } from "../components/TextField.jsx";
import LoadingScreen from "../components/LoadingScreen.jsx";
import logo from "../assets/logo/logo-full.png";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthPage() {
  const location = useLocation();
  const { user, status } = useAuth();
  // Where to go after a successful log in / sign up. Set by the forms in the
  // same update as the login, so the redirect below carries their message.
  const [redirect, setRedirect] = useState(null);
  const mode = location.pathname === "/register" ? "register" : "login";
  const isLogin = mode === "login";

  if (status === "loading") return <LoadingScreen />;
  // Logged in (just now, or already before)? Leave the forms.
  if (user) return <Navigate to={redirect?.to ?? "/dashboard"} state={redirect?.state} replace />;

  return (
    <div className="paper flex min-h-dvh flex-col">
      {/* Laptop header */}
      <header className="hidden md:block">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-8">
          <BrandMark />
        </div>
      </header>

      {/* Phone header: back button + logo on a warm gradient (mockup s02) */}
      <div className="relative overflow-hidden md:hidden">
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_20%,#F8E6C2_0,#F1D9A8_55%,#E9C98E_100%)]" aria-hidden="true" />
        <p aria-hidden="true" className="pointer-events-none absolute top-16 -left-2 font-display text-[8rem] leading-none font-extrabold text-sloth opacity-[0.09]">
          Ambag
        </p>
        <div className="relative px-5 pt-4">
          <Link
            to="/"
            viewTransition
            aria-label="Back to the welcome page"
            className="grid h-10 w-10 place-items-center rounded-xl border border-[#EADFCB] bg-surface text-ink"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
        </div>
        <div className="relative flex justify-center pt-1 pb-10">
          <div
            className="grid h-40 w-40 place-items-center rounded-full bg-cream shadow-[0_6px_18px_rgba(107,79,58,0.12)]"
            style={{ viewTransitionName: "ambag-logo" }}
          >
            <img src={logo} alt="" className="w-32" />
          </div>
        </div>
      </div>

      <main className="relative -mt-6 flex flex-1 flex-col md:mt-0 md:flex-row md:flex-1 md:items-center md:justify-center md:px-8 md:py-10">
        <div className="relative flex flex-1 flex-col rounded-t-[28px] bg-surface shadow-[0_-6px_20px_rgba(107,79,58,0.08)] md:grid md:h-[min(46rem,calc(100dvh-7rem))] md:min-h-[40rem] md:flex-none md:w-full md:max-w-5xl md:grid-cols-2 md:overflow-hidden md:rounded-[28px] md:shadow-[0_24px_60px_rgba(59,42,30,0.14)]">
          {/* A new key after a teacher signs up refreshes the form with
              their email and the "waiting for approval" note. */}
          <LoginForm key={location.state?.notice ? location.key : "login"} active={isLogin} onSuccess={setRedirect} />
          <RegisterForm active={!isLogin} onSuccess={setRedirect} />
          <SidePanel isLogin={isLogin} />
        </div>
      </main>
    </div>
  );
}

/* ---------- The sliding green panel (laptop only) ---------- */
function SidePanel({ isLogin }) {
  return (
    <aside
      className="auth-panel absolute inset-y-0 left-0 z-10 hidden w-1/2 overflow-hidden bg-forest text-white md:flex md:flex-col md:p-12"
      data-side={isLogin ? "left" : "right"}
      aria-label="About AMBAG"
    >
      {/* soft light + faint word for depth */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_60%_at_15%_100%,rgba(242,169,59,0.18),transparent_60%)]" aria-hidden="true" />
      <p aria-hidden="true" className="pointer-events-none absolute -right-8 -bottom-12 font-display text-[10rem] leading-none font-extrabold opacity-[0.06]">
        Ambag
      </p>

      <div className="relative mx-auto w-48" style={{ viewTransitionName: "ambag-logo" }}>
        <SlothLogo />
      </div>

      <div className="relative mt-8 grid">
        <PanelCopy
          active={isLogin}
          title={
            <>
              New here? Start on <span className="text-gold">fair ground.</span>
            </>
          }
          text="Create an account, join your class with the code from your teacher, and every piece of work you do gets counted."
          linkTo="/register"
          linkText="Create account"
        />
        <PanelCopy
          active={!isLogin}
          title={
            <>
              Already in a group? <span className="text-gold">Welcome back.</span>
            </>
          }
          text="Log in to claim tasks, attach your proof, and see your group's progress."
          linkTo="/login"
          linkText="Log in"
        />
      </div>

      <ul className="relative mt-auto space-y-2 text-sm text-white/80">
        <li className="flex items-center gap-2">
          <CheckIcon /> Proof for every task
        </li>
        <li className="flex items-center gap-2">
          <CheckIcon /> Your teacher sees the real split
        </li>
      </ul>
    </aside>
  );
}

function PanelCopy({ active, title, text, linkTo, linkText }) {
  return (
    <div className="panel-copy [grid-area:1/1]" data-active={active} inert={!active}>
      <h2 className="font-display text-4xl leading-tight font-bold text-white">{title}</h2>
      <p className="mt-4 max-w-sm text-white/85">{text}</p>
      <Link
        to={linkTo}
        className="press mt-6 inline-flex h-11 items-center rounded-full bg-cream px-6 font-semibold text-forest hover:bg-white"
      >
        {linkText}
      </Link>
    </div>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 text-gold" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12 5 5 9-10" />
    </svg>
  );
}

/* ---------- Shared pieces for both forms ---------- */

// Phone: only the active form is shown. Laptop: both stay on the card (one in
// each half) and the inactive one fades out under the panel.
function FormShell({ active, side, title, subtitle, children }) {
  return (
    <section
      className={`auth-form flex-col px-6 pt-10 pb-10 sm:px-10 md:absolute md:inset-y-0 md:flex md:w-1/2 md:justify-center-safe md:overflow-y-auto md:px-14 md:py-10 ${
        side === "right" ? "md:right-0" : "md:left-0"
      } ${active ? "flex" : "hidden"}`}
      style={{ "--away": side === "right" ? "32px" : "-32px" }}
      data-active={active}
      inert={!active}
      aria-hidden={!active}
    >
      <h1 className="font-display text-4xl font-extrabold tracking-tight">{title}</h1>
      <p className="mt-1 text-sloth/90">{subtitle}</p>
      {children}
    </section>
  );
}

function FormAlert({ message, tone = "error" }) {
  if (!message) return null;
  const styles = tone === "error" ? "bg-[#F9E3E1] text-danger shake" : "bg-mint text-forest";
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-2 rounded-xl px-3.5 py-3 text-sm font-medium ${styles}`}>
      <InfoIcon className="mt-0.5 h-4 w-4 flex-none" />
      <span>{message}</span>
    </div>
  );
}

function SubmitButton({ busy, children, busyText }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="press mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest font-semibold text-white shadow-[0_6px_16px_rgba(47,93,58,0.22)] hover:bg-leaf disabled:cursor-wait disabled:opacity-80"
    >
      {busy ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
          {busyText}
        </>
      ) : (
        <>
          {children}
          <span aria-hidden="true">→</span>
        </>
      )}
    </button>
  );
}

const mailIcon = (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m4 7 8 6 8-6" />
  </svg>
);
const lockIcon = (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

/* ---------- Log in ---------- */
function LoginForm({ active, onSuccess }) {
  const { logIn, startSession } = useAuth();
  const location = useLocation();
  const notice = location.state?.notice;

  const [email, setEmail] = useState(location.state?.email ?? "");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const found = {};
    if (!email.trim()) found.email = "Enter your email.";
    else if (!EMAIL_PATTERN.test(email.trim())) found.email = "Enter a valid email, like name@school.edu.";
    if (!password) found.password = "Enter your password.";
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const data = await logIn({ email, password });
      onSuccess({ to: location.state?.from ?? "/dashboard" });
      startSession(data.user);
    } catch (error) {
      setErrors(error.fields ?? {});
      setFormError(error.message);
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormShell active={active} side="right" title="Welcome back." subtitle="Log in to see your group's tasks.">
      <form onSubmit={handleSubmit} noValidate className="mt-7 flex flex-col gap-4">
        <FormAlert message={notice} tone="info" />
        <FormAlert key={formError + busy} message={formError} />
        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="name@school.edu"
          icon={mailIcon}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <TextField
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder="Your password"
          icon={lockIcon}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <SubmitButton busy={busy} busyText="Logging in…">
          Log in
        </SubmitButton>
        <p className="text-center text-sm">
          New to AMBAG?{" "}
          <Link to="/register" className="font-semibold text-leaf underline-offset-4 hover:text-forest hover:underline">
            Create account
          </Link>
        </p>
      </form>
    </FormShell>
  );
}

/* ---------- Create account ---------- */
function RegisterForm({ active, onSuccess }) {
  const { register, startSession } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    role: "student",
    name: "",
    email: "",
    password: "",
    classCode: "",
    agreed: false,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const isStudent = form.role === "student";

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  // Same rules as backend/src/utils/schemas.js (the server checks again).
  function validate() {
    const found = {};
    if (form.name.trim().length < 2) found.name = "Enter your full name.";
    if (!form.email.trim()) found.email = "Enter your email.";
    else if (!EMAIL_PATTERN.test(form.email.trim())) found.email = "Enter a valid email, like name@school.edu.";
    if (form.password.length < 8 || !/\d/.test(form.password) || !/\p{L}/u.test(form.password)) {
      found.password = "Use at least 8 characters with a number.";
    }
    if (isStudent && form.classCode && !/^[A-Za-z0-9]{8}$/.test(form.classCode.trim())) {
      found.classCode = "Class codes are 8 letters or numbers.";
    }
    if (!form.agreed) found.agreed = "Please tick this box to continue.";
    return found;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const data = await register({
        role: form.role,
        name: form.name,
        email: form.email,
        password: form.password,
        classCode: isStudent ? form.classCode : "",
        agreed: form.agreed,
      });
      if (data.user.status === "active") {
        onSuccess({ to: "/dashboard", state: { joinedClass: data.className } });
        startSession(data.user);
      } else {
        // Teacher: account waits for an admin, so go to Log in with a note.
        navigate("/login", { state: { notice: data.message, email: data.user.email } });
      }
    } catch (error) {
      setErrors(error.fields ?? {});
      setFormError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormShell active={active} side="left" title="Create account" subtitle="Takes about a minute.">
      <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-3.5">
        <FormAlert key={formError + busy} message={formError} />

        {/* Role: two radio buttons styled as a segmented control */}
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-ink">I am a</legend>
          <div className="relative grid grid-cols-2 rounded-xl bg-[#F3EADA] p-1">
            {/* sliding white pill behind the chosen option */}
            <span
              aria-hidden="true"
              className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-surface shadow-[0_1px_2px_rgba(59,42,30,0.12)] transition-transform duration-300 ease-out ${
                isStudent ? "translate-x-0" : "translate-x-full"
              }`}
            />
            {[
              { value: "student", label: "Student" },
              { value: "teacher", label: "Teacher" },
            ].map((option) => (
              <label
                key={option.value}
                className={`relative z-10 flex h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-forest ${
                  form.role === option.value ? "text-forest" : "text-sloth/80"
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  checked={form.role === option.value}
                  onChange={() => update("role", option.value)}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
          {!isStudent && (
            <p className="mt-1.5 text-xs text-sloth/90">Teacher accounts are approved by an admin before the first log in.</p>
          )}
        </fieldset>

        <TextField
          label="Full name"
          name="name"
          autoComplete="name"
          placeholder="Maria Santos"
          value={form.name}
          onChange={(e) => update("name", e.target.value)}
          error={errors.name}
        />
        <TextField
          label="School email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="name@school.edu"
          value={form.email}
          onChange={(e) => update("email", e.target.value)}
          error={errors.email}
        />
        <TextField
          label="Password"
          type="password"
          name="new-password"
          autoComplete="new-password"
          placeholder="8+ characters with a number"
          value={form.password}
          onChange={(e) => update("password", e.target.value)}
          error={errors.password}
        />
        {isStudent && (
          <TextField
            label="Class code"
            optional
            name="classCode"
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="e.g. AMBAG03A"
            maxLength={8}
            help="Ask your teacher for the code. You can also add it later."
            inputClassName="font-semibold tracking-[0.2em] uppercase"
            value={form.classCode}
            onChange={(e) => update("classCode", e.target.value)}
            error={errors.classCode}
          />
        )}

        <div>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={form.agreed}
              onChange={(e) => update("agreed", e.target.checked)}
              aria-invalid={errors.agreed ? "true" : undefined}
              aria-describedby={errors.agreed ? "agreed-error" : undefined}
              className="mt-0.5 h-5 w-5 flex-none accent-forest"
            />
            <span>I understand my activity and check-ins are saved and visible to my teacher.</span>
          </label>
          {errors.agreed && (
            <p id="agreed-error" className="mt-1 flex items-center gap-1.5 text-xs font-medium text-danger">
              <InfoIcon className="h-3.5 w-3.5" />
              {errors.agreed}
            </p>
          )}
        </div>

        <SubmitButton busy={busy} busyText="Creating account…">
          Create account
        </SubmitButton>
        <p className="text-center text-sm">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-leaf underline-offset-4 hover:text-forest hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </FormShell>
  );
}
