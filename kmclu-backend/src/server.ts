import { createApp } from "./app";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { prisma } from "./lib/prisma";
import { checkCertificateSetup } from "./modules/certificates/certificate.sign";

// Certificate signing setup: stop now if the signature image or .pfx is wrong.
try {
  const cert = checkCertificateSetup();
  if (cert.signer) {
    const days = Math.floor(((cert.expires?.getTime() ?? 0) - Date.now()) / 86_400_000);
    logger.info(`Certificates will be digitally signed by "${cert.signer}" (certificate valid for ${days} more days)`);
    if (days < 30) logger.warn(`The certificate-signing certificate expires in ${days} days: renew it.`);
  } else {
    logger.warn("CERT_SIGN_P12 is not set: certificates will be issued WITHOUT a digital signature.");
  }
} catch (err) {
  logger.error(`Certificate setup error: ${(err as Error).message}`);
  process.exit(1);
}

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`KMCLU backend listening on port ${env.PORT} [${env.NODE_ENV}]`);
});

// Keep-alive/header timeouts — defends against slowloris-style connection
// exhaustion when this app runs behind Nginx.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

async function shutdown(signal: string) {
  logger.info(`${signal} received, shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    logger.info("Shutdown complete.");
    process.exit(0);
  });
  // Force-exit if graceful shutdown hangs.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

process.on("unhandledRejection", (reason) => {
  logger.error({ reason }, "Unhandled promise rejection");
});
process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "Uncaught exception — exiting");
  process.exit(1);
});
