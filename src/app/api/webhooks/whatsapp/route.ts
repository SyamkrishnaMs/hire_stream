import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { uploadBufferToCloudinary } from "@/lib/cloudinary";
import { parseCandidateCV } from "@/lib/cv-parser";
import { Candidate } from "@/models/Candidate";
import { User } from "@/models/User";

interface WhatsAppWebhookMessage {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
  document?: {
    id?: string;
    mime_type?: string;
    filename?: string;
    caption?: string;
  };
  image?: {
    id?: string;
    mime_type?: string;
    caption?: string;
  };
}

interface WhatsAppWebhookPayload {
  entry?: Array<{
    changes?: Array<{
      value?: {
        messages?: WhatsAppWebhookMessage[];
        contacts?: Array<{
          wa_id?: string;
          profile?: { name?: string };
        }>;
      };
    }>;
  }>;
}

function verifyMetaSignature(rawBody: string, headerValue: string | null): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!appSecret) return true; // Signature verification optional if secret is omitted
  if (!headerValue || !headerValue.startsWith("sha256=")) return false;

  const expected = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex");
  const received = headerValue.slice("sha256=".length);

  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "hex"),
      Buffer.from(received, "hex")
    );
  } catch {
    return false;
  }
}

async function downloadWhatsAppMedia(mediaId: string): Promise<{
  buffer: Buffer;
  mimeType: string;
}> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new Error("WHATSAPP_ACCESS_TOKEN is not configured.");
  }

  const metaRes = await fetch(`https://graph.facebook.com/v20.0/${mediaId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!metaRes.ok) {
    const errText = await metaRes.text().catch(() => "");
    throw new Error(
      `Failed to fetch WhatsApp media metadata (${metaRes.status}): ${errText.slice(0, 180)}`
    );
  }

  const metaData = (await metaRes.json()) as {
    url?: string;
    mime_type?: string;
  };
  if (!metaData.url) {
    throw new Error("WhatsApp media metadata did not include a download URL.");
  }

  const fileRes = await fetch(metaData.url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!fileRes.ok) {
    throw new Error(`Failed to download WhatsApp media (${fileRes.status}).`);
  }

  const arrayBuffer = await fileRes.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    mimeType:
      metaData.mime_type ||
      fileRes.headers.get("content-type") ||
      "application/octet-stream",
  };
}

function formatSenderPhone(waId: string): string {
  const digits = waId.replace(/\D/g, "");
  return digits ? `+${digits}` : "";
}

function inferExtensionFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("pdf")) return "pdf";
  if (lower.includes("wordprocessingml")) return "docx";
  if (lower.includes("msword")) return "doc";
  if (lower.includes("png")) return "png";
  if (lower.includes("webp")) return "webp";
  if (lower.includes("jpeg") || lower.includes("jpg")) return "jpg";
  if (lower.includes("plain")) return "txt";
  return "pdf";
}

/**
 * Meta WhatsApp Cloud API webhook verification handshake.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();

  if (mode === "subscribe" && expectedToken && token === expectedToken) {
    return new NextResponse(challenge || "", {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json(
    {
      error: expectedToken
        ? "Webhook verification token mismatch."
        : "WHATSAPP_VERIFY_TOKEN is not configured on the server.",
    },
    { status: 403 }
  );
}

/**
 * Receives incoming WhatsApp messages (document PDF/DOC/DOCX CVs, CV photos,
 * or text details), extracts candidate details via AI, uploads the CV to
 * Cloudinary, and saves the candidate record automatically.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-hub-signature-256");

    if (!verifyMetaSignature(rawBody, signature)) {
      return NextResponse.json(
        { error: "Invalid WhatsApp webhook signature." },
        { status: 401 }
      );
    }

    const payload = JSON.parse(rawBody) as WhatsAppWebhookPayload;
    const changes = payload.entry?.[0]?.changes || [];

    await connectToDatabase();

    const ownerUser =
      (await User.findOne({ role: "hr" }).sort({ createdAt: 1 }).select("_id").lean()) ||
      (await User.findOne({ role: "interviewer" })
        .sort({ createdAt: 1 })
        .select("_id")
        .lean());

    if (!ownerUser) {
      console.warn("WhatsApp webhook received CV but no HR/Interviewer user exists.");
      return NextResponse.json({
        ok: true,
        processed: 0,
        note: "No HR or Interviewer user account found to assign the candidate.",
      });
    }

    const createdIds: string[] = [];

    for (const change of changes) {
      const messages = change.value?.messages || [];
      const contacts = change.value?.contacts || [];

      for (const message of messages) {
        const senderWaId = message.from || "";
        const contactName =
          contacts.find((c) => c.wa_id === senderWaId)?.profile?.name?.trim() ||
          "";
        const senderPhone = formatSenderPhone(senderWaId);

        let buffer: Buffer | undefined;
        let mimeType = "";
        let fileName = "";
        let rawText = "";

        if (message.type === "document" && message.document?.id) {
          if (!process.env.WHATSAPP_ACCESS_TOKEN?.trim()) {
            continue;
          }
          const media = await downloadWhatsAppMedia(message.document.id);
          buffer = media.buffer;
          mimeType = message.document.mime_type || media.mimeType;
          fileName =
            message.document.filename ||
            `whatsapp_cv_${Date.now()}.${inferExtensionFromMime(mimeType)}`;
          rawText = message.document.caption || "";
        } else if (message.type === "image" && message.image?.id) {
          if (!process.env.WHATSAPP_ACCESS_TOKEN?.trim()) {
            continue;
          }
          const media = await downloadWhatsAppMedia(message.image.id);
          buffer = media.buffer;
          mimeType = message.image.mime_type || media.mimeType;
          fileName = `whatsapp_cv_${Date.now()}.${inferExtensionFromMime(mimeType)}`;
          rawText = message.image.caption || "";
        } else if (message.type === "text" && message.text?.body?.trim()) {
          rawText = message.text.body.trim();
        } else {
          continue;
        }

        let resumeUrl = "";
        let resumePublicId = "";
        if (buffer) {
          try {
            const isImage = mimeType.toLowerCase().startsWith("image/");
            const ext = inferExtensionFromMime(mimeType);
            const safeBase = fileName
              .replace(/\.[^/.]+$/, "")
              .replace(/[^a-zA-Z0-9_-]/g, "_")
              .slice(0, 32);

            const uploaded = await uploadBufferToCloudinary(buffer, {
              folder: "mock-interview/resumes",
              publicId: isImage
                ? `${safeBase || "wa_cv"}_${Date.now()}`
                : `${safeBase || "wa_cv"}_${Date.now()}.${ext}`,
              resourceType: isImage ? "image" : "raw",
            });
            resumeUrl = uploaded.secureUrl;
            resumePublicId = uploaded.publicId;
          } catch (uploadError) {
            console.error("WhatsApp CV Cloudinary upload failed:", uploadError);
          }
        }

        const parsed = await parseCandidateCV({
          buffer,
          mimeType,
          fileName,
          rawText: rawText || undefined,
        });

        // For plain text messages that carry no candidate cues at all, skip noise
        if (
          message.type === "text" &&
          !parsed.email &&
          !parsed.course &&
          !parsed.qualification
        ) {
          continue;
        }

        const fullName = parsed.fullName || contactName || "WhatsApp Candidate";
        const phone = parsed.phone || senderPhone || "Not provided";
        const email =
          parsed.email || `whatsapp.${senderWaId || Date.now()}@pending.local`;
        const course = parsed.course || "";
        const qualification = parsed.qualification || "";
        const position = parsed.position || course || "Candidate";

        const created = await Candidate.create({
          fullName,
          email,
          phone,
          course,
          qualification,
          position,
          source: "whatsapp",
          resumeUrl,
          resumePublicId,
          status: "pending",
          createdBy: ownerUser._id,
        });

        createdIds.push(created._id.toString());
      }
    }

    return NextResponse.json({
      ok: true,
      processed: createdIds.length,
      candidateIds: createdIds,
    });
  } catch (error) {
    console.error("WhatsApp webhook error:", error);
    return NextResponse.json(
      { error: "Failed to process WhatsApp webhook payload." },
      { status: 500 }
    );
  }
}
