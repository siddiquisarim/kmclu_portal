import express from "express";
import cookieParser from "cookie-parser";
import compression from "compression";
import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { corsMiddleware, helmetMiddleware, hppMiddleware } from "./middleware/security";
import { apiLimiter } from "./middleware/rateLimit";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler";
import { studentsRouter } from "./modules/students/students.routes";
import { paymentsRouter } from "./modules/payments/payments.routes";
import * as paymentsController from "./modules/payments/payments.controller";

import { healthRouter } from "./modules/health/health.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { catalogRouter } from "./modules/catalog/catalog.routes";
import { requestsRouter } from "./modules/requests/requests.routes";
import { staffRouter } from "./modules/staff/staff.routes";
import { adminRouter } from "./modules/admin/admin.routes";
import { documentsRouter } from "./modules/documents/documents.routes";
import auditRoutes from "./modules/audit/audit.routes";

export function createApp() {
  const app = express();

  // Nginx/Cloudflare sits in front of this app in production — trust the
  // X-Forwarded-* headers it sets so req.ip and req.secure are accurate
  // (this matters for rate limiting and cookie `secure` behaviour).
  app.set("trust proxy", env.TRUST_PROXY);
  app.disable("x-powered-by");

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const existing = req.headers["x-request-id"];
        const id = (Array.isArray(existing) ? existing[0] : existing) ?? randomUUID();
        res.setHeader("X-Request-Id", id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url?.startsWith("/health") ?? false },
    }),
  );

  app.use(helmetMiddleware);
  app.use(corsMiddleware);
  app.use(hppMiddleware);
  app.use(compression());
  app.use(cookieParser());
  // JSON/body limits kept small — file uploads go through multer (multipart)
  // with their own size caps, not through the JSON body parser.
  app.post("/api/payments/webhook/:gateway", express.raw({ type: "*/*" }), paymentsController.webhook);
  app.use(express.json({ limit: "200kb" }));
  app.use(express.urlencoded({ extended: false, limit: "200kb" }));

  app.use("/health", healthRouter);


  app.use("/api/payments", paymentsRouter);

  app.use("/api", apiLimiter);
  app.use("/api/auth", authRouter);
  app.use("/api/catalog", catalogRouter);
  app.use("/api/requests", requestsRouter);
  app.use("/api/staff", staffRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/documents", documentsRouter);
  app.use("/api/admin/students", studentsRouter);
app.use("/api/admin/audit-logs", auditRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
