// Daily cron: npm run audit:verify   (exit code 1 = chain broken → alert)
import { prisma } from "../lib/prisma";
import { verifyAuditChain } from "../modules/audit/audit.verify";

verifyAuditChain()
  .then((r) => {
    console.log(JSON.stringify(r));
    process.exitCode = r.ok ? 0 : 1;
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 2;
  })
  .finally(() => prisma.$disconnect());
