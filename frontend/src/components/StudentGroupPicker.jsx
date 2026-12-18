// frontend/src/components/StudentGroupPicker.jsx
// Pages that work on ONE group (task board, contribution log, peer rating)
// use this for students: it loads the student's groups, handles the loading,
// error and "no group yet" states, and shows a group picker when there is
// more than one. children(groupId, header) draws the page for the chosen group.
import { useState } from "react";
import { Link } from "react-router";
import { useApi } from "../hooks/useApi.js";
import { getStudentDashboard } from "../services/dashboardService.js";
import { EmptyState, ErrorState, LoadingState } from "./PageState.jsx";

export default function StudentGroupPicker({ loadingLabel, emptyText, children }) {
  const { data, error, loading, reload } = useApi(() => getStudentDashboard(), "student-groups");
  const [groupId, setGroupId] = useState(null);
  if (loading && !data) return <LoadingState label={loadingLabel} />;
  if (error && !data) return <ErrorState message={error.message} onRetry={reload} />;
  if (data.groups.length === 0) {
    return (
      <EmptyState
        title="No group yet"
        action={
          <Link to="/classes" className="press rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-leaf">
            Go to Classes
          </Link>
        }
      >
        {emptyText}
      </EmptyState>
    );
  }
  const selected = groupId ?? data.current?.group.id ?? data.groups[0].id;
  const group = data.groups.find((g) => g.id === selected);
  const header = (
    <div className="flex flex-wrap items-center gap-3 text-sm font-medium text-sloth/90">
      {data.groups.length > 1 ? (
        <label className="flex items-center gap-2">
          <span>Group</span>
          <select
            value={selected}
            onChange={(e) => setGroupId(Number(e.target.value))}
            className="h-9 rounded-lg border-[1.5px] border-[#EADFCB] bg-surface px-2 font-medium text-ink"
          >
            {data.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} · {g.projectTitle}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <span>
          {group.projectTitle} · {group.name}
        </span>
      )}
    </div>
  );
  return children(selected, header);
}
