// backend/src/middleware/rateLimits.js
// Slows down password guessing: each IP address gets AUTH_RATE_LIMIT
// (default 10) FAILED register/login tries per 15 minutes. Successful logins
// are not counted (skipSuccessfulRequests), so logging in and out many times
// with the right password (for example in a demo) is never blocked, while an
// attacker guessing passwords still is. Turned off in tests.
import { rateLimit } from "express-rate-limit";
import { config } from "../config/env.js";

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.authRateLimit,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => config.isTest,
  message: { error: "Too many attempts. Please wait 15 minutes and try again." },
});

// Joining a class: 20 tries per 15 minutes per IP, so class codes can't be
// found by guessing.
export const joinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => config.isTest,
  message: { error: "Too many tries. Please wait 15 minutes and try again." },
});
