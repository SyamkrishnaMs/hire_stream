import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import { getLoginPathForRole } from "@/lib/roles";
import {
  buildCompanyUserFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import { User } from "@/models/User";

const PORTAL_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function createPortalCodeCandidate(): string {
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += PORTAL_CODE_CHARS[bytes[i] % PORTAL_CODE_CHARS.length];
  }
  return `INT-${suffix}`;
}

async function generateUniquePortalCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = createPortalCodeCandidate();
    const exists = await User.exists({ portalCode: code });
    if (!exists) return code;
  }
  return `INT-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

function deriveDisplayNameFromEmail(email: string): string {
  const localPart = email.split("@")[0] || "Interviewer";
  const formatted = localPart
    .replace(/[._-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
  return formatted.length >= 2 ? formatted.slice(0, 80) : "Interviewer";
}

export async function GET() {
  try {
    const session = await getSessionFromCookies("hr");
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    const scope = await resolveCompanyScope(session);
    if (!scope) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [interviewers, hrUser] = await Promise.all([
      User.find({
        role: "interviewer",
        ...buildCompanyUserFilter(scope),
      })
        .select(
          "name email phone companyName portalCode portalActivated portalExpired portalFinishedAt activatedAt lastLoginAt livePhoto createdAt"
        )
        .sort({ createdAt: -1 })
        .lean(),
      User.findOne({ _id: scope.companyObjectId, role: "hr" })
        .select("name phone")
        .lean(),
    ]);

    // Ensure every existing interviewer portal has a persistent portal code.
    const enrichedInterviewers = await Promise.all(
      interviewers.map(async (item) => {
        if (item.portalCode && item.portalCode.trim()) {
          return item;
        }
        const generatedCode = await generateUniquePortalCode();
        await User.updateOne(
          { _id: item._id, ...buildCompanyUserFilter(scope) },
          { $set: { portalCode: generatedCode } }
        );
        return { ...item, portalCode: generatedCode };
      })
    );

    return NextResponse.json({
      interviewers: enrichedInterviewers,
      hrPhone: hrUser?.phone || "",
      hrName: hrUser?.name || session.name,
    });
  } catch (error) {
    console.error("List interviewers error:", error);
    return NextResponse.json(
      { error: "Failed to load interviewer portals." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromCookies("hr");
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const phoneDigits = phone.replace(/\D/g, "");
    const password = typeof body.password === "string" ? body.password : "";
    const submittedCompanyName =
      typeof body.companyName === "string" ? body.companyName.trim() : "";
    const submittedPortalCode =
      typeof body.portalCode === "string"
        ? body.portalCode.trim().toUpperCase().replace(/\s+/g, "-")
        : "";

    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid interviewer email address." },
        { status: 400 }
      );
    }

    if (!phone || phoneDigits.length < 8) {
      return NextResponse.json(
        {
          error:
            "Please provide a valid WhatsApp phone number (include country code, at least 8 digits).",
        },
        { status: 400 }
      );
    }

    if (!password || password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const scope = await resolveCompanyScope(session);
    if (!scope) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const hrUser = await User.findOne({
      _id: scope.companyObjectId,
      role: "hr",
    }).select("name phone companyName companyLogo companyLocation");
    const companyName = submittedCompanyName || hrUser?.companyName || "";

    if (!companyName || companyName.length < 2) {
      return NextResponse.json(
        { error: "Company name is required." },
        { status: 400 }
      );
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      const sameCompany =
        existingUser.role === "interviewer" &&
        String(existingUser.companyId || existingUser.createdByHr || "") ===
          scope.companyId;
      return NextResponse.json(
        {
          error: sameCompany
            ? "An interviewer portal already uses this email. Delete that portal first to reuse this email."
            : "An account with this email already exists.",
        },
        { status: 409 }
      );
    }

    let portalCode = submittedPortalCode;
    if (portalCode) {
      if (!/^[A-Z0-9-]{4,20}$/.test(portalCode)) {
        return NextResponse.json(
          {
            error:
              "Portal code must be 4–20 characters using letters, numbers, or hyphens.",
          },
          { status: 400 }
        );
      }
      const existingCode = await User.exists({ portalCode });
      if (existingCode) {
        return NextResponse.json(
          {
            error:
              "This portal code is already in use. Please enter a different one or leave blank to auto-generate.",
          },
          { status: 409 }
        );
      }
    } else {
      portalCode = await generateUniquePortalCode();
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const createdInterviewer = await User.create({
      name: deriveDisplayNameFromEmail(email),
      email,
      phone,
      password: hashedPassword,
      role: "interviewer",
      companyId: scope.companyObjectId,
      companyName,
      companyLogo: hrUser?.companyLogo || "",
      companyLocation: hrUser?.companyLocation,
      portalCode,
      portalActivated: false,
      createdByHr: scope.companyObjectId,
    });

    return NextResponse.json(
      {
        message: "Interviewer portal created successfully.",
        loginPath: getLoginPathForRole("interviewer"),
        hrPhone: hrUser?.phone || "",
        hrName: hrUser?.name || session.name,
        interviewer: {
          _id: createdInterviewer._id.toString(),
          name: createdInterviewer.name,
          email: createdInterviewer.email,
          phone: createdInterviewer.phone,
          companyName: createdInterviewer.companyName,
          portalCode: createdInterviewer.portalCode,
          portalActivated: createdInterviewer.portalActivated,
          activatedAt: createdInterviewer.activatedAt,
          lastLoginAt: createdInterviewer.lastLoginAt,
          createdAt: createdInterviewer.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create interviewer error:", error);
    const details =
      process.env.NODE_ENV !== "production" && error instanceof Error
        ? error.message
        : "Unable to create interviewer portal.";
    return NextResponse.json({ error: details }, { status: 500 });
  }
}
