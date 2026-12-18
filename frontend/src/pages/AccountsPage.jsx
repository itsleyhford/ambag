// frontend/src/pages/AccountsPage.jsx
// Admin: every account in one list (laptop layout, mockup s13).
// - Search by name or email, filter by role and status, 20 per page.
// - Approve or decline pending teachers, deactivate or reactivate accounts.
// - Reset a password: the server makes a one-time temporary password that is
//   shown here ONCE; the person must choose a new one at their next login.
// - History: the admin log, for everyone or for one account.
// Every change is checked again on the server and written to admin_log.
// Admins never see grades, ratings or group work.
import { useEffect, useState } from "react";
import { useAuth } from "../hooks/useAuth.js";
import { useApi } from "../hooks/useApi.js";
import { getAdminLog, resetAccountPassword, searchAccounts, setAccountStatus } from "../services/dashboardService.js";
import { ADMIN_ACTION_TEXT, formatTimestamp } from "../services/format.js";
import AppShell from "../components/AppShell.jsx";
import Avatar from "../components/Avatar.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const PRIMARY = "press rounded-xl bg-forest px-3.5 py-2 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60";
const SECONDARY =
  "press rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3.5 py-2 text-sm font-semibold text-ink hover:border-leaf disabled:opacity-60";
const DANGER =
  "press rounded-xl border-[1.5px] border-danger bg-surface px-3.5 py-2 text-sm font-semibold text-danger hover:bg-[#F9E3E1] disabled:opacity-60";
const SELECT = "h-11 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 text-sm font-semibold text-ink focus:border-forest";

const STATUS_PILL = {
  active: { text: "Active", tone: "bg-mint text-forest" },
  pending: { text: "Waiting for approval", tone: "bg-gold text-ink" },
  deactivated: { text: "Deactivated", tone: "bg-[#F9E3E1] text-danger" },
};
const ROLE_TEXT = { student: "Student", teacher: "Teacher", admin: "Admin" };

/** Waits until typing stops, so search doesn't call the server on every key. */
function useDebounced(value, ms) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

/* ---------- One account row ---------- */

function AccountRow({ account, isMe, onChanged, onHistory, onTempPassword }) {
  const [confirming, setConfirming] = useState(null); // "deactivate" | "reset" | null
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const pill = STATUS_PILL[account.status];
  const locked = isMe || account.role === "admin";

  async function run(action, after) {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      setConfirming(null);
      onChanged(after?.(result)); // after() may return a message to show
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const setStatus = (status, text) => run(() => setAccountStatus(account.id, status), () => text);

  return (
    <li className="px-5 py-4">
      <div className="grid items-center gap-x-4 gap-y-2 lg:grid-cols-[minmax(0,2.2fr)_6rem_10.5rem_8.5rem_minmax(0,2.4fr)]">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={account.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-semibold">
              {account.name}
              {isMe && <span className="ml-2 text-sm font-normal text-ink/70">(you)</span>}
            </p>
            <p className="truncate text-sm text-ink/75">{account.email}</p>
          </div>
        </div>
        <p className="text-sm">{ROLE_TEXT[account.role]}</p>
        <p>
          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${pill.tone}`}>{pill.text}</span>
          {account.mustChangePassword && <span className="mt-1 block text-xs text-ink/70">Must set a new password</span>}
        </p>
        <p className="text-sm text-ink/75">{account.lastLogin ? formatTimestamp(account.lastLogin) : "Never logged in"}</p>

        <div className="flex flex-wrap justify-start gap-2 lg:justify-end">
          {locked ? (
            <p className="text-sm text-ink/60">{isMe ? "Your own account" : "Admin accounts can't be changed here"}</p>
          ) : confirming === "deactivate" ? (
            <>
              <p className="w-full text-sm text-ink lg:text-right">
                {account.name} won't be able to log in until reactivated.
              </p>
              <button type="button" disabled={busy} onClick={() => setStatus("deactivated", `${account.name} was deactivated.`)} className={DANGER}>
                Yes, deactivate
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirming(null)} className={SECONDARY}>
                Cancel
              </button>
            </>
          ) : confirming === "reset" ? (
            <>
              <p className="w-full text-sm text-ink lg:text-right">
                Their current password stops working right away.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => resetAccountPassword(account.id), (result) => onTempPassword(account, result.temporaryPassword))}
                className={PRIMARY}
              >
                Yes, reset
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirming(null)} className={SECONDARY}>
                Cancel
              </button>
            </>
          ) : (
            <>
              {account.status === "pending" && (
                <>
                  <button type="button" disabled={busy} onClick={() => setStatus("active", `${account.name} can now log in.`)} className={PRIMARY}>
                    Approve
                  </button>
                  <button type="button" disabled={busy} onClick={() => setStatus("deactivated", `${account.name}'s sign-up was declined.`)} className={DANGER}>
                    Decline
                  </button>
                </>
              )}
              {account.status === "active" && (
                <button type="button" disabled={busy} onClick={() => setConfirming("deactivate")} className={DANGER}>
                  Deactivate
                </button>
              )}
              {account.status === "deactivated" && (
                <button type="button" disabled={busy} onClick={() => setStatus("active", `${account.name} was reactivated.`)} className={PRIMARY}>
                  Reactivate
                </button>
              )}
              {account.status !== "pending" && (
                <button type="button" disabled={busy} onClick={() => setConfirming("reset")} className={SECONDARY}>
                  Reset password
                </button>
              )}
              <button type="button" onClick={() => onHistory(account)} className="rounded-lg px-2 py-2 text-sm font-semibold text-leaf hover:text-forest">
                History
              </button>
            </>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger lg:text-right">
          {error}
        </p>
      )}
    </li>
  );
}

/* ---------- Temporary password box (shown once) ---------- */

function TempPasswordBox({ account, password, onClose }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setCopied(false); // clipboard blocked: the admin can still select the text
    }
  }

  return (
    <section role="status" aria-labelledby="temp-title" className="mt-6 rounded-3xl border-2 border-forest bg-mint/60 p-6">
      <h2 id="temp-title" className="text-lg font-semibold text-forest">
        Temporary password for {account.name}
      </h2>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <code className="rounded-xl bg-surface px-4 py-2 font-mono text-xl tracking-wider text-ink ring-1 ring-[#EADFCB] select-all">{password}</code>
        <button type="button" onClick={copy} className={PRIMARY}>
          {copied ? "Copied" : "Copy"}
        </button>
        <button type="button" onClick={onClose} className={SECONDARY}>
          Done
        </button>
      </div>
      <p className="mt-3 max-w-2xl text-sm text-ink/85">
        This is shown only once and isn't saved anywhere. Give it to {account.name} in person or by a private message.
        At their next login they must choose their own password.
      </p>
    </section>
  );
}

/* ---------- History (admin log) ---------- */

function History({ account, onShowAll }) {
  const { data, error, loading, reload } = useApi(() => getAdminLog(account?.id), `admin-log:${account?.id ?? "all"}`);

  return (
    <section aria-labelledby="history-title" className="mt-6 rounded-3xl border border-[#EADFCB] bg-surface p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="history-title" className="text-lg font-semibold">
          {account ? `History of ${account.name}` : "Recent admin actions"}
        </h2>
        <div className="flex items-center gap-3">
          <p className="text-sm text-ink/70">Kept for good. Entries can't be edited or deleted.</p>
          {account && (
            <button type="button" onClick={onShowAll} className="text-sm font-semibold text-leaf hover:text-forest">
              Show everyone
            </button>
          )}
        </div>
      </div>
      {loading && !data ? (
        <p className="mt-4 text-ink/75" role="status">
          Loading the history…
        </p>
      ) : error && !data ? (
        <p className="mt-4 text-danger" role="alert">
          {error.message}{" "}
          <button type="button" onClick={reload} className="font-semibold underline">
            Try again
          </button>
        </p>
      ) : data.entries.length === 0 ? (
        <p className="mt-4 text-ink/80">{account ? "No admin actions on this account yet." : "No account changes yet."}</p>
      ) : (
        <ul className="mt-4 divide-y divide-[#EADFCB]">
          {data.entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
              <p>
                <span className="font-semibold">{entry.adminName}</span> {ADMIN_ACTION_TEXT[entry.action] ?? entry.action}{" "}
                <span className="font-semibold">{entry.targetName}</span>
              </p>
              <p className="text-sm text-ink/70">{formatTimestamp(entry.at)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------- Page ---------- */

function Accounts() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState(null);
  const [historyOf, setHistoryOf] = useState(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [temp, setTemp] = useState(null); // { account, password }
  const q = useDebounced(search.trim(), 300);

  const filters = { q, role, status, page };
  const { data, error, loading, reload } = useApi(() => searchAccounts(filters), `accounts:${q}|${role}|${status}|${page}`);

  function changed(text) {
    if (text) setNotice(text);
    reload();
    setHistoryVersion((n) => n + 1);
  }

  const first = data ? (data.page - 1) * data.pageSize + 1 : 0;
  const last = data ? first + data.users.length - 1 : 0;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <p className="text-sm font-medium text-sloth/90">Admin</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">Accounts</h1>
      <p className="mt-2 max-w-2xl text-ink/80">
        Find any account, approve teachers, deactivate or reactivate, and reset forgotten passwords. Every change is kept in the admin log.
      </p>

      <div role="search" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="flex min-w-64 flex-1 flex-col gap-1.5 text-sm font-semibold">
          Search
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1); // a new search starts again at page 1
            }}
            placeholder="Name or email"
            maxLength={100}
            className="h-11 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3.5 text-base font-normal text-ink placeholder:text-[#A8978A] focus:border-forest"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Role
          <select
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            className={SELECT}
          >
            <option value="">All roles</option>
            <option value="student">Students</option>
            <option value="teacher">Teachers</option>
            <option value="admin">Admins</option>
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Status
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className={SELECT}
          >
            <option value="">Any status</option>
            <option value="pending">Waiting for approval</option>
            <option value="active">Active</option>
            <option value="deactivated">Deactivated</option>
          </select>
        </label>
      </div>

      {notice && (
        <p role="status" className="mt-4 rounded-xl bg-mint px-4 py-2 text-sm font-medium text-forest">
          {notice}
        </p>
      )}
      {temp && <TempPasswordBox account={temp.account} password={temp.password} onClose={() => setTemp(null)} />}

      <section aria-label="Accounts" className="mt-6 overflow-hidden rounded-3xl border border-[#EADFCB] bg-surface">
        <div className="hidden gap-x-4 border-b border-[#EADFCB] px-5 py-3 text-xs font-semibold tracking-wide text-ink/70 uppercase lg:grid lg:grid-cols-[minmax(0,2.2fr)_6rem_10.5rem_8.5rem_minmax(0,2.4fr)]">
          <span>Person</span>
          <span>Role</span>
          <span>Status</span>
          <span>Last login</span>
          <span className="text-right">Actions</span>
        </div>
        {loading && !data ? (
          <LoadingState label="Loading accounts…" />
        ) : error && !data ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : data.users.length === 0 ? (
          <div className="p-6">
            <EmptyState title="No accounts found">Try another name or email, or clear the filters.</EmptyState>
          </div>
        ) : (
          <ul className={`divide-y divide-[#EADFCB] ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            {data.users.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                isMe={account.id === user.id}
                onChanged={changed}
                onHistory={setHistoryOf}
                onTempPassword={(a, password) => {
                  setNotice(null);
                  setTemp({ account: a, password });
                }}
              />
            ))}
          </ul>
        )}
      </section>

      {data && data.total > 0 && (
        <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-ink/75">
            Showing {first}–{last} of {data.total}
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} className={SECONDARY}>
              Previous
            </button>
            <button type="button" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)} className={SECONDARY}>
              Next
            </button>
          </div>
        </nav>
      )}

      <History key={`${historyOf?.id ?? "all"}:${historyVersion}`} account={historyOf} onShowAll={() => setHistoryOf(null)} />
    </>
  );
}

export default function AccountsPage() {
  const { user } = useAuth();
  return <AppShell>{user.role === "admin" ? <Accounts /> : <EmptyState title="For admins">Admins manage accounts here.</EmptyState>}</AppShell>;
}
