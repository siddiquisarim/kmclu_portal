import helmet from "helmet";
import hpp from "hpp";
import cors from "cors";
import type { CorsOptions } from "cors";
import { corsOrigins, isProd } from "../config/env";

export const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: isProd ? [] : null,
    },
  },
  crossOriginResourcePolicy: { policy: "same-site" },
  hsts: isProd ? { maxAge: 63072000, includeSubDomains: true, preload: true } : false,
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
});

export const hppMiddleware = hpp();

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Allow same-origin/non-browser tools (no Origin header) and any
    // explicitly whitelisted frontend origin. Never reflect "*" — the API
    // uses cookies, so a wildcard would be a CSRF/credential-leak hole.
    if (!origin || corsOrigins.includes(origin)) return callback(null, true);
    callback(new Error(`Origin ${origin} is not allowed by CORS policy`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token", "X-Captcha-Id", "X-Captcha-Answer"],
  maxAge: 600,
};

export const corsMiddleware = cors(corsOptions);
