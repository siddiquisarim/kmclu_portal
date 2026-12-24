import { Router } from "express";
import { requireAuth, requireCsrf } from "../../middleware/auth";
import { requireAdmin } from "../../middleware/rbac";
import { validate } from "../../middleware/validate";
import { uploadCertificate } from "../../middleware/upload";
import { adminPatchSchema, adminStageSchema, listQuerySchema, requestIdParam } from "../requests/requests.schema";
import { createUserSchema, updateUserSchema, userIdParam } from "./admin.schema";
import * as controller from "./admin.controller";
import { scanUploads } from "../../middleware/virusScan";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

// Requests
adminRouter.get("/requests", validate({ query: listQuerySchema }), controller.listRequests);
adminRouter.get("/requests/:id", validate({ params: requestIdParam }), controller.getRequest);
adminRouter.patch(
  "/requests/:id",
  requireCsrf,
  validate({ params: requestIdParam, body: adminPatchSchema }),
  controller.updateRequest,
);
adminRouter.post(
  "/requests/:id/stage",
  requireCsrf,
  validate({ params: requestIdParam, body: adminStageSchema }),
  controller.setStage,
);
adminRouter.patch(
  "/requests/:id/certificate",
  requireCsrf,
  uploadCertificate.single("certificate"),
  scanUploads,
  validate({ params: requestIdParam }),
  controller.uploadCertificate,
);
adminRouter.delete("/requests/:id", requireCsrf, validate({ params: requestIdParam }), controller.deleteRequestHandler);

// Stats
adminRouter.get("/stats", controller.stats);

// Users
adminRouter.get("/users", controller.listUsers);
adminRouter.post("/users", requireCsrf, validate({ body: createUserSchema }), controller.createUser);
adminRouter.patch(
  "/users/:id",
  requireCsrf,
  validate({ params: userIdParam, body: updateUserSchema }),
  controller.updateUser,
);
adminRouter.delete("/users/:id", requireCsrf, validate({ params: userIdParam }), controller.deleteUser);

// Audit log
adminRouter.get("/audit-log", controller.auditLog);
