import { redirect } from "next/navigation";
import { getLoginPathForRole, getSessionFromCookies } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function InterviewerRootPage() {
  const session = await getSessionFromCookies("interviewer");
  if (!session) {
    redirect(getLoginPathForRole("interviewer"));
  }
  redirect("/interviewer/dashboard");
}
