import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectToDatabase } from "@/lib/mongodb";
import { User } from "@/models/User";
import {
  getAuthCookieNameForRole,
  getAuthCookieOptions,
  getDashboardPathForRole,
  signAuthToken,
  type UserRole,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_LIVE_PHOTO_BYTES = 3 * 1024 * 1024;
const DATA_URL_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const portalCode =
      typeof body.portalCode === "string"
        ? body.portalCode.trim().toUpperCase().replace(/\s+/g, "-")
        : "";
    const interviewerName =
      typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
    const livePhotoDataUrl =
      typeof body.livePhoto === "string" ? body.livePhoto.trim() : "";
    const selectedRole =
      body.role === "hr" || body.role === "interviewer"
        ? (body.role as UserRole)
        : undefined;

    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (!password || password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    if (
      selectedRole === "interviewer" &&
      !/^[A-Z0-9-]{4,20}$/.test(portalCode)
    ) {
      return NextResponse.json(
        {
          error:
            "A valid portal code (4–20 letters, numbers, or hyphens) is required.",
        },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      return NextResponse.json(
        { error: "Wrong email or password." },
        { status: 401 }
      );
    }

    if (selectedRole && user.role !== selectedRole) {
      return NextResponse.json(
        { error: "Wrong email or password." },
        { status: 401 }
      );
    }

    if (user.role === "interviewer") {
      if (user.portalExpired) {
        return NextResponse.json(
          {
            error:
              "This interviewer portal has finished and expired. You cannot join again. Please ask your HR Manager to create a new portal.",
          },
          { status: 403 }
        );
      }

      if (
        user.email.toLowerCase() !== email ||
        !user.portalCode ||
        !portalCode ||
        portalCode !== user.portalCode.toUpperCase()
      ) {
        return NextResponse.json(
          {
            error:
              "Invalid email or portal code. Please enter the exact details assigned by HR.",
          },
          { status: 401 }
        );
      }
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return NextResponse.json(
        { error: "Wrong email or password." },
        { status: 401 }
      );
    }

    if (user.role === "interviewer") {
      if (!livePhotoDataUrl) {
        return NextResponse.json(
          { error: "Please capture a live photo to sign in." },
          { status: 400 }
        );
      }

      const match = DATA_URL_IMAGE_RE.exec(livePhotoDataUrl);
      if (!match) {
        return NextResponse.json(
          { error: "Invalid live photo format. Please retake your photo." },
          { status: 400 }
        );
      }

      const photoBuffer = Buffer.from(match[2], "base64");
      if (photoBuffer.byteLength > MAX_LIVE_PHOTO_BYTES) {
        return NextResponse.json(
          { error: "Live photo is too large (max 3 MB). Please retake." },
          { status: 400 }
        );
      }

      const { uploadBufferToCloudinary } = await import("@/lib/cloudinary");
      const uploadedPhoto = await uploadBufferToCloudinary(photoBuffer, {
        folder: "mock-interview/interviewer-photos",
        publicId: `interviewer_${user._id.toString()}_${Date.now()}`,
        resourceType: "image",
      });
      user.livePhoto = uploadedPhoto.secureUrl;

      if (interviewerName.length >= 2) {
        user.name = interviewerName;
      }
      user.portalActivated = true;
      if (!user.activatedAt) {
        user.activatedAt = new Date();
      }
      user.lastLoginAt = new Date();
      await user.save();
    }

    // Ensure immutable companyId is present on the user document
    let resolvedCompanyId = user.companyId ? String(user.companyId) : "";
    if (!resolvedCompanyId) {
      if (user.role === "hr") {
        resolvedCompanyId = String(user._id);
      } else if (user.createdByHr) {
        resolvedCompanyId = String(user.createdByHr);
      }
      if (resolvedCompanyId) {
        await User.updateOne(
          {
            _id: user._id,
            $or: [{ companyId: { $exists: false } }, { companyId: null }],
          },
          { $set: { companyId: resolvedCompanyId } }
        );
      }
    }

    const sessionUser = {
      userId: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
      companyId: resolvedCompanyId || undefined,
    };

    const token = await signAuthToken(sessionUser);
    const redirectTo = getDashboardPathForRole(user.role);

    const response = NextResponse.json({
      message: "Login successful.",
      user: sessionUser,
      redirectTo,
    });

    response.cookies.set(
      getAuthCookieNameForRole(user.role),
      token,
      getAuthCookieOptions()
    );
    return response;
  } catch (error) {
    console.error("Login error:", error);
    const details =
      process.env.NODE_ENV !== "production" && error instanceof Error
        ? error.message
        : "Unable to sign in right now. Please check server configuration.";
    return NextResponse.json({ error: details }, { status: 500 });
  }
}
