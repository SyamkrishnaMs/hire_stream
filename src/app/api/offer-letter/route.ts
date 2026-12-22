import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import { uploadBufferToCloudinary } from "@/lib/cloudinary";
import { generateOfferLetterPdf } from "@/lib/pdf";
import { sendOfferLetterEmail } from "@/lib/mailer";
import { Candidate, type OfferChannel } from "@/models/Candidate";

async function sendViaWhatsAppCloudApi(params: {
  phoneDigits: string;
  candidateName: string;
  position: string;
  pdfUrl: string;
}): Promise<boolean> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) return false;

  const response = await fetch(
    `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: params.phoneDigits,
        type: "document",
        document: {
          link: params.pdfUrl,
          filename: `Offer_Letter_${params.candidateName.replace(/\s+/g, "_")}.pdf`,
          caption: `Congratulations ${params.candidateName}! Please find attached your Offer Letter for ${params.position}.`,
        },
      }),
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`WhatsApp Cloud API failed: ${errText}`);
  }
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromCookies("hr");
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const candidateId =
      typeof body.candidateId === "string" ? body.candidateId : "";
    const salary = typeof body.salary === "string" ? body.salary.trim() : "";
    const joiningDate =
      typeof body.joiningDate === "string" ? body.joiningDate.trim() : "";
    const channel: OfferChannel =
      body.channel === "whatsapp" ? "whatsapp" : "email";
    const overridePosition =
      typeof body.position === "string" ? body.position.trim() : "";

    if (!mongoose.Types.ObjectId.isValid(candidateId)) {
      return NextResponse.json(
        { error: "Valid candidateId is required." },
        { status: 400 }
      );
    }

    if (!salary || !joiningDate) {
      return NextResponse.json(
        { error: "Salary and joining date are required." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const candidate = await Candidate.findById(candidateId);
    if (!candidate) {
      return NextResponse.json(
        { error: "Candidate not found." },
        { status: 404 }
      );
    }

    const positionTitle = overridePosition || candidate.position;

    // 1. Generate PDF Buffer
    const pdfBuffer = await generateOfferLetterPdf({
      candidateName: candidate.fullName,
      candidateEmail: candidate.email,
      position: positionTitle,
      salary,
      joiningDate,
      hrName: session.name,
    });

    // 2. Upload PDF to Cloudinary
    const safeName = candidate.fullName
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 30);
    const uploadedPdf = await uploadBufferToCloudinary(pdfBuffer, {
      folder: "mock-interview/offer-letters",
      publicId: `Offer_Letter_${safeName}_${Date.now()}.pdf`,
      resourceType: "raw",
    });

    let whatsappUrl: string | undefined;
    let deliveryMethod: "email" | "whatsapp_cloud" | "whatsapp_link" = "email";

    // 3. Deliver via Email or WhatsApp
    if (channel === "email") {
      await sendOfferLetterEmail({
        to: candidate.email,
        candidateName: candidate.fullName,
        position: positionTitle,
        pdfBuffer,
        pdfUrl: uploadedPdf.secureUrl,
        hrName: session.name,
      });
      deliveryMethod = "email";
    } else {
      const phoneDigits = candidate.phone.replace(/\D/g, "");
      if (phoneDigits.length < 8) {
        return NextResponse.json(
          {
            error:
              "Candidate phone number must include country code and digits for WhatsApp delivery.",
          },
          { status: 400 }
        );
      }

      const sentDirectly = await sendViaWhatsAppCloudApi({
        phoneDigits,
        candidateName: candidate.fullName,
        position: positionTitle,
        pdfUrl: uploadedPdf.secureUrl,
      });

      if (sentDirectly) {
        deliveryMethod = "whatsapp_cloud";
      } else {
        const company =
          process.env.COMPANY_NAME || "TalentBridge Technologies";
        const message = encodeURIComponent(
          `Hello ${candidate.fullName}, congratulations! We are pleased to offer you the position of ${positionTitle} at ${company} (Compensation: ${salary}, Joining Date: ${joiningDate}). Download your official Offer Letter PDF here: ${uploadedPdf.secureUrl}`
        );
        whatsappUrl = `https://wa.me/${phoneDigits}?text=${message}`;
        deliveryMethod = "whatsapp_link";
      }
    }

    // 4. Persist Offer Letter metadata
    const existingChannels = candidate.offerLetter?.sentVia ?? [];
    const updatedChannels = existingChannels.includes(channel)
      ? existingChannels
      : [...existingChannels, channel];

    candidate.status = "offered";
    candidate.offerLetter = {
      pdfUrl: uploadedPdf.secureUrl,
      pdfPublicId: uploadedPdf.publicId,
      salary,
      joiningDate,
      sentVia: updatedChannels,
      sentAt: new Date(),
      sentBy: new mongoose.Types.ObjectId(session.userId),
    };

    await candidate.save();

    const populated = await Candidate.findById(candidate._id)
      .populate("marks.evaluatedBy", "name email")
      .populate("offerLetter.sentBy", "name email");

    return NextResponse.json({
      message: `Offer letter PDF generated and prepared via ${channel}.`,
      deliveryMethod,
      pdfUrl: uploadedPdf.secureUrl,
      whatsappUrl,
      candidate: populated,
    });
  } catch (error) {
    console.error("Offer letter error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to send offer letter.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
