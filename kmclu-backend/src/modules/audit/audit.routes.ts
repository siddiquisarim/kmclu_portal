import { Router } from "express";
import { requireAuth } from "../../middleware/auth";
import { requireRole } from "../../middleware/rbac";
import { listAuditLogs, exportAuditLogsCsv, verifyChain } from "./audit.controller";

const router = Router();

router.get("/", requireAuth, requireRole("admin"), listAuditLogs);
router.get("/export", requireAuth, requireRole("admin"), exportAuditLogsCsv);
router.get("/verify", requireAuth, requireRole("admin"), verifyChain);

export default router;