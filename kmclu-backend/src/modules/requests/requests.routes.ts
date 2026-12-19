import { Router } from "express";
import { validate } from "../../middleware/validate";
import { requireAuth } from "../../middleware/auth";
import { submitLimiter, trackLimiter } from "../../middleware/rateLimit";
import { uploadDocuments } from "../../middleware/upload";
// import { createRequestSchema, markPaidSchema, requestIdParam, trackSchema } from "./requests.schema";
import { createRequestSchema, trackSchema } from "./requests.schema";
import * as controller from "./requests.controller";

export const requestsRouter = Router();

requestsRouter.post(
  "/",
  submitLimiter,
  uploadDocuments.array("documents", 10),
  validate({ body: createRequestSchema }),
  controller.create,
);

requestsRouter.get("/track", trackLimiter, validate({ query: trackSchema }), controller.track);

// requestsRouter.post(
//   "/:id/pay",
//   trackLimiter,
//   validate({ params: requestIdParam, body: markPaidSchema }),
//   controller.pay,
// );

// Staff/admin: view an uploaded document belonging to a request.
requestsRouter.get("/:id/documents/:docId", requireAuth, controller.downloadUploadedDoc);
