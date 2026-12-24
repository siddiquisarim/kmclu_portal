import fs from "node:fs";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

/**
 * Returns the scanned answer sheet as a PDF with the student's enrollment
 * number and the download time stamped on every page. Discourages sharing
 * and makes any leaked copy traceable to the account that downloaded it.
 *
 * `text` must be plain ASCII (the built-in Helvetica font has no Devanagari).
 */
export async function watermarkedPdf(filePath: string, mimeType: string, text: string): Promise<Buffer> {
  const bytes = await fs.promises.readFile(filePath);

  let doc: PDFDocument;
  if (mimeType === "application/pdf") {
    doc = await PDFDocument.load(bytes);
  } else {
    doc = await PDFDocument.create();
    const image = mimeType === "image/png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    const page = doc.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }

  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const unitWidth = font.widthOfTextAtSize(text, 1);
    const angle = 35;
    const cos = Math.cos((angle * Math.PI) / 180);
    const sin = Math.sin((angle * Math.PI) / 180);

    // Footer line, shrunk to fit the page width
    const footerSize = Math.min(Math.max(8, Math.min(width, height) / 45), (width - 32) / unitWidth);
    page.drawText(text, { x: 16, y: 10, size: footerSize, font, color: rgb(0.6, 0, 0), opacity: 0.85 });

    // Faint diagonal stamp, sized to stay inside the page and centred
    const diagSize = Math.min((width * 0.85) / (unitWidth * cos), (height * 0.85) / (unitWidth * sin));
    const diagLen = unitWidth * diagSize;
    page.drawText(text, {
      x: (width - diagLen * cos) / 2,
      y: (height - diagLen * sin) / 2,
      size: diagSize,
      font,
      color: rgb(0.45, 0.45, 0.45),
      opacity: 0.16,
      rotate: degrees(angle),
    });
  }

  doc.setTitle("KMCLU answer sheet copy");
  doc.setProducer("KMCLU Portal");
  return Buffer.from(await doc.save());
}
