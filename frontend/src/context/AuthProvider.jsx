// frontend/src/context/AuthProvider.jsx
// Keeps track of who is logged in for the whole app.
//
// The login token lives in an httpOnly cookie that JavaScript cannot read,
// so on page load we ask the server "who am I?" (/api/auth/me).
// `status` is "loading" until that answer arrives, so pages never flash the
// wrong screen.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthContext } from "./AuthContext.js";
import * as authService from "../services/authService.js";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading"); // "loading" | "ready"

  useEffect(() => {
    let cancelled = false;
    authService
      .getCurrentUser()
      .then((data) => {
        if (!cancelled) setUser(data.user);
      })
      .catch(() => {
        // 401 = not logged in; a network error also means "treat as logged out".
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setStatus("ready");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // logIn and register only CALL the API and return the answer. The form then
  // calls startSession(user) at the same moment it decides where to go next,
  // so the redirect and the "logged in" state change together.
  const logIn = useCallback((credentials) => authService.logIn(credentials), []);
  const register = useCallback((form) => authService.register(form), []);
  const startSession = useCallback((loggedInUser) => setUser(loggedInUser), []);

  const logOut = useCallback(async () => {
    try {
      await authService.logOut();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, status, logIn, register, startSession, logOut }),
    [user, status, logIn, register, startSession, logOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
