// frontend/src/App.jsx
// All pages and their URLs.
//
// /login and /register are children of ONE AuthPage route, so moving between
// them keeps the page on screen and only animates the change.
import { createBrowserRouter, Navigate, Outlet } from "react-router";
import { RouterProvider } from "react-router/dom";
import { AuthProvider } from "./context/AuthProvider.jsx";
import OfflineBanner from "./components/OfflineBanner.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import LandingPage from "./pages/LandingPage.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import HomePage from "./pages/HomePage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import ClassesPage from "./pages/ClassesPage.jsx";
import ClassDetailPage from "./pages/ClassDetailPage.jsx";
import TaskBoardPage from "./pages/TaskBoardPage.jsx";
import ContributionLogPage from "./pages/ContributionLogPage.jsx";
import PeerRatingPage from "./pages/PeerRatingPage.jsx";
import ReportsPage from "./pages/ReportsPage.jsx";
import FairnessReportPage from "./pages/FairnessReportPage.jsx";
import ExcuseRequestPage from "./pages/ExcuseRequestPage.jsx";
import ExcusesPage from "./pages/ExcusesPage.jsx";
import CaseReviewPage from "./pages/CaseReviewPage.jsx";
import MyResultsPage from "./pages/MyResultsPage.jsx";
import InvisibleWorkPage from "./pages/InvisibleWorkPage.jsx";
import ProjectSettingsPage from "./pages/ProjectSettingsPage.jsx";
import AccountsPage from "./pages/AccountsPage.jsx";
import ChangePasswordPage from "./pages/ChangePasswordPage.jsx";

function RootLayout() {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-forest focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <OfflineBanner />
      <Outlet />
    </>
  );
}

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { path: "/", element: <LandingPage /> },
      {
        element: <AuthPage />,
        children: [
          { path: "/login", element: null },
          { path: "/register", element: null },
        ],
      },
      { path: "/home", element: <Navigate to="/dashboard" replace /> },
      {
        path: "/dashboard",
        element: (
          <ProtectedRoute>
            <HomePage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/classes",
        element: (
          <ProtectedRoute>
            <ClassesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/classes/:classId",
        element: (
          <ProtectedRoute>
            <ClassDetailPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/board",
        element: (
          <ProtectedRoute>
            <TaskBoardPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/groups/:groupId/board",
        element: (
          <ProtectedRoute>
            <TaskBoardPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/log",
        element: (
          <ProtectedRoute>
            <ContributionLogPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/groups/:groupId/log",
        element: (
          <ProtectedRoute>
            <ContributionLogPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/ratings",
        element: (
          <ProtectedRoute>
            <PeerRatingPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/reports",
        element: (
          <ProtectedRoute>
            <ReportsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/milestones/:milestoneId/report",
        element: (
          <ProtectedRoute>
            <FairnessReportPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/excuse",
        element: (
          <ProtectedRoute>
            <ExcuseRequestPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/excuses",
        element: (
          <ProtectedRoute>
            <ExcusesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/cases",
        element: (
          <ProtectedRoute>
            <CaseReviewPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/results",
        element: (
          <ProtectedRoute>
            <MyResultsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/invisible",
        element: (
          <ProtectedRoute>
            <InvisibleWorkPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/groups/:groupId/invisible",
        element: (
          <ProtectedRoute>
            <InvisibleWorkPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/projects/:projectId/settings",
        element: (
          <ProtectedRoute>
            <ProjectSettingsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/accounts",
        element: (
          <ProtectedRoute>
            <AccountsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/change-password",
        element: (
          <ProtectedRoute>
            <ChangePasswordPage />
          </ProtectedRoute>
        ),
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
