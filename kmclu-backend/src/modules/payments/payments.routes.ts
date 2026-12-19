import { Router } from "express";
import { trackLimiter } from "../../middleware/rateLimit";
import * as controller from "./payments.controller";

export const paymentsRouter = Router();

paymentsRouter.post("/:id/initiate", trackLimiter, controller.initiate);
paymentsRouter.get("/mock-checkout", controller.mockCheckout);
paymentsRouter.post("/mock-checkout/:orderId/:outcome", controller.mockCheckoutResolve);