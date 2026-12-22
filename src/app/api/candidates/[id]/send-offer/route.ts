import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import { uploadBufferToCloudinary } from "@/lib/cloudinary";
import {
  buildCompanyCandidateFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import { syncHiringRecord } from "@/lib/hiring-records";
import { sendOfferLetterEmail } from "@/lib/mailer";
import { generateOfferLetterPdf } from "@/lib/pdf";
import { Candidate, type OfferChannel } from "@/models/Candidate";
import "@/models/User";

function buildOfferWhatsAppUrl(params: {
  phone: string;
  candidateName: string;
  position: string;
  companyName: string;
  salary: string;
  joiningDate: string;
  pdfUrl: string;
  hrName?: string;
  hrPhone?: string;
}): string | null {
  const digits = params.phone.replace(/\D/g, "");
  if (digits.length < 8) return null;

  const lines = [
    `Congratulations ${params.candidateName}!`,
    ``,
    `You have received an official offer from ${params.companyName} for the role of ${params.position}.`,
    `Annual Compensation: ${params.salary}`,
    `Joining Date: ${params.joiningDate}`,
  ];
  if (params.pdfUrl) {
    lines.push(``, `Offer Letter PDF: ${params.pdfUrl}`);
  }
  if (params.hrPhone) {
    lines.push(
      `HR WhatsApp: ${params.hrPhone}${params.hrName ? ` (${params.hrName})` : ""}`
    );
  }
  lines.push(``, `Please confirm your acceptance by replying to this message.`);

  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSessionFromCookies("hr");
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json(
        { error: "Invalid candidate ID." },
        { status: 400 }
      );
    }

    const body = (await req.json()) as {
      salary?: unknown;
      joiningDate?: unknown;
      position?: unknown;
      email?: unknown;
      emailSubject?: unknown;
      emailMessage?: unknown;
      sendEmail?: unknown;
      sendWhatsApp?: unknown;
    };

    const salary = typeof body.salary === "string" ? body.salary.trim() : "";
    const joiningDate =
      typeof body.joiningDate === "string" ? body.joiningDate.trim() : "";
    const customEmail =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const emailSubject =
      typeof body.emailSubject === "string" ? body.emailSubject.trim() : "";
    const emailMessage =
      typeof body.emailMessage === "string" ? body.emailMessage.trim() : "";
    const sendEmail = body.sendEmail !== false;
    const sendWhatsApp = body.sendWhatsApp !== false;

    if (!salary || !joiningDate) {
      return NextResponse.json(
        { error: "Salary package and joining date are required." },
        { status: 400 }
      );
    }

    if (sendEmail && customEmail && !/^\S+@\S+\.\S+$/.test(customEmail)) {
      return NextResponse.json(
        { error: "Please enter a valid recipient email address." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const scope = await resolveCompanyScope(session);
    if (!scope) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const candidate = await Candidate.findOne({
      _id: params.id,
      ...buildCompanyCandidateFilter(scope),
    });
    if (!candidate) {
      return NextResponse.json(
        { error: "Candidate not found." },
        { status: 404 }
      );
    }
    candidate.companyId = scope.companyObjectId;

    const companyName =
      scope.companyName ||
      candidate.companyName ||
      process.env.COMPANY_NAME ||
      "TalentBridge Technologies";
    const positionTitle =
      (typeof body.position === "string" && body.position.trim()) ||
      candidate.position ||
      candidate.techStack ||
      candidate.course ||
      "Candidate";

    const recipientEmail = customEmail || candidate.email;

    const pdfBuffer = await generateOfferLetterPdf({
      candidateName: candidate.fullName,
      candidateEmail: recipientEmail,
      position: positionTitle,
      salary,
      joiningDate,
      hrName: scope.userName || session.name,
      companyName,
    });

    let pdfUrl = candidate.offerLetter?.pdfUrl || "";
    let pdfPublicId = candidate.offerLetter?.pdfPublicId || "";
    let uploadWarning: string | undefined;

    try {
      const safeName =
        candidate.fullName.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 32) ||
        "candidate";
      const uploaded = await uploadBufferToCloudinary(pdfBuffer, {
        folder: "mock-interview/offer-letters",
        publicId: `Offer_${safeName}_${Date.now()}.pdf`,
        resourceType: "raw",
      });
      pdfUrl = uploaded.secureUrl;
      pdfPublicId = uploaded.publicId;
    } catch (uploadError) {
      console.error("Offer PDF Cloudinary upload warning:", uploadError);
      uploadWarning =
        "Offer PDF generated, but uploading to Cloudinary failed.";
    }

    const sentVia: OfferChannel[] = [];
    let emailSent = false;
    let emailWarning: string | undefined;

    if (sendEmail) {
      try {
        await sendOfferLetterEmail({
          to: recipientEmail,
          candidateName: candidate.fullName,
          position: positionTitle,
          pdfBuffer,
          pdfUrl,
          hrName: scope.userName || session.name,
          companyName,
          subject: emailSubject || undefined,
          customMessage: emailMessage || undefined,
        });
        sentVia.push("email");
        emailSent = true;
      } catch (mailError) {
        console.error("Offer email send warning:", mailError);
        emailWarning =
          mailError instanceof Error
            ? mailError.message
            : "SMTP email could not be sent.";
      }
    }

    const whatsappUrl = sendWhatsApp
      ? buildOfferWhatsAppUrl({
          phone: candidate.phone,
          candidateName: candidate.fullName,
          position: positionTitle,
          companyName,
          salary,
          joiningDate,
          pdfUrl,
          hrName: scope.userName || session.name,
          hrPhone: scope.userPhone,
        })
      : null;

    if (whatsappUrl) {
      sentVia.push("whatsapp");
    }

    candidate.companyName = companyName;
    candidate.status = "offered";
    candidate.offerLetter = {
      pdfUrl,
      pdfPublicId,
      salary,
      joiningDate,
      sentVia,
      sentAt: new Date(),
      sentBy: new mongoose.Types.ObjectId(session.userId),
    };
    await candidate.save();

    // Permanently store offered candidate + interviewer details in HiringRecord
    await syncHiringRecord(candidate, scope.companyObjectId);

    const populated = await Candidate.findOne({
      _id: candidate._id,
      ...buildCompanyCandidateFilter(scope),
    })
      .populate("marks.evaluatedBy", "name email livePhoto")
      .populate("offerLetter.sentBy", "name email")
      .lean();

    return NextResponse.json({
      candidate: populated,
      pdfUrl,
      whatsappUrl,
      emailSent,
      recipientEmail,
      emailWarning,
      uploadWarning,
    });
  } catch (error) {
    console.error("Send offer letter error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to send offer letter.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
