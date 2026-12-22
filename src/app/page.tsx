import { redirect } from "next/navigation";
import { getDashboardPathForRole, getSessionFromCookies } from "@/lib/auth";

export default async function HomePage() {
  const session = await getSessionFromCookies();
  if (session) {
    redirect(getDashboardPathForRole(session.role));
  }
  redirect("/login");
}
