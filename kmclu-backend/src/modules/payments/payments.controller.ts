import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiError } from "../../utils/apiError";
import * as paymentsService from "./payments.service";
import { prisma } from "../../lib/prisma";
import { signMockPayload } from "./payments.gateway.mock";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export const initiate = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { tracking_code } = req.body as { tracking_code: string };
  if (!tracking_code) throw ApiError.badRequest("tracking_code is required.");
  const result = await paymentsService.initiatePayment(req, id, tracking_code);
  res.json({ data: result });
});

export const webhook = asyncHandler(async (req: Request, res: Response) => {
  const signature = req.get("x-mock-signature"); // header name will differ per real gateway later
  const result = await paymentsService.handleWebhook(req, req.body as Buffer, signature);
  res.json(result);
});

// Dev/staging only (routes are not registered in production — see
// payments.routes.ts). Values shown come from the DB order, never from the
// query string, and are HTML-escaped: the old version reflected query
// parameters into the page (XSS).
export const mockCheckout = asyncHandler(async (req: Request, res: Response) => {
  const orderId = String(req.query.orderId ?? "");
  const order = await prisma.paymentOrder.findUnique({ where: { gatewayOrderId: orderId } });
  if (!order) throw ApiError.notFound("Unknown order.");

  const ref = escapeHtml(order.requestId ?? order.evaluationRequestId ?? "");
  const oid = escapeHtml(order.gatewayOrderId);
  const action = encodeURIComponent(order.gatewayOrderId);

  res.type("html").send(`
    <html><body style="font-family: sans-serif; max-width: 420px; margin: 60px auto;">
      <h2>Mock checkout</h2>
      <p>Reference: ${ref}<br/>Amount: &#8377;${order.amount}<br/>Order: ${oid}</p>
      <form method="POST" action="/api/payments/mock-checkout/${action}/success"><button style="padding:10px 20px">Simulate Success</button></form>
      <form method="POST" action="/api/payments/mock-checkout/${action}/fail" style="margin-top:10px"><button style="padding:10px 20px">Simulate Failure</button></form>
    </body></html>
  `);
});

export const mockCheckoutResolve = asyncHandler(async (req: Request, res: Response) => {
  const { orderId, outcome } = req.params;

  const order = await prisma.paymentOrder.findUnique({
    where: { gatewayOrderId: orderId },
    include: { request: { select: { trackingCode: true } } },
  });
  if (!order) throw ApiError.notFound("Unknown order.");

  // Still goes through the real signature check and idempotency logic,
  // just called directly instead of over HTTP to ourselves.
  const payload = JSON.stringify({ orderId, status: outcome === "success" ? "paid" : "failed" });
  await paymentsService.handleWebhook(req, Buffer.from(payload, "utf8"), signMockPayload(payload));

  const flag = outcome === "success" ? "success" : "failed";
  if (order.request) {
    return res.redirect(303, `/track?t=${encodeURIComponent(order.request.trackingCode)}&payment=${flag}`);
  }
  res.redirect(303, `/evaluation?payment=${flag}`);
});
