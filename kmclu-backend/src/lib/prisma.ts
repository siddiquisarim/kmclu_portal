import { PrismaClient } from "@prisma/client";
import { isProd } from "../config/env";

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

// Avoid exhausting Postgres connections from hot-reloads in dev.
export const prisma =
  global.__prisma ??
  new PrismaClient({
    log: isProd ? ["warn", "error"] : ["warn", "error"],
  });

if (!isProd) global.__prisma = prisma;
