import { Router } from "express";
import { requireAuth, requireCsrf } from "../../middleware/auth";
import { requireRole } from "../../middleware/rbac";
import { validate } from "../../middleware/validate";
import { uploadCertificate } from "../../middleware/upload";
import { actionSchema, requestIdParam } from "../requests/requests.schema";
import * as controller from "./staff.controller";
import { scanUploads } from "../../middleware/virusScan";

export const staffRouter = Router();

const STAFF_ROLES = ["hod", "library", "proctor", "finance", "hostel", "coe"] as const;

staffRouter.use(requireAuth, requireRole(...STAFF_ROLES));

staffRouter.get("/queue", controller.queue);

staffRouter.post(
  "/requests/:id/action",
  requireCsrf,
  uploadCertificate.single("certificate"), // only relevant/required for the COE stage's approve action
  scanUploads,
  validate({ params: requestIdParam, body: actionSchema }),
  controller.act,
);
