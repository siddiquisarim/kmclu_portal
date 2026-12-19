import crypto from "node:crypto";
import type { PaymentGateway, CreateOrderResult, WebhookResult } from "./payments.gateway";

// Shared secret used only to sign/verify mock webhooks — never a real credential.
const MOCK_SECRET = "mock-gateway-dev-secret";

export function signMockPayload(payload: string): string {
  return crypto.createHmac("sha256", MOCK_SECRET).update(payload).digest("hex");
}

export class MockGateway implements PaymentGateway {
  readonly name = "mock";

  async createOrder(requestId: string, amount: number): Promise<CreateOrderResult> {
    const orderId = `mock_${crypto.randomUUID()}`;
    // Points at a simple local page where you manually click Success/Failure
    // instead of a real checkout — see payments.controller.ts's simulate handler.
    const checkoutUrl = `/api/payments/mock-checkout?orderId=${orderId}&requestId=${requestId}&amount=${amount}`;
    return { orderId, checkoutUrl };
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
    return { orderId: body.orderId, status: body.status === "paid" ? "paid" : "failed" };
  }
}

export const activeGateway = new MockGateway(); // swap for IciciGateway later — nothing else changes