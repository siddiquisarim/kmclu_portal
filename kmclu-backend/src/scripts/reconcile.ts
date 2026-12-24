// Daily: npm run reconcile -- path/to/settlement.csv [from YYYY-MM-DD] [to YYYY-MM-DD]
// Writes reconciliation-<date>.csv next to the input and prints the summary.
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../lib/prisma";
import { systemRequest } from "../lib/systemRequest";
import { csvCell } from "../utils/csv";
import { reconcileSettlement } from "../modules/payments/payments.reconcile";

async function main() {
  const [file, from, to] = process.argv.slice(2);
  if (!file) throw new Error("Usage: npm run reconcile -- settlement.csv [from] [to]");
  const { summary, issues } = await reconcileSettlement(
    systemRequest("reconcile"),
    fs.readFileSync(file),
    from ? new Date(`${from}T00:00:00+05:30`) : undefined,
    to ? new Date(`${to}T23:59:59.999+05:30`) : undefined,
  );
  const out = path.join(path.dirname(file), `reconciliation-${new Date().toISOString().slice(0, 10)}.csv`);
  const head = ["Issue", "Gateway order id", "Receipt no", "Portal amount", "Bank amount", "Portal status", "Bank status"];
  const lines = issues.map((i) => [i.issue, i.gateway_order_id, i.receipt_no, i.portal_amount, i.bank_amount, i.portal_status, i.bank_status].map(csvCell).join(","));
  fs.writeFileSync(out, [head.map(csvCell).join(","), ...lines].join("\r\n"));
  console.log(JSON.stringify({ ...summary, report: out }));
  if (issues.length) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 2;
  })
  .finally(() => prisma.$disconnect());
