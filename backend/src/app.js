// backend/src/app.js
// Builds the Express app (middleware + routes) without starting a server.
// server.js starts it; the tests import createApp() directly with supertest.
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { config } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { offlineSync } from "./middleware/offlineSync.js";
import authRoutes from "./routes/authRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import classRoutes from "./routes/classRoutes.js";
import groupRoutes from "./routes/groupRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import activityRoutes from "./routes/activityRoutes.js";
import ratingRoutes from "./routes/ratingRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import excuseRoutes from "./routes/excuseRoutes.js";
import caseRoutes from "./routes/caseRoutes.js";
import invisibleRoutes from "./routes/invisibleRoutes.js";
import settingsRoutes from "./routes/settingsRoutes.js";
import projectRoutes from "./routes/projectRoutes.js";
import exportRoutes from "./routes/exportRoutes.js";
import agreementRoutes from "./routes/agreementRoutes.js";

export function createApp() {
  const app = express();

  // Behind Render's proxy, trust the first hop so rate limiting sees real IPs.
  if (config.isProduction) app.set("trust proxy", 1);

  app.use(helmet()); // secure HTTP headers
  app.use(
    cors({
      origin: config.frontendUrl, // only our frontend may call the API
      credentials: true, // allow the login cookie
    })
  );
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  // Changes queued while offline carry their device time (see offlineSync.js).
  app.use(offlineSync);

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/classes", classRoutes);
  app.use("/api", groupRoutes);
  app.use("/api", taskRoutes);
  app.use("/api", activityRoutes);
  app.use("/api", ratingRoutes);
  app.use("/api", reportRoutes);
  app.use("/api", excuseRoutes);
  app.use("/api", caseRoutes);
  app.use("/api", invisibleRoutes);
  app.use("/api", settingsRoutes);
  app.use("/api", projectRoutes);
  app.use("/api", exportRoutes);
  app.use("/api", agreementRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
