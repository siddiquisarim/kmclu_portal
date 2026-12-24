import crypto from "node:crypto";
import { env } from "../../config/env";
import { kvGet, kvSet } from "../../lib/kv";
import type { CreateOrderResult, GatewayPaymentInfo, PaymentGateway, WebhookResult } from "./payments.gateway";

// Dev/staging only. The secret comes from MOCK_GATEWAY_SECRET, or is random
// per boot — it is no longer hard-coded in the repo, so nobody can sign a
// fake webhook from the source code.
const MOCK_SECRET = env.MOCK_GATEWAY_SECRET ?? crypto.randomBytes(32).toString("hex");

// What the simulated bank "knows": order -> outcome (in Redis when available,
// so it works across PM2 processes). Lets fetchStatus() do a real
// double-verification round trip in development and staging.
const OUTCOME_TTL = 3 * 86_400;

export function signMockPayload(payload: string): string {
  return crypto.createHmac("sha256", MOCK_SECRET).update(payload).digest("hex");
}

export async function recordMockOutcome(orderId: string, info: GatewayPaymentInfo) {
  await kvSet(`kmclu:mockpay:${orderId}`, JSON.stringify(info), OUTCOME_TTL);
}

export class MockGateway implements PaymentGateway {
  readonly name = "mock";

  async createOrder(_referenceId: string, amount: number): Promise<CreateOrderResult> {
    const orderId = `mock_${crypto.randomUUID()}`;
    await recordMockOutcome(orderId, { status: "pending", amount });
    return { orderId, checkoutUrl: `/api/payments/mock-checkout?orderId=${encodeURIComponent(orderId)}` };
  }

  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
    if (!signatureHeader) return false;
    const expected = signMockPayload(rawBody.toString("utf8"));
    try {
      return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signatureHeader, "hex"));
    } catch {
      return false;
    }
  }

  parseWebhookPayload(rawBody: Buffer): WebhookResult {
    const body = JSON.parse(rawBody.toString("utf8"));
    return {
      orderId: String(body.orderId),
      status: body.status === "paid" ? "paid" : "failed",
      amount: typeof body.amount === "number" ? body.amount : undefined,
      gatewayTxnId: body.txnId,
      bankRef: body.bankRef,
      paymentMode: body.mode,
    };
  }

  async fetchStatus(gatewayOrderId: string): Promise<GatewayPaymentInfo> {
    const raw = await kvGet(`kmclu:mockpay:${gatewayOrderId}`);
    return raw ? (JSON.parse(raw) as GatewayPaymentInfo) : { status: "pending" };
  }

  async initiateRefund(): Promise<{ refundId: string }> {
    return { refundId: `mockrefund_${crypto.randomUUID()}` };
  }
}

export const activeGateway: PaymentGateway = new MockGateway(); // swap for the real adapter — nothing else changes
