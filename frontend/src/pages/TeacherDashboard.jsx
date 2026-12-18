// frontend/src/pages/TeacherDashboard.jsx
// The teacher's class dashboard (approved laptop mockup d1): class numbers,
// every group's progress and contribution split, open flags, and the
// excuses waiting for a decision. Only the class's own teacher gets this
// data (checked on the server).
import { useState } from "react";
import { Link } from "react-router";
import { useApi } from "../hooks/useApi.js";
import { getTeacherDashboard } from "../services/dashboardService.js";
import { firstName, formatDay, formatTimestamp } from "../services/format.js";
import StatCard from "../components/StatCard.jsx";
import ProgressBar from "../components/ProgressBar.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/PageState.jsx";

const FLAG_LABEL = {
  inactive: "Inactive",
  missed_deadline: "Missed deadline",
  no_claims: "No claims",
  imbalance: "Imbalance",
};

const REASON_LABEL = {
  illness: "Illness",
  power_outage: "Power outage",
  no_internet: "No internet",
  family_emergency: "Family emergency",
  other: "Other",
};

// Segment colors for the contribution split (theme colors only).
const SPLIT_COLORS = ["bg-forest", "bg-amber", "bg-sloth", "bg-leaf", "bg-gold", "bg-ink"];

/** Groups flags like "Inactive ×3: Ana" so the table stays short. */
function summarizeFlags(flags) {
  const map = new Map();
  for (const f of flags) {
    const key = `${f.type}|${f.userName}`;
    map.set(key, { type: f.type, userName: f.userName, count: (map.get(key)?.count ?? 0) + 1 });
  }
  return [...map.values()];
}

export default function TeacherDashboard() {
  const [classId, setClassId] = useState(null);
  const { data, error, loading, reload } = useApi(() => getTeacherDashboard(classId), `teacher:${classId}`);

  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;

  if (!data.current) {
    return (
      <>
        <h1 className="font-display text-4xl font-extrabold">Class dashboard</h1>
        <div className="mt-10">
          <EmptyState
            title="No classes yet"
            action={
              <Link to="/classes" className="press rounded-xl bg-forest px-5 py-2.5 font-semibold text-white hover:bg-leaf">
                Create a class
              </Link>
            }
          >
            Create a class to get a join code for your students.
          </EmptyState>
        </div>
      </>
    );
  }

  const { class: cls, stats, groups, attention } = data.current;
  const flagDetail = Object.entries(stats.flagCounts)
    .map(([type, n]) => `${n} ${FLAG_LABEL[type].toLowerCase()}`)
    .join(" · ");

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-sloth/90">
            {cls.name} · Join code <span className="font-semibold tracking-wider text-ink">{cls.code}</span>
          </p>
          <h1 className="mt-1 font-display text-4xl font-extrabold sm:text-5xl">Class dashboard</h1>
        </div>
        {data.classes.length > 1 && (
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            Class
            <select
              value={cls.id}
              onChange={(e) => setClassId(Number(e.target.value))}
              className="h-11 rounded-xl border-[1.5px] border-[#EADFCB] bg-surface px-3 font-medium"
            >
              {data.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-[#F9E3E1] px-4 py-2 text-sm font-medium text-danger">
          {error.message}
        </p>
      )}

      {/* ---------- Numbers ---------- */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Groups" value={stats.groups} detail={`${stats.students} students`} />
        <StatCard label="Class progress" value={`${stats.progress}%`}>
          <ProgressBar className="mt-3" value={stats.progress} label="Class progress" />
        </StatCard>
        <StatCard
          label="Open flags"
          value={stats.openFlags}
          detail={flagDetail || "Nothing flagged"}
          tone={stats.openFlags > 0 ? "warm" : "default"}
        />
        <StatCard
          label="Pending excuses"
          value={stats.pendingExcuses}
          detail={stats.oldestExcuseAt ? `Oldest filed ${formatDay(stats.oldestExcuseAt)}` : "None waiting"}
        />
      </div>

      <div className="mt-6 grid gap-6 2xl:grid-cols-[1fr_22rem]">
        {/* ---------- Groups table ---------- */}
        <section aria-labelledby="groups-title" className="overflow-hidden rounded-3xl border border-[#EADFCB] bg-surface">
          <div className="flex items-center justify-between px-6 pt-6">
            <h2 id="groups-title" className="text-lg font-semibold">
              Groups
            </h2>
            <p className="text-sm text-ink/70">Sorted by open flags</p>
          </div>
          {groups.length === 0 ? (
            <p className="px-6 py-8 text-ink/80">No groups in this class yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[52rem] text-left">
                <thead>
                  <tr className="border-y border-[#EADFCB] text-sm text-sloth/90">
                    <th scope="col" className="px-6 py-3 font-semibold">Group</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Progress</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Contribution split</th>
                    <th scope="col" className="px-6 py-3 font-semibold">Flags</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADFCB]">
                  {groups.map((group) => (
                    <tr key={group.id} className="align-top transition-colors hover:bg-cream/60">
                      <td className="px-6 py-4">
                        <p className="font-semibold whitespace-nowrap">{group.name}</p>
                        <p className="text-sm whitespace-nowrap text-ink/70">
                          {group.memberCount} {group.memberCount === 1 ? "member" : "members"}
                        </p>
                      </td>
                      <td className="w-36 px-4 py-4">
                        <ProgressBar value={group.progress} label={`${group.name} progress`} className="mt-1.5" />
                        <p className="mt-1.5 text-sm text-ink/75">{group.progress}%</p>
                      </td>
                      <td className="w-64 px-4 py-4">
                        <SplitBar group={group} />
                      </td>
                      <td className="min-w-[14rem] px-6 py-4">
                        <div className="flex flex-wrap gap-1.5">
                          {group.flags.length === 0 && group.pendingExcuses === 0 && (
                            <span className="rounded-full bg-mint px-2.5 py-1 text-xs font-semibold text-forest">No flags</span>
                          )}
                          {summarizeFlags(group.flags).map((f) => (
                            <span key={`${f.type}-${f.userName}`} className="rounded-full bg-amber px-2.5 py-1 text-xs font-semibold text-ink">
                              {FLAG_LABEL[f.type]}
                              {f.count > 1 ? ` ×${f.count}` : ""}: {firstName(f.userName)}
                            </span>
                          ))}
                          {group.pendingExcuses > 0 && (
                            <span className="rounded-full bg-gold px-2.5 py-1 text-xs font-semibold text-ink">Excuse pending</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* ---------- Needs your attention ---------- */}
        <div className="grid content-start gap-4 lg:grid-cols-2 2xl:grid-cols-1">
          <section aria-labelledby="attention-title" className="rounded-3xl border border-[#EADFCB] bg-surface p-6">
            <h2 id="attention-title" className="text-lg font-semibold">
              Needs your attention
            </h2>
            {attention.length === 0 ? (
              <p className="mt-3 text-ink/80">You're all caught up.</p>
            ) : (
              <ul className="mt-4 space-y-4">
                {attention.map((item) => (
                  <li key={item.id} className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 h-2.5 w-2.5 flex-none rounded-full bg-amber" />
                    <div className="text-sm">
                      <p className="font-semibold">Excuse from {item.userName}</p>
                      <p className="text-ink/75">
                        {REASON_LABEL[item.reason] ?? item.reason} · {formatDay(item.startDate)}–{formatDay(item.endDate)} · {item.groupName}
                      </p>
                      <p className="text-xs text-ink/65">Filed {formatTimestamp(item.filedAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {attention.length > 0 && (
              <p className="mt-5 text-xs text-ink/70">Approving or rejecting excuses opens on the Excuses page, which we build next.</p>
            )}
          </section>

          <div className="flex h-fit gap-3 rounded-2xl bg-[#F6EBD6] p-4 text-sm text-ink">
            <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 flex-none" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            <p>Flags, ratings and concerns are visible only to you. Students never see them.</p>
          </div>
        </div>
      </div>
    </>
  );
}

/* One stacked bar per group: each member's share of the claimed points. */
function SplitBar({ group }) {
  const claimed = group.split.filter((m) => m.claimedPoints > 0);
  if (claimed.length === 0) return <p className="text-sm text-ink/70">No tasks claimed yet</p>;
  return (
    <div>
      <div
        className="flex h-3 overflow-hidden rounded-full bg-[#F0E6D4]"
        role="img"
        aria-label={`Contribution split: ${group.split.map((m) => `${m.name} ${m.percent}%`).join(", ")}`}
      >
        {group.split.map((m, i) =>
          m.percent > 0 ? (
            <span key={m.id} className={`grow-x h-full ${SPLIT_COLORS[i % SPLIT_COLORS.length]}`} style={{ width: `${m.percent}%` }} />
          ) : null
        )}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink/80" aria-hidden="true">
        {group.split.map((m, i) => (
          <li key={m.id} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${SPLIT_COLORS[i % SPLIT_COLORS.length]}`} />
            {firstName(m.name)} {m.percent}%
          </li>
        ))}
      </ul>
    </div>
  );
}
