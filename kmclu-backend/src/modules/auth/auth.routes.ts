import { Router } from "express";
import { validate } from "../../middleware/validate";
import { requireAuth, requireCsrf } from "../../middleware/auth";
import { loginLimiter } from "../../middleware/rateLimit";
import { changePasswordSchema, loginSchema, mfaCodeSchema, mfaDisableSchema } from "./auth.schema";
import { requireCaptcha } from "../captcha/captcha.service";
import * as authController from "./auth.controller";

export const authRouter = Router();

authRouter.post("/login", loginLimiter, requireCaptcha, validate({ body: loginSchema }), authController.login);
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

// Two-step login (TOTP). Reachable while the account is restricted, so staff can enrol.
authRouter.post("/mfa/setup", requireAuth, requireCsrf, authController.mfaSetup);
authRouter.post("/mfa/confirm", requireAuth, requireCsrf, validate({ body: mfaCodeSchema }), authController.mfaConfirm);
authRouter.post("/mfa/disable", requireAuth, requireCsrf, validate({ body: mfaDisableSchema }), authController.mfaDisable);
