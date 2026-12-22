import nodemailer from "nodemailer";

export interface SendOfferEmailParams {
  to: string;
  candidateName: string;
  position: string;
  pdfBuffer: Buffer;
  pdfUrl: string;
  hrName: string;
  companyName?: string;
  subject?: string;
  customMessage?: string;
}

/**
 * Sends an offer letter email with the generated PDF attached.
 */
export async function sendOfferLetterEmail({
  to,
  candidateName,
  position,
  pdfBuffer,
  pdfUrl,
  hrName,
  companyName,
  subject,
  customMessage,
}: SendOfferEmailParams): Promise<void> {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;
  const company =
    companyName || process.env.COMPANY_NAME || "TalentBridge Technologies";

  if (!host || !user || !pass) {
    throw new Error(
      "SMTP configuration (SMTP_HOST, SMTP_USER, SMTP_PASS) is incomplete."
    );
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  const safeFilename = `Offer_Letter_${candidateName.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
  const emailSubject =
    subject?.trim() || `Offer of Employment: ${position} at ${company}`;
  const noteText = customMessage?.trim() || "";
  const escapedNoteHtml = noteText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");

  await transporter.sendMail({
    from,
    to,
    subject: emailSubject,
    text: [
      `Dear ${candidateName},`,
      "",
      `Congratulations! Following your interview assessment, we are pleased to offer you the position of ${position} at ${company}.`,
      ...(noteText ? ["", noteText] : []),
      "",
      `Your official Offer Letter PDF is attached to this email.${pdfUrl ? ` You can also download a copy here: ${pdfUrl}` : ""}`,
      "",
      `Best regards,`,
      `${hrName}`,
      `HR Manager, ${company}`,
    ].join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; color: #1e293b; line-height: 1.6; max-width: 600px;">
        <h2 style="color: #1d4ed8;">Congratulations, ${candidateName}!</h2>
        <p>Following your mock interview evaluation, we are pleased to extend an official offer for the position of <strong>${position}</strong> at <strong>${company}</strong>.</p>
        ${escapedNoteHtml ? `<p style="background:#f8fafc;border-left:3px solid #2563eb;padding:10px 14px;border-radius:4px;">${escapedNoteHtml}</p>` : ""}
        <p>Your Offer Letter PDF is attached to this email${pdfUrl ? `, or you can view it directly using the link below:` : "."}</p>
        ${pdfUrl ? `<p><a href="${pdfUrl}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">Download Offer Letter PDF</a></p>` : ""}
        <p style="margin-top:24px;">Best regards,<br/><strong>${hrName}</strong><br/>HR Manager, ${company}</p>
      </div>
    `,
    attachments: [
      {
        filename: safeFilename,
        content: pdfBuffer,
        contentType: "application/pdf",
      },
    ],
  });
}
