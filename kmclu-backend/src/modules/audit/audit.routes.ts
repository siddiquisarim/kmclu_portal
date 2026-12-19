import { Router } from "express";
import { requireAuth } from "../../middleware/auth";
import { requireRole } from "../../middleware/rbac";
import { listAuditLogs, exportAuditLogsCsv } from "./audit.controller";

const router = Router();

router.get("/", requireAuth, requireRole("admin"), listAuditLogs);
router.get("/export", requireAuth, requireRole("admin"), exportAuditLogsCsv);

export default router;