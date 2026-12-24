import { Router } from "express";
import { env, isProd } from "../../config/env";
import { trackLimiter } from "../../middleware/rateLimit";
import * as controller from "./payments.controller";

export const paymentsRouter = Router();

paymentsRouter.post("/:id/initiate", trackLimiter, controller.initiate);
paymentsRouter.get("/:orderId/receipt", trackLimiter, controller.degreeReceipt);

// The mock checkout lets ANYONE mark an order as paid. It must never be
// reachable on the live server. ALLOW_MOCK_GATEWAY=true is for staging only.
if (!isProd || env.ALLOW_MOCK_GATEWAY) {
  paymentsRouter.get("/mock-checkout", controller.mockCheckout);
  paymentsRouter.post("/mock-checkout/:orderId/:outcome", controller.mockCheckoutResolve);
}
