import type { Request as ExpressRequest } from "express";
import { prisma } from "../../lib/prisma";
import { ApiError } from "../../utils/apiError";
import { audit } from "../audit/audit.service";
import { activeGateway } from "./payments.gateway.mock";
import { markPaid as advanceRequestPastPayment } from "../requests/requests.service";

export async function initiatePayment(req: ExpressRequest, requestId: string, trackingCode: string) {
  const request = await prisma.degreeRequest.findUnique({ where: { id: requestId } });
  if (!request) throw ApiError.notFound("Request not found");
  if (request.trackingCode !== trackingCode.trim().toUpperCase()) {
    throw ApiError.forbidden("Tracking code does not match this request.");
  }
  if (request.currentStage !== "payment") throw ApiError.conflict("Payment is not due for this request.");

  const { orderId, checkoutUrl } = await activeGateway.createOrder(requestId, request.fee);

  await prisma.paymentOrder.create({
    data: { requestId, gateway: activeGateway.name, gatewayOrderId: orderId, amount: request.fee },
  });
  await audit(req, "payment_order_created", { entity: "DegreeRequest", entityId: requestId, meta: { orderId } });

  return { checkoutUrl };
}

export async function handleWebhook(req: ExpressRequest, rawBody: Buffer, signatureHeader: string | undefined) {
  if (!activeGateway.verifyWebhookSignature(rawBody, signatureHeader)) {
    throw ApiError.forbidden("Invalid webhook signature.");
  }
  const { orderId, status } = activeGateway.parseWebhookPayload(rawBody);

  const order = await prisma.paymentOrder.findUnique({ where: { gatewayOrderId: orderId } });
  if (!order) throw ApiError.notFound("Unknown payment order.");

  // Idempotency: a webhook can legitimately arrive more than once (gateway
  // retries on timeout) — only ever process the first delivery.
  if (order.status !== "created") {
    await audit(req, "payment_webhook_received", { entity: "PaymentOrder", entityId: order.id, meta: { orderId, status, note: "duplicate, ignored" } });
    return { ok: true };
  }

  await prisma.paymentOrder.update({
    where: { id: order.id },
    data: { status, rawWebhookPayload: JSON.parse(rawBody.toString("utf8")), verifiedAt: new Date() },
  });
  await audit(req, "payment_webhook_received", { entity: "PaymentOrder", entityId: order.id, meta: { orderId, status } });

  if (status === "paid") {
    await advanceRequestPastPayment(req, order.requestId);
    await audit(req, "payment_verified", { entity: "DegreeRequest", entityId: order.requestId });
  } else {
    await audit(req, "payment_failed", { entity: "DegreeRequest", entityId: order.requestId });
  }

  return { ok: true };
}