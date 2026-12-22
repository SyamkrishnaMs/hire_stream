import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectToDatabase } from "@/lib/mongodb";
import { uploadBufferToCloudinary } from "@/lib/cloudinary";
import { User, type CompanyLocation } from "@/models/User";
import {
  getAuthCookieOptions,
  getDashboardPathForRole,
  HR_AUTH_COOKIE_NAME,
  signAuthToken,
  type UserRole,
} from "@/lib/auth";

interface ParsedRegistrationInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  department: string;
  role: UserRole;
  companyName: string;
  registrationNumber: string;
  companyLogoUrl: string;
  companyLogoFile: File | null;
  companyLocation: CompanyLocation;
}

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/svg+xml",
  "image/gif",
]);

function parseCoordinate(value: unknown, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

async function parseRegistrationBody(
  req: NextRequest
): Promise<ParsedRegistrationInput> {
  const contentType = req.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const logoEntry = formData.get("companyLogo");
    const companyLogoFile =
      logoEntry && logoEntry instanceof File && logoEntry.size > 0
        ? logoEntry
        : null;

    return {
      name: String(formData.get("name") || "").trim(),
      email: String(formData.get("email") || "").trim().toLowerCase(),
      phone: String(formData.get("phone") || "").trim(),
      password: String(formData.get("password") || ""),
      department: String(formData.get("department") || "").trim(),
      role: String(formData.get("role") || "hr") as UserRole,
      companyName: String(formData.get("companyName") || "").trim(),
      registrationNumber: String(
        formData.get("registrationNumber") || ""
      ).trim(),
      companyLogoUrl: String(formData.get("companyLogoUrl") || "").trim(),
      companyLogoFile,
      companyLocation: {
        address: String(formData.get("locationAddress") || "").trim(),
        lat: parseCoordinate(formData.get("locationLat"), 28.6139),
        lng: parseCoordinate(formData.get("locationLng"), 77.209),
      },
    };
  }

  const body = await req.json();
  const loc =
    body.companyLocation && typeof body.companyLocation === "object"
      ? body.companyLocation
      : {};

  return {
    name: typeof body.name === "string" ? body.name.trim() : "",
    email:
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "",
    phone: typeof body.phone === "string" ? body.phone.trim() : "",
    password: typeof body.password === "string" ? body.password : "",
    department:
      typeof body.department === "string" ? body.department.trim() : "",
    role: (body.role || "hr") as UserRole,
    companyName:
      typeof body.companyName === "string" ? body.companyName.trim() : "",
    registrationNumber:
      typeof body.registrationNumber === "string"
        ? body.registrationNumber.trim()
        : "",
    companyLogoUrl:
      typeof body.companyLogo === "string" ? body.companyLogo.trim() : "",
    companyLogoFile: null,
    companyLocation: {
      address: typeof loc.address === "string" ? loc.address.trim() : "",
      lat: parseCoordinate(loc.lat, 28.6139),
      lng: parseCoordinate(loc.lng, 77.209),
    },
  };
}

export async function POST(req: NextRequest) {
  try {
    const input = await parseRegistrationBody(req);

    if (input.role !== "hr") {
      return NextResponse.json(
        {
          error:
            "Interviewer portals can only be created by an HR Manager from the HR Dashboard.",
        },
        { status: 403 }
      );
    }

    if (!input.name || input.name.length < 2) {
      return NextResponse.json(
        { error: "Name must be at least 2 characters." },
        { status: 400 }
      );
    }

    if (!input.email || !/^\S+@\S+\.\S+$/.test(input.email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const phoneDigits = input.phone.replace(/\D/g, "");
    if (!input.phone || phoneDigits.length < 8) {
      return NextResponse.json(
        {
          error:
            "Please provide a valid HR WhatsApp number (include country code, at least 8 digits).",
        },
        { status: 400 }
      );
    }

    if (!input.password || input.password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    if (!input.companyName || input.companyName.length < 2) {
      return NextResponse.json(
        { error: "Company name is required." },
        { status: 400 }
      );
    }

    if (!input.registrationNumber || input.registrationNumber.length < 2) {
      return NextResponse.json(
        { error: "Company registration number is required." },
        { status: 400 }
      );
    }

    if (!input.companyLocation.address) {
      return NextResponse.json(
        { error: "Please select or enter the company location on the map." },
        { status: 400 }
      );
    }

    if (input.companyLogoFile) {
      if (input.companyLogoFile.size > MAX_LOGO_BYTES) {
        return NextResponse.json(
          { error: "Company logo must be 2 MB or less." },
          { status: 400 }
        );
      }
      if (
        input.companyLogoFile.type &&
        !ALLOWED_LOGO_TYPES.has(input.companyLogoFile.type)
      ) {
        return NextResponse.json(
          { error: "Company logo must be an image (PNG, JPG, WEBP, or SVG)." },
          { status: 400 }
        );
      }
    }

    await connectToDatabase();

    const existingUser = await User.findOne({ email: input.email });
    if (existingUser) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    let companyLogo = input.companyLogoUrl;
    if (input.companyLogoFile) {
      const buffer = Buffer.from(await input.companyLogoFile.arrayBuffer());
      const safeCompany = input.companyName
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .slice(0, 24);
      const uploaded = await uploadBufferToCloudinary(buffer, {
        folder: "mock-interview/company-logos",
        publicId: `${safeCompany || "logo"}_${Date.now()}`,
        resourceType: "image",
      });
      companyLogo = uploaded.secureUrl;
    }

    const hashedPassword = await bcrypt.hash(input.password, 12);
    const createdUser = await User.create({
      name: input.name,
      email: input.email,
      phone: input.phone,
      password: hashedPassword,
      role: "hr",
      department: input.department,
      companyName: input.companyName,
      companyLogo,
      registrationNumber: input.registrationNumber,
      companyLocation: input.companyLocation,
    });

    // Root HR account's own _id is the immutable tenant companyId
    createdUser.companyId = createdUser._id as typeof createdUser.companyId;
    await createdUser.save();

    const sessionUser = {
      userId: String(createdUser._id),
      email: createdUser.email,
      name: createdUser.name,
      role: createdUser.role,
      companyId: String(createdUser._id),
    };

    const token = await signAuthToken(sessionUser);
    const redirectTo = getDashboardPathForRole(createdUser.role);

    const response = NextResponse.json(
      {
        message: "Account created successfully.",
        user: sessionUser,
        redirectTo,
      },
      { status: 201 }
    );

    response.cookies.set(HR_AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    return response;
  } catch (error) {
    console.error("Register error:", error);
    const details =
      process.env.NODE_ENV !== "production" && error instanceof Error
        ? error.message
        : "Unable to create account right now.";
    return NextResponse.json({ error: details }, { status: 500 });
  }
}
