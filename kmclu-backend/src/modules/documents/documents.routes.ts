import { Router } from "express";
import { trackLimiter } from "../../middleware/rateLimit";
import { requireAuth } from "../../middleware/auth";
import * as controller from "./documents.controller";

export const documentsRouter = Router();

documentsRouter.get("/:id/certificate", trackLimiter, controller.downloadCertificate);
documentsRouter.get("/:requestId/attachments/:docId", requireAuth, controller.downloadAttachedDocument);