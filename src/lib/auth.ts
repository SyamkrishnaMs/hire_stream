import { cookies } from "next/headers";
import {
  getAuthCookieNameForRole,
  HR_AUTH_COOKIE_NAME,
  INTERVIEWER_AUTH_COOKIE_NAME,
  verifyAuthToken,
  type SessionPayload,
  type UserRole,
} from "@/lib/jwt";

export * from "@/lib/jwt";

async function readVerifiedRoleCookie(
  role: UserRole
): Promise<SessionPayload | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(getAuthCookieNameForRole(role))?.value;
  if (!token) return null;

  const session = await verifyAuthToken(token);
  if (!session || session.role !== role) {
    return null;
  }
  return session;
}

/**
 * Reads and verifies the role-specific session cookie inside Server Components
 * or Route Handlers.
 * - Pass `role` ("hr" | "interviewer") to strictly verify that portal's cookie.
 * - Omit `role` to accept either an HR or Interviewer session (shared APIs).
 */
export async function getSessionFromCookies(
  role?: UserRole
): Promise<SessionPayload | null> {
  if (role) {
    return readVerifiedRoleCookie(role);
  }

  const cookieStore = cookies();
  const hrToken = cookieStore.get(HR_AUTH_COOKIE_NAME)?.value;
  if (hrToken) {
    const hrSession = await verifyAuthToken(hrToken);
    if (hrSession?.role === "hr") return hrSession;
  }

  const interviewerToken = cookieStore.get(INTERVIEWER_AUTH_COOKIE_NAME)?.value;
  if (interviewerToken) {
    const interviewerSession = await verifyAuthToken(interviewerToken);
    if (interviewerSession?.role === "interviewer") return interviewerSession;
  }

  return null;
}
