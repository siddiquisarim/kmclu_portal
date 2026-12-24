import { env, isProd } from "../../config/env";
import { logger } from "../../config/logger";

export interface SmsProvider {
  sendOtp(phone: string, otp: string): Promise<void>;
}

/** Dev only: never sends anything. Logs the OTP outside production so you can log in locally. */
class MockSmsProvider implements SmsProvider {
  async sendOtp(phone: string, otp: string) {
    if (isProd) throw new Error("Mock SMS provider used in production");
    logger.warn({ phone: maskForLog(phone), otp }, "[DEV] Mock SMS — OTP not actually sent");
  }
}

/**
 * Generic HTTP provider. Indian SMS needs a DLT-registered sender ID and
 * template, so ADAPT the request body/headers below to your provider
 * (NIC SMS gateway, MSG91, Gupshup, etc.). The OTP itself is never logged.
 */
class HttpSmsProvider implements SmsProvider {
  async sendOtp(phone: string, otp: string) {
    const res = await fetch(env.SMS_API_URL!, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(env.SMS_API_KEY ? { Authorization: `Bearer ${env.SMS_API_KEY}` } : {}),
      },
      body: JSON.stringify({
        to: normalisePhone(phone),
        sender: env.SMS_SENDER_ID,
        template_id: env.SMS_OTP_TEMPLATE_ID,
        // Must match the DLT-approved template text word for word.
        message: `${otp} is your OTP to log in to the KMCLU student portal. Valid for 5 minutes. Do not share it. -KMCLU`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      logger.error({ status: res.status, phone: maskForLog(phone) }, "SMS provider returned an error");
      throw new Error(`SMS provider error ${res.status}`);
    }
  }
}

export function normalisePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

export function maskPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return `******${digits.slice(-4)}`;
}

function maskForLog(raw: string) {
  return maskPhone(raw);
}

export const smsProvider: SmsProvider = env.SMS_PROVIDER === "http" ? new HttpSmsProvider() : new MockSmsProvider();
