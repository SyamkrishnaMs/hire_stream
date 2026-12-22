import { NextRequest, NextResponse } from "next/server";
import {
  getClearAuthCookieOptions,
  HR_AUTH_COOKIE_NAME,
  INTERVIEWER_AUTH_COOKIE_NAME,
  LEGACY_AUTH_COOKIE_NAME,
  type UserRole,
} from "@/lib/auth";

const CLEAR_COOKIE_OPTIONS = getClearAuthCookieOptions();

export async function POST(req: NextRequest) {
  let role: UserRole | undefined;
  try {
    const body = await req.json();
    if (body?.role === "hr" || body?.role === "interviewer") {
      role = body.role;
    }
  } catch {
    // No JSON body provided; clear both role cookies
  }

  const response = NextResponse.json({ message: "Logged out successfully." });

  if (role === "hr") {
    response.cookies.set(HR_AUTH_COOKIE_NAME, "", CLEAR_COOKIE_OPTIONS);
  } else if (role === "interviewer") {
    response.cookies.set(
      INTERVIEWER_AUTH_COOKIE_NAME,
      "",
      CLEAR_COOKIE_OPTIONS
    );
  } else {
    response.cookies.set(HR_AUTH_COOKIE_NAME, "", CLEAR_COOKIE_OPTIONS);
    response.cookies.set(
      INTERVIEWER_AUTH_COOKIE_NAME,
      "",
      CLEAR_COOKIE_OPTIONS
    );
  }

  // Always clear the legacy shared cookie if present
  response.cookies.set(LEGACY_AUTH_COOKIE_NAME, "", CLEAR_COOKIE_OPTIONS);

  return response;
}
