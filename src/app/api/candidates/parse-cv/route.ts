import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { uploadBufferToCloudinary } from "@/lib/cloudinary";
import { getCvParserStatus, parseCandidateCV } from "@/lib/cv-parser";

const MAX_CV_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB (supports WhatsApp CV images & PDFs)
const ALLOWED_CV_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const ALLOWED_CV_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "txt",
  "jpg",
  "jpeg",
  "png",
  "webp",
]);

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(getCvParserStatus());
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const contentType = req.headers.get("content-type") || "";
    let fileBuffer: Buffer | undefined;
    let fileName = "";
    let mimeType = "";
    let rawText = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const textEntry = formData.get("text");
      if (typeof textEntry === "string") {
        rawText = textEntry.trim();
      }

      const fileEntry = formData.get("file");
      if (fileEntry && fileEntry instanceof File && fileEntry.size > 0) {
        if (fileEntry.size > MAX_CV_SIZE_BYTES) {
          return NextResponse.json(
            { error: "CV file size must be 8 MB or less." },
            { status: 400 }
          );
        }

        const ext = fileEntry.name.split(".").pop()?.toLowerCase() || "";
        const typeAllowed =
          fileEntry.type && ALLOWED_CV_MIME_TYPES.has(fileEntry.type.toLowerCase());
        const extAllowed = ALLOWED_CV_EXTENSIONS.has(ext);

        if (!typeAllowed && !extAllowed) {
          return NextResponse.json(
            {
              error:
                "Supported formats: PDF, DOC, DOCX, TXT, PNG, JPG, or WEBP.",
            },
            { status: 400 }
          );
        }

        fileBuffer = Buffer.from(await fileEntry.arrayBuffer());
        fileName = fileEntry.name;
        mimeType = fileEntry.type || "";
      }
    } else {
      const body = (await req.json()) as { text?: unknown };
      rawText = typeof body.text === "string" ? body.text.trim() : "";
    }

    if (!fileBuffer && !rawText) {
      return NextResponse.json(
        {
          error:
            "Please upload a CV file (PDF, DOC, DOCX, or image) or paste CV / WhatsApp message text.",
        },
        { status: 400 }
      );
    }

    let resumeUrl = "";
    let resumePublicId = "";
    let uploadWarning: string | undefined;

    if (fileBuffer) {
      try {
        const ext = fileName.split(".").pop()?.toLowerCase() || "pdf";
        const baseName =
          fileName
            .replace(/\.[^/.]+$/, "")
            .replace(/[^a-zA-Z0-9_-]/g, "_")
            .slice(0, 35) || "cv";
        const isImage = mimeType.toLowerCase().startsWith("image/");

        const uploaded = await uploadBufferToCloudinary(fileBuffer, {
          folder: "mock-interview/resumes",
          publicId: isImage
            ? `${baseName}_${Date.now()}`
            : `${baseName}_${Date.now()}.${ext}`,
          resourceType: isImage ? "image" : "raw",
        });
        resumeUrl = uploaded.secureUrl;
        resumePublicId = uploaded.publicId;
      } catch (uploadError) {
        console.error("CV upload during parse warning:", uploadError);
        uploadWarning =
          "Details were extracted, but uploading the CV file to Cloudinary failed. You can still review and save the candidate details.";
      }
    }

    const parsed = await parseCandidateCV({
      buffer: fileBuffer,
      mimeType,
      fileName,
      rawText: rawText || undefined,
    });

    return NextResponse.json({
      parsed,
      resumeUrl,
      resumePublicId,
      uploadWarning,
      status: getCvParserStatus(),
    });
  } catch (error) {
    console.error("Parse CV error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to parse CV.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
