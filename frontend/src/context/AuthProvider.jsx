// frontend/src/context/AuthProvider.jsx
// Keeps track of who is logged in for the whole app.
//
// The login token lives in an httpOnly cookie that JavaScript cannot read,
// so on page load we ask the server "who am I?" (/api/auth/me).
// `status` is "loading" until that answer arrives, so pages never flash the
// wrong screen.
//
// Offline: if "who am I?" can't reach the server, the last user seen on this
// device is used, so a page reloaded without a connection still opens. The
// server still checks the real cookie on every request once back online.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthContext } from "./AuthContext.js";
import * as authService from "../services/authService.js";
import { forgetDeviceData, getLastUser, setOwner } from "../services/offlineStore.js";

export function AuthProvider({ children }) {
  const [user, setUserState] = useState(null);

  // The offline queue and cache belong to the logged-in user, so tell the
  // store BEFORE pages render and start loading data.
  const setUser = useCallback((next) => {
    setOwner(next);
    setUserState(next);
  }, []);
  const [status, setStatus] = useState("loading"); // "loading" | "ready"

  useEffect(() => {
    let cancelled = false;
    authService
      .getCurrentUser()
      .then((data) => {
        if (!cancelled) setUser(data.user);
      })
      .catch((err) => {
        // 401 = not logged in. No connection (status 0) = use the last user.
        if (!cancelled) setUser(err.status === 0 ? getLastUser() : null);
      })
      .finally(() => {
        if (!cancelled) setStatus("ready");
      });
    return () => {
      cancelled = true;
    };
  }, [setUser]);

  // logIn and register only CALL the API and return the answer. The form then
  // calls startSession(user) at the same moment it decides where to go next,
  // so the redirect and the "logged in" state change together.
  const logIn = useCallback((credentials) => authService.logIn(credentials), []);
  const register = useCallback((form) => authService.register(form), []);
  const startSession = useCallback((loggedInUser) => setUser(loggedInUser), [setUser]);

  const logOut = useCallback(async () => {
    try {
      await authService.logOut();
    } finally {
      if (user) forgetDeviceData(user.id);
      setUser(null);
    }
  }, [user, setUser]);

  const value = useMemo(
    () => ({ user, status, logIn, register, startSession, logOut }),
    [user, status, logIn, register, startSession, logOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
