import { Router } from "express";
import { validate } from "../../middleware/validate";
import { requireAuth, requireCsrf } from "../../middleware/auth";
import { loginLimiter } from "../../middleware/rateLimit";
import { changePasswordSchema, loginSchema } from "./auth.schema";
import * as authController from "./auth.controller";

export const authRouter = Router();

authRouter.post("/login", loginLimiter, validate({ body: loginSchema }), authController.login);
authRouter.post("/refresh", authController.refresh);
authRouter.post("/logout", requireCsrf, authController.logout);
authRouter.get("/me", requireAuth, authController.me);
authRouter.post(
  "/change-password",
  requireAuth,
  requireCsrf,
  validate({ body: changePasswordSchema }),
  authController.changePassword,
);
