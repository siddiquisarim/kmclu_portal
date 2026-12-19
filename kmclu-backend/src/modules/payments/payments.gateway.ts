export type CreateOrderResult = { orderId: string; checkoutUrl: string };
export type WebhookResult = { orderId: string; status: "paid" | "failed" };

export interface PaymentGateway {
  readonly name: string;
  createOrder(requestId: string, amount: number): Promise<CreateOrderResult>;
  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean;
  parseWebhookPayload(rawBody: Buffer): WebhookResult;
}