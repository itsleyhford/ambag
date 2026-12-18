// frontend/src/context/AuthContext.js
// The React context object for the logged-in user. AuthProvider fills it;
// components read it with the useAuth() hook.
import { createContext } from "react";

export const AuthContext = createContext(null);
