import { Router } from "express";
import { validate } from "../../middleware/validate";
import { requireAuth, requireCsrf } from "../../middleware/auth";
import { requireRole } from "../../middleware/rbac";
import { requireCaptcha } from "../captcha/captcha.service";
import { scanUploads } from "../../middleware/virusScan";
import { submitLimiter, trackLimiter } from "../../middleware/rateLimit";
import { uploadDocuments } from "../../middleware/upload";
// import { createRequestSchema, markPaidSchema, requestIdParam, trackSchema } from "./requests.schema";
import { createRequestSchema, trackSchema } from "./requests.schema";
import * as controller from "./requests.controller";

export const requestsRouter = Router();

requestsRouter.post(
  "/",
  submitLimiter,
  requireCaptcha,
  uploadDocuments.array("documents", 10),
  scanUploads,
  validate({ body: createRequestSchema }),
  controller.create,
);

// CAPTCHA guards lookups by enrollment + roll number + date of birth (guessable
// personal data). Lookups by the random tracking code (used right after payment)
// are rate-limited but need no CAPTCHA.
requestsRouter.get(
  "/track",
  trackLimiter,
  (req, res, next) => (req.query.tracking_code ? next() : requireCaptcha(req, res, next)),
  validate({ query: trackSchema }),
  controller.track,
);

// Public certificate verification (QR code on every issued certificate).
requestsRouter.get("/verify/:code", trackLimiter, controller.verifyCertificate);

// COE: reserve the server-issued serial + QR link before generating the certificate.
requestsRouter.post("/:id/certificate-serial", requireAuth, requireRole("coe"), requireCsrf, controller.issueSerial);

// requestsRouter.post(
//   "/:id/pay",
//   trackLimiter,
//   validate({ params: requestIdParam, body: markPaidSchema }),
//   controller.pay,
// );

// Staff/admin: view an uploaded document belonging to a request.
requestsRouter.get("/:id/documents/:docId", requireAuth, controller.downloadUploadedDoc);
