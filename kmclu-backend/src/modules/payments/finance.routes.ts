import { Router, type Request, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireCsrf } from "../../middleware/auth";
import { requireRoleOrAdmin } from "../../middleware/rbac";
import { validate } from "../../middleware/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiError } from "../../utils/apiError";
import { csvCell } from "../../utils/csv";
import { audit } from "../audit/audit.service";
import { completeRefund, initiateRefund, listRefunds, refundCandidates } from "./payments.refunds";
import { reconcileSettlement } from "./payments.reconcile";
import { buildReceiptPdf } from "./payments.receipt";

// Finance desk: admin + finance role. Mounted at /api/finance.
export const financeRouter = Router();
financeRouter.use(requireAuth, requireRoleOrAdmin("finance"));

const ordersQuery = z.object({
  status: z.enum(["created", "paid", "failed"]).optional(),
  flagged: z.enum(["true", "false"]).optional(),
  q: z.string().trim().max(100).optional(),
  from: z.string().refine((v) => !Number.isNaN(Date.parse(v))).optional(),
  to: z.string().refine((v) => !Number.isNaN(Date.parse(v))).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

function ordersWhere(q: z.infer<typeof ordersQuery>): Prisma.PaymentOrderWhereInput {
  const createdAt: Prisma.DateTimeFilter = {};
  if (q.from) createdAt.gte = new Date(`${q.from}T00:00:00+05:30`);
  if (q.to) createdAt.lte = new Date(`${q.to}T23:59:59.999+05:30`);
  return {
    ...(q.status ? { status: q.status } : {}),
    ...(q.flagged === "true" ? { flag: { not: null } } : {}),
    ...(q.from || q.to ? { createdAt } : {}),
    ...(q.q
      ? {
          OR: [
            { receiptNo: { contains: q.q, mode: "insensitive" } },
            { gatewayOrderId: { contains: q.q, mode: "insensitive" } },
            { request: { is: { enrollmentNo: { contains: q.q, mode: "insensitive" } } } },
            { evaluationRequest: { is: { enrollmentNo: { contains: q.q, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };
}

const orderInclude = {
  request: { select: { trackingCode: true, fullName: true, enrollmentNo: true, serviceName: true, status: true } },
  evaluationRequest: { select: { trackingCode: true, fullName: true, enrollmentNo: true, type: true, paperCode: true, status: true } },
  refunds: { select: { amount: true, status: true } },
} satisfies Prisma.PaymentOrderInclude;

type OrderRow = Prisma.PaymentOrderGetPayload<{ include: typeof orderInclude }>;

function orderView(o: OrderRow) {
  const who = o.request ?? o.evaluationRequest;
  return {
    id: o.id,
    receipt_no: o.receiptNo,
    gateway: o.gateway,
    gateway_order_id: o.gatewayOrderId,
    gateway_txn_id: o.gatewayTxnId,
    bank_ref: o.bankRef,
    mode: o.paymentMode,
    amount: o.amount,
    status: o.status,
    flag: o.flag,
    created_at: o.createdAt,
    paid_at: o.paidAt,
    tracking_code: who?.trackingCode ?? null,
    full_name: who?.fullName ?? null,
    enrollment_no: who?.enrollmentNo ?? null,
    purpose: o.request ? o.request.serviceName : o.evaluationRequest ? `${o.evaluationRequest.type} ${o.evaluationRequest.paperCode}` : null,
    refunded: o.refunds.filter((r) => r.status !== "failed").reduce((s, r) => s + r.amount, 0),
  };
}

financeRouter.get(
  "/orders",
  validate({ query: ordersQuery }),
  asyncHandler(async (req: Request, res: Response) => {
    const q = req.query as unknown as z.infer<typeof ordersQuery>;
    const where = ordersWhere(q);
    const [items, total, paidSum] = await Promise.all([
      prisma.paymentOrder.findMany({ where, include: orderInclude, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      prisma.paymentOrder.count({ where }),
      prisma.paymentOrder.aggregate({ where: { ...where, status: "paid" }, _sum: { amount: true } }),
    ]);
    res.json({ data: items.map(orderView), meta: { total, page: q.page, pageSize: q.pageSize, paid_total: paidSum._sum.amount ?? 0 } });
  }),
);

financeRouter.get(
  "/orders/export",
  validate({ query: ordersQuery }),
  asyncHandler(async (req: Request, res: Response) => {
    const q = req.query as unknown as z.infer<typeof ordersQuery>;
    const items = await prisma.paymentOrder.findMany({ where: ordersWhere(q), include: orderInclude, orderBy: { createdAt: "asc" }, take: 20_000 });
    const headers = ["Receipt no", "Paid at (IST)", "Status", "Flag", "Amount (INR)", "Refunded (INR)", "Purpose", "Tracking no", "Enrollment no", "Name", "Gateway", "Gateway order id", "Gateway txn id", "Bank ref", "Mode", "Created at (IST)"];
    const lines = items.map(orderView).map((o) =>
      [o.receipt_no, o.paid_at, o.status, o.flag, o.amount, o.refunded, o.purpose, o.tracking_code, o.enrollment_no, o.full_name, o.gateway, o.gateway_order_id, o.gateway_txn_id, o.bank_ref, o.mode, o.created_at].map(csvCell).join(","),
    );
    await audit(req, "finance_export_downloaded", { entity: "PaymentOrder", meta: { rows: items.length, from: q.from ?? null, to: q.to ?? null } });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="kmclu-payments-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send("\uFEFF" + [headers.map(csvCell).join(","), ...lines].join("\r\n"));
  }),
);

financeRouter.get(
  "/orders/:id/receipt",
  validate({ params: z.object({ id: z.string().uuid() }) }),
  asyncHandler(async (req: Request, res: Response) => {
    const { pdf, filename } = await buildReceiptPdf(req.params.id);
    await audit(req, "receipt_downloaded", { entity: "PaymentOrder", entityId: req.params.id });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
    res.send(pdf);
  }),
);

financeRouter.get("/refunds/candidates", asyncHandler(async (_req: Request, res: Response) => res.json({ data: await refundCandidates() })));
financeRouter.get("/refunds", asyncHandler(async (_req: Request, res: Response) => res.json({ data: await listRefunds() })));

financeRouter.post(
  "/orders/:id/refunds",
  requireCsrf,
  validate({ params: z.object({ id: z.string().uuid() }), body: z.object({ amount: z.coerce.number().int().min(1), reason: z.string().trim().min(3).max(300) }) }),
  asyncHandler(async (req: Request, res: Response) => {
    res.status(201).json({ data: await initiateRefund(req, req.params.id, req.body.amount, req.body.reason) });
  }),
);

financeRouter.post(
  "/refunds/:id/complete",
  requireCsrf,
  validate({ params: z.object({ id: z.string().uuid() }), body: z.object({ outcome: z.enum(["completed", "failed"]), note: z.string().trim().max(300).optional() }) }),
  asyncHandler(async (req: Request, res: Response) => {
    res.json({ data: await completeRefund(req, req.params.id, req.body.outcome, req.body.note) });
  }),
);

const csvUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

financeRouter.post(
  "/reconcile",
  requireCsrf,
  csvUpload.single("file"),
  asyncHandler(async (req: Request, res: Response) => {
    const file = req.file as Express.Multer.File | undefined;
    if (!file) throw ApiError.badRequest("Attach the gateway settlement CSV.");
    res.json({ data: await reconcileSettlement(req, file.buffer) });
  }),
);
