// backend/src/controllers/authController.js
// Turns HTTP requests into service calls and service results into responses.
// Input has already been validated by validate(...) in the route.
import { config } from "../config/env.js";
import * as authService from "../services/authService.js";
import { TOKEN_COOKIE } from "../middleware/auth.js";

// httpOnly: JavaScript in the page cannot read the token (protects it from XSS).
// sameSite "lax": other websites cannot send it with their forms (CSRF).
// secure: only sent over HTTPS in production.
function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProduction,
    path: "/",
  };
}

function setLoginCookie(res, user) {
  res.cookie(TOKEN_COOKIE, authService.createToken(user), {
    ...cookieOptions(),
    maxAge: authService.TOKEN_LIFETIME_DAYS * 24 * 60 * 60 * 1000,
  });
}

export async function register(req, res) {
  const { user, canLogIn, className } = await authService.register(req.body);
  if (canLogIn) {
    setLoginCookie(res, user);
    return res.status(201).json({ user, className });
  }
  // Teachers wait for admin approval, so they get no login cookie yet.
  return res.status(201).json({
    user,
    message: "Your teacher account was created and is waiting for approval.",
  });
}

export async function logIn(req, res) {
  const user = await authService.logIn(req.body);
  setLoginCookie(res, user);
  res.json({ user });
}

export function logOut(req, res) {
  res.clearCookie(TOKEN_COOKIE, cookieOptions());
  res.status(204).end();
}

export function me(req, res) {
  res.json({ user: req.user });
}

export async function changePassword(req, res) {
  await authService.changePassword(req.user.id, req.body);
  res.json({ user: { ...req.user, mustChangePassword: false } });
}
