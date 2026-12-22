export type UserRole = "hr" | "interviewer";

export function getDashboardPathForRole(role: UserRole): string {
  return role === "hr" ? "/hr/dashboard" : "/interviewer/dashboard";
}

export function getLoginPathForRole(role: UserRole): string {
  return role === "hr" ? "/login" : "/interviewer/login";
}
