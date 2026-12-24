export type CreateOrderResult = { orderId: string; checkoutUrl: string };

/** What the gateway says about a payment. Amount is in whole rupees, like PaymentOrder.amount. */
export type GatewayPaymentInfo = {
  status: "paid" | "failed" | "pending";
  amount?: number;
  gatewayTxnId?: string;
  bankRef?: string;
  paymentMode?: string;
};

export type WebhookResult = GatewayPaymentInfo & { orderId: string; status: "paid" | "failed" };

/**
 * Contract every real gateway adapter (ICICI Eazypay, SBIePay, PayU, Razorpay…)
 * must implement. Nothing outside payments.gateway.*.ts knows which one is active.
 */
export interface PaymentGateway {
  readonly name: string;
  createOrder(referenceId: string, amount: number): Promise<CreateOrderResult>;
  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean;
  parseWebhookPayload(rawBody: Buffer): WebhookResult;
  /** Server-to-server status inquiry ("double verification"). Called before any order is marked paid. */
  fetchStatus(gatewayOrderId: string): Promise<GatewayPaymentInfo>;
  /** Asks the gateway to refund. Returns the gateway's refund reference. */
  initiateRefund(input: { gatewayOrderId: string; gatewayTxnId: string | null; amount: number; reason: string }): Promise<{ refundId: string }>;
}
