// Cron every 15 minutes: npm run payments:sweep
// Asks the gateway about orders that never received a webhook (browser closed, network drop).
import { prisma } from "../lib/prisma";
import { systemRequest } from "../lib/systemRequest";
import { sweepPendingOrders } from "../modules/payments/payments.service";

sweepPendingOrders(systemRequest("payments-sweep"))
  .then((r) => console.log(JSON.stringify(r)))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
