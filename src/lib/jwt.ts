import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "@/lib/roles";

export {
  getDashboardPathForRole,
  getLoginPathForRole,
  type UserRole,
} from "@/lib/roles";

export const HR_AUTH_COOKIE_NAME = "hr_auth_token";
export const INTERVIEWER_AUTH_COOKIE_NAME = "interviewer_auth_token";
export const LEGACY_AUTH_COOKIE_NAME = "auth_token";

export function getAuthCookieNameForRole(role: UserRole): string {
  return role === "hr" ? HR_AUTH_COOKIE_NAME : INTERVIEWER_AUTH_COOKIE_NAME;
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  companyId?: string;
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "JWT_SECRET must be defined in environment variables (at least 16 characters)."
    );
  }
  return new TextEncoder().encode(secret);
}

/**
 * Signs a 7-day HS256 JWT token compatible with both Edge Middleware and Node API routes.
 */
export async function signAuthToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

/**
 * Verifies an auth JWT and returns the typed session payload or null when invalid.
 */
export async function verifyAuthToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      (payload.role !== "hr" && payload.role !== "interviewer")
    ) {
      return null;
    }

    return {
      userId: payload.userId,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      companyId:
        typeof payload.companyId === "string" ? payload.companyId : undefined,
    };
  } catch {
    return null;
  }
}

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
  };
}

export function getClearAuthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
    expires: new Date(0),
  };
}
