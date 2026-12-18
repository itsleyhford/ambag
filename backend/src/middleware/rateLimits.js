// backend/src/middleware/rateLimits.js
// Slows down password guessing: each IP address may try register/login
// 10 times per 15 minutes. Turned off in tests so tests can log in often.
import { rateLimit } from "express-rate-limit";
import { config } from "../config/env.js";

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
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
