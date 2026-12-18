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
