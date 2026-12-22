import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface OfferLetterData {
  candidateName: string;
  candidateEmail: string;
  position: string;
  salary: string;
  joiningDate: string;
  hrName: string;
  companyName?: string;
}

function toWinAnsiSafe(value: string): string {
  return String(value || "")
    .replace(/₹/g, "INR ")
    .replace(/€|£|¥/g, (sym) =>
      sym === "€" ? "EUR " : sym === "£" ? "GBP " : "JPY "
    )
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/•/g, "*")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Generates a formatted Offer Letter PDF buffer using pdf-lib.
 */
export async function generateOfferLetterPdf(
  data: OfferLetterData
): Promise<Buffer> {
  const company = toWinAnsiSafe(
    data.companyName || process.env.COMPANY_NAME || "TalentBridge Technologies"
  );
  const candidateName = toWinAnsiSafe(data.candidateName);
  const candidateEmail = toWinAnsiSafe(data.candidateEmail);
  const position = toWinAnsiSafe(data.position);
  const salary = toWinAnsiSafe(data.salary);
  const joiningDate = toWinAnsiSafe(data.joiningDate);
  const hrName = toWinAnsiSafe(data.hrName);
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4

  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const primary = rgb(0.11, 0.25, 0.56);
  const darkText = rgb(0.12, 0.14, 0.18);
  const mutedText = rgb(0.38, 0.42, 0.49);

  // Header band
  page.drawRectangle({
    x: 0,
    y: 755,
    width: 595.28,
    height: 87,
    color: primary,
  });

  page.drawText(company.toUpperCase(), {
    x: 50,
    y: 798,
    size: 20,
    font: boldFont,
    color: rgb(1, 1, 1),
  });

  page.drawText("OFFICIAL OFFER OF EMPLOYMENT", {
    x: 50,
    y: 775,
    size: 10,
    font: regularFont,
    color: rgb(0.84, 0.9, 1),
  });

  const issueDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  let y = 710;

  page.drawText(`Date: ${issueDate}`, {
    x: 50,
    y,
    size: 10.5,
    font: regularFont,
    color: mutedText,
  });

  y -= 32;
  page.drawText(`Dear ${candidateName},`, {
    x: 50,
    y,
    size: 13,
    font: boldFont,
    color: darkText,
  });

  y -= 28;
  const introLines = [
    `Following your recent interview assessment and evaluation, we are pleased to`,
    `extend a formal offer of employment with ${company} for the position of`,
    `${position}.`,
  ];

  for (const line of introLines) {
    page.drawText(line, {
      x: 50,
      y,
      size: 11,
      font: regularFont,
      color: darkText,
    });
    y -= 18;
  }

  // Summary box
  y -= 18;
  page.drawRectangle({
    x: 50,
    y: y - 92,
    width: 495,
    height: 106,
    color: rgb(0.95, 0.97, 1),
    borderColor: rgb(0.78, 0.85, 0.96),
    borderWidth: 1,
  });

  const details: Array<[string, string]> = [
    ["Candidate Name:", candidateName],
    ["Candidate Email:", candidateEmail],
    ["Role / Position:", position],
    ["Annual Compensation:", salary],
    ["Proposed Joining Date:", joiningDate],
  ];

  let boxY = y - 10;
  for (const [label, value] of details) {
    page.drawText(label, {
      x: 68,
      y: boxY,
      size: 10.5,
      font: boldFont,
      color: primary,
    });
    page.drawText(value, {
      x: 215,
      y: boxY,
      size: 10.5,
      font: regularFont,
      color: darkText,
    });
    boxY -= 19;
  }

  y -= 125;
  const bodyLines = [
    "This offer is contingent upon verification of your submitted credentials and",
    "acceptance of company policies upon onboarding. Please confirm your acceptance",
    "by replying to this communication at your earliest convenience.",
    "",
    "We are excited to welcome you to the team and look forward to working together.",
  ];

  for (const line of bodyLines) {
    if (line) {
      page.drawText(line, {
        x: 50,
        y,
        size: 11,
        font: regularFont,
        color: darkText,
      });
    }
    y -= 18;
  }

  y -= 28;
  page.drawText("Sincerely,", {
    x: 50,
    y,
    size: 11,
    font: regularFont,
    color: mutedText,
  });

  y -= 24;
  page.drawText(hrName, {
    x: 50,
    y,
    size: 12,
    font: boldFont,
    color: darkText,
  });

  y -= 16;
  page.drawText(`HR Manager, ${company}`, {
    x: 50,
    y,
    size: 10.5,
    font: regularFont,
    color: mutedText,
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
