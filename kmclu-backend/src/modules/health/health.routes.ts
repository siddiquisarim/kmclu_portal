import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../utils/asyncHandler";

export const healthRouter = Router();

// Liveness — process is up. Used by PM2/Docker restart policies.
healthRouter.get("/live", (_req, res) => res.status(200).json({ status: "ok" }));

// Readiness — process is up AND can reach the database. Used by
// Nginx/load-balancer health checks before routing traffic here.
healthRouter.get(
  "/ready",
  asyncHandler(async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: "ok" });
  }),
);
