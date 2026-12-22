import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import { uploadBufferToCloudinary } from "@/lib/cloudinary";
import { Candidate } from "@/models/Candidate";
import "@/models/User";
import { getLocalCategorizedStack } from "@/lib/tech-stacks";
import {
  buildCompanyCandidateFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const scope = await resolveCompanyScope(session);
    if (!scope) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (scope.portalExpired) {
      return NextResponse.json(
        { error: "This interviewer portal has finished and expired." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const search = searchParams.get("search")?.trim();
    const course = searchParams.get("course")?.trim();
    const dateParam = searchParams.get("date")?.trim();

    const andConditions: Array<Record<string, unknown>> = [
      buildCompanyCandidateFilter(scope),
    ];

    if (
      status &&
      ["pending", "interviewed", "shortlisted", "offered", "rejected"].includes(
        status
      )
    ) {
      andConditions.push({ status });
    }

    if (course && course !== "all") {
      const courseRegex = new RegExp(
        `^${course.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        "i"
      );
      andConditions.push({
        $or: [{ course: courseRegex }, { techStack: courseRegex }],
      });
    }

    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      const start = new Date(`${dateParam}T00:00:00.000Z`);
      const end = new Date(`${dateParam}T23:59:59.999Z`);
      andConditions.push({
        $or: [
          { "marks.evaluatedAt": { $gte: start, $lte: end } },
          {
            "marks.evaluatedAt": { $exists: false },
            createdAt: { $gte: start, $lte: end },
          },
        ],
      });
    }

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      andConditions.push({
        $or: [
          { fullName: regex },
          { email: regex },
          { position: regex },
          { course: regex },
          { techStack: regex },
        ],
      });
    }

    const query: Record<string, unknown> =
      andConditions.length === 1 ? andConditions[0] : { $and: andConditions };

    const candidates = await Candidate.find(query)
      .populate("marks.evaluatedBy", "name email livePhoto")
      .populate("offerLetter.sentBy", "name email")
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({ candidates });
  } catch (error) {
    console.error("List candidates error:", error);
    return NextResponse.json(
      { error: "Failed to load candidates." },
      { status: 500 }
    );
  }
}

const MAX_RESUME_SIZE_BYTES = 8 * 1024 * 1024;
const ALLOWED_RESUME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const VALID_SOURCES = new Set(["manual", "cv_upload", "whatsapp"]);

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const scope = await resolveCompanyScope(session);
    if (!scope) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (scope.portalExpired) {
      return NextResponse.json(
        { error: "This interviewer portal has finished and expired." },
        { status: 403 }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    let fullName = "";
    let email = "";
    let phone = "";
    let course = "";
    let qualification = "";
    let techStack = "";
    let subTechnologies: string[] = [];
    let companyName = "";
    let position = "";
    let source = "manual";
    let resumeUrl = "";
    let resumePublicId = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      fullName = String(formData.get("fullName") || "").trim();
      email = String(formData.get("email") || "").trim().toLowerCase();
      phone = String(formData.get("phone") || "").trim();
      course = String(formData.get("course") || "").trim();
      qualification = String(formData.get("qualification") || "").trim();
      techStack = String(formData.get("techStack") || "").trim();
      const rawSubTech = String(formData.get("subTechnologies") || "").trim();
      if (rawSubTech) {
        try {
          const parsedArr = JSON.parse(rawSubTech);
          if (Array.isArray(parsedArr)) {
            subTechnologies = parsedArr
              .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
              .map((s) => s.trim());
          }
        } catch {
          subTechnologies = rawSubTech
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        }
      }
      companyName = String(formData.get("companyName") || "").trim();
      position = String(formData.get("position") || "").trim();
      const rawSource = String(formData.get("source") || "manual").trim();
      source = VALID_SOURCES.has(rawSource) ? rawSource : "manual";
      resumeUrl = String(formData.get("resumeUrl") || "").trim();
      resumePublicId = String(formData.get("resumePublicId") || "").trim();

      const file = formData.get("resume");
      if (file && file instanceof File && file.size > 0) {
        if (file.type && !ALLOWED_RESUME_TYPES.has(file.type.toLowerCase())) {
          return NextResponse.json(
            {
              error:
                "Supported resume formats: PDF, DOC, DOCX, TXT, PNG, JPG, or WEBP.",
            },
            { status: 400 }
          );
        }
        if (file.size > MAX_RESUME_SIZE_BYTES) {
          return NextResponse.json(
            { error: "Resume file size must be 8 MB or less." },
            { status: 400 }
          );
        }
        const buffer = Buffer.from(await file.arrayBuffer());
        const ext = file.name.split(".").pop()?.toLowerCase() || "pdf";
        const isImage = file.type.toLowerCase().startsWith("image/");
        const safeName = fullName.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30);
        const uploaded = await uploadBufferToCloudinary(buffer, {
          folder: "mock-interview/resumes",
          publicId: isImage
            ? `${safeName || "resume"}_${Date.now()}`
            : `${safeName || "resume"}_${Date.now()}.${ext}`,
          resourceType: isImage ? "image" : "raw",
        });
        resumeUrl = uploaded.secureUrl;
        resumePublicId = uploaded.publicId;
      }
    } else {
      const body = await req.json();
      fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
      email =
        typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      phone = typeof body.phone === "string" ? body.phone.trim() : "";
      course = typeof body.course === "string" ? body.course.trim() : "";
      qualification =
        typeof body.qualification === "string" ? body.qualification.trim() : "";
      techStack =
        typeof body.techStack === "string" ? body.techStack.trim() : "";
      if (Array.isArray(body.subTechnologies)) {
        subTechnologies = body.subTechnologies
          .filter((s: unknown): s is string => typeof s === "string" && s.trim().length > 0)
          .map((s: string) => s.trim());
      }
      companyName =
        typeof body.companyName === "string" ? body.companyName.trim() : "";
      position = typeof body.position === "string" ? body.position.trim() : "";
      const rawSource =
        typeof body.source === "string" ? body.source.trim() : "manual";
      source = VALID_SOURCES.has(rawSource) ? rawSource : "manual";
      resumeUrl =
        typeof body.resumeUrl === "string" ? body.resumeUrl.trim() : "";
      resumePublicId =
        typeof body.resumePublicId === "string"
          ? body.resumePublicId.trim()
          : "";
    }

    if (!fullName || !email || !phone) {
      return NextResponse.json(
        { error: "Full name, mobile number, and email address are required." },
        { status: 400 }
      );
    }

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid candidate email address." },
        { status: 400 }
      );
    }

    // Strictly bind candidate records to the authenticated companyId and HR/Company name
    companyName =
      scope.companyName ||
      companyName ||
      process.env.COMPANY_NAME ||
      "TalentBridge Technologies";

    // Auto-categorize tech stack if sub-technologies were not explicitly provided
    if (techStack && subTechnologies.length === 0) {
      const categorized = getLocalCategorizedStack(techStack);
      subTechnologies = categorized.subTechnologies;
    }

    const finalPosition = position || techStack || course || "Candidate";

    const candidate = await Candidate.create({
      companyId: scope.companyObjectId,
      fullName,
      email,
      phone,
      course,
      qualification,
      techStack,
      subTechnologies,
      companyName,
      position: finalPosition,
      source,
      resumeUrl,
      resumePublicId,
      status: "pending",
      createdBy: session.userId,
    });

    return NextResponse.json({ candidate }, { status: 201 });
  } catch (error) {
    console.error("Create candidate error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to create candidate.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
