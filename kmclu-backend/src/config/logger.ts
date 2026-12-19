import pino from "pino";
import { env, isProd } from "./env";

export const logger = pino({
  level: env.LOG_LEVEL,
  transport: isProd
    ? undefined // structured JSON logs in production -> feed to journald / a log shipper
    : { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } },
  redact: {
    // Never let secrets or PII-heavy payloads leak into logs.
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "*.password",
      "*.passwordHash",
      "*.token",
      "*.refreshToken",
      "*.dob",
    ],
    remove: true,
  },
});
