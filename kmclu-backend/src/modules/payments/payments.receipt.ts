import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { prisma } from "../../lib/prisma";
import { ApiError } from "../../utils/apiError";

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number): string {
  return n < 20 ? ONES[n]! : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}

/** 1250 -> "One Thousand Two Hundred Fifty" (Indian grouping: thousand, lakh, crore). */
export function rupeesInWords(amount: number): string {
  if (amount === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(amount / 10_000_000);
  const lakh = Math.floor((amount % 10_000_000) / 100_000);
  const thousand = Math.floor((amount % 100_000) / 1000);
  const hundred = Math.floor((amount % 1000) / 100);
  const rest = amount % 100;
  if (crore) parts.push(`${rupeesInWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigits(rest));
  return parts.join(" ");
}

function ist(d: Date | null | undefined) {
  return d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: false }) + " IST" : "-";
}

const ascii = (s: string | null | undefined) => (s ?? "-").replace(/[^\x20-\x7E]/g, "?");

/** Builds the e-receipt PDF for a PAID order. */
export async function buildReceiptPdf(orderId: string): Promise<{ pdf: Buffer; filename: string }> {
  const order = await prisma.paymentOrder.findUnique({
    where: { id: orderId },
    include: { request: true, evaluationRequest: true },
  });
  if (!order || order.status !== "paid" || !order.receiptNo) throw ApiError.notFound("No receipt is available for this payment.");

  const payer = order.request
    ? { name: order.request.fullName, enrollment: order.request.enrollmentNo, purpose: order.request.serviceName, ref: order.request.trackingCode }
    : order.evaluationRequest
      ? {
          name: order.evaluationRequest.fullName,
          enrollment: order.evaluationRequest.enrollmentNo,
          purpose: `${order.evaluationRequest.type === "copy" ? "Answer-sheet copy" : "Challenge evaluation"} - ${order.evaluationRequest.paperCode} ${order.evaluationRequest.subjectName}`,
          ref: order.evaluationRequest.trackingCode,
        }
      : { name: "-", enrollment: "-", purpose: "-", ref: "-" };

  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]); // A4
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.06, 0.12, 0.28);
  let y = 780;

  page.drawText("KHWAJA MOINUDDIN CHISHTI LANGUAGE UNIVERSITY, LUCKNOW", { x: 60, y, size: 13, font: bold, color: navy });
  y -= 22;
  page.drawText("Fee Payment Receipt", { x: 60, y, size: 12, font: reg, color: navy });
  y -= 14;
  page.drawLine({ start: { x: 60, y }, end: { x: 535, y }, thickness: 1, color: navy });
  y -= 30;

  const rows: [string, string][] = [
    ["Receipt No.", order.receiptNo],
    ["Date of payment", ist(order.paidAt)],
    ["Received from", payer.name],
    ["Enrollment No.", payer.enrollment],
    ["Towards", payer.purpose],
    ["Application / tracking no.", payer.ref],
    ["Amount", `Rs. ${order.amount.toLocaleString("en-IN")}/-`],
    ["Amount in words", `Rupees ${rupeesInWords(order.amount)} Only`],
    ["Payment mode", order.paymentMode ?? "-"],
    ["Gateway order ID", order.gatewayOrderId],
    ["Gateway transaction ID", order.gatewayTxnId ?? "-"],
    ["Bank reference", order.bankRef ?? "-"],
  ];
  for (const [label, value] of rows) {
    page.drawText(label, { x: 60, y, size: 10.5, font: bold, color: navy });
    page.drawText(ascii(value).slice(0, 80), { x: 230, y, size: 10.5, font: reg });
    y -= 22;
  }
  y -= 20;
  page.drawText("This is a computer-generated receipt and does not require a signature.", { x: 60, y, size: 9, font: reg, color: rgb(0.35, 0.35, 0.35) });
  y -= 14;
  page.drawText(`Generated ${ist(new Date())}`, { x: 60, y, size: 9, font: reg, color: rgb(0.35, 0.35, 0.35) });

  doc.setTitle(`Receipt ${order.receiptNo}`);
  return { pdf: Buffer.from(await doc.save()), filename: `${order.receiptNo.replaceAll("/", "-")}.pdf` };
}
