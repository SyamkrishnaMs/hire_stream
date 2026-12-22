import { NextRequest, NextResponse } from "next/server";
import {
  getClearAuthCookieOptions,
  getDashboardPathForRole,
  getLoginPathForRole,
  HR_AUTH_COOKIE_NAME,
  INTERVIEWER_AUTH_COOKIE_NAME,
  LEGACY_AUTH_COOKIE_NAME,
  verifyAuthToken,
  type SessionPayload,
  type UserRole,
} from "@/lib/jwt";

async function getRoleSessionFromRequest(
  req: NextRequest,
  role: UserRole
): Promise<SessionPayload | null> {
  const cookieName =
    role === "hr" ? HR_AUTH_COOKIE_NAME : INTERVIEWER_AUTH_COOKIE_NAME;
  const token = req.cookies.get(cookieName)?.value;
  if (!token) return null;

  const session = await verifyAuthToken(token);
  if (!session || session.role !== role) {
    return null;
  }
  return session;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isHrLoginRoute = pathname === "/login";
  const isInterviewerLoginRoute = pathname === "/interviewer/login";
  const isHrRoute = pathname.startsWith("/hr");
  const isInterviewerRoute =
    pathname.startsWith("/interviewer") && !isInterviewerLoginRoute;

  if (isHrRoute) {
    const hrSession = await getRoleSessionFromRequest(req, "hr");
    if (!hrSession) {
      const loginUrl = new URL(getLoginPathForRole("hr"), req.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (isInterviewerRoute) {
    const interviewerSession = await getRoleSessionFromRequest(
      req,
      "interviewer"
    );
    if (!interviewerSession) {
      const loginUrl = new URL(getLoginPathForRole("interviewer"), req.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (isHrLoginRoute) {
    const hrSession = await getRoleSessionFromRequest(req, "hr");
    if (hrSession) {
      return NextResponse.redirect(
        new URL(getDashboardPathForRole("hr"), req.url)
      );
    }
  }

  if (isInterviewerLoginRoute) {
    const expiredFlag = req.nextUrl.searchParams.get("expired") === "1";
    const hasPortalCode = Boolean(req.nextUrl.searchParams.get("code")?.trim());

    // Never bounce back to /interviewer/dashboard when visiting an expired link
    // or explicitly opening a new portal code link. Always clear stale tokens on expired=1.
    if (expiredFlag) {
      const response = NextResponse.next();
      const clearOptions = getClearAuthCookieOptions();
      response.cookies.set(INTERVIEWER_AUTH_COOKIE_NAME, "", clearOptions);
      response.cookies.set(LEGACY_AUTH_COOKIE_NAME, "", clearOptions);
      return response;
    }

    if (hasPortalCode) {
      return NextResponse.next();
    }

    const interviewerSession = await getRoleSessionFromRequest(
      req,
      "interviewer"
    );
    if (interviewerSession) {
      return NextResponse.redirect(
        new URL(getDashboardPathForRole("interviewer"), req.url)
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/hr/:path*", "/interviewer/:path*", "/login"],
};
