import { NextRequest, NextResponse } from "next/server";
import {
  getClearAuthCookieOptions,
  getLoginPathForRole,
  INTERVIEWER_AUTH_COOKIE_NAME,
  LEGACY_AUTH_COOKIE_NAME,
} from "@/lib/jwt";

/**
 * Clears stale interviewer auth cookies and redirects cleanly to /interviewer/login.
 * Used by Server Components when a portal is found to be expired or deleted in MongoDB.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const loginUrl = new URL(getLoginPathForRole("interviewer"), req.url);

  const code = searchParams.get("code")?.trim();
  const expired = searchParams.get("expired");

  if (code) {
    loginUrl.searchParams.set("code", code);
  }
  if (expired === "1") {
    loginUrl.searchParams.set("expired", "1");
  }

  const response = NextResponse.redirect(loginUrl);
  const clearOptions = getClearAuthCookieOptions();
  response.cookies.set(INTERVIEWER_AUTH_COOKIE_NAME, "", clearOptions);
  response.cookies.set(LEGACY_AUTH_COOKIE_NAME, "", clearOptions);
  return response;
}
