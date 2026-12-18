// frontend/src/pages/HomePage.jsx
// /dashboard: picks the right dashboard for the logged-in user's role.
// (The server checks the role again on every dashboard request.)
import { useAuth } from "../hooks/useAuth.js";
import AppShell from "../components/AppShell.jsx";
import StudentDashboard from "./StudentDashboard.jsx";
import TeacherDashboard from "./TeacherDashboard.jsx";
import AdminDashboard from "./AdminDashboard.jsx";

const DASHBOARDS = {
  student: StudentDashboard,
  teacher: TeacherDashboard,
  admin: AdminDashboard,
};

export default function HomePage() {
  const { user } = useAuth();
  const Dashboard = DASHBOARDS[user.role];
  return <AppShell>{Dashboard ? <Dashboard /> : null}</AppShell>;
}
