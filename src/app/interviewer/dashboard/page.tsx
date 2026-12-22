import React from "react";
import { redirect } from "next/navigation";
import { connectToDatabase } from "@/lib/mongodb";
import { getLoginPathForRole, getSessionFromCookies } from "@/lib/auth";
import { User } from "@/models/User";
import { DashboardHeader } from "@/components/DashboardHeader";
import { InterviewerDashboardClient } from "./InterviewerDashboardClient";

export const dynamic = "force-dynamic";

export default async function InterviewerDashboardPage() {
  const session = await getSessionFromCookies("interviewer");
  if (!session) {
    redirect(
      `${getLoginPathForRole("interviewer")}?redirect=/interviewer/dashboard`
    );
  }

  await connectToDatabase();
  const interviewerUser = await User.findOne({
    _id: session.userId,
    role: "interviewer",
  })
    .select(
      "name email phone companyId companyName companyLogo portalCode portalActivated portalExpired activatedAt livePhoto createdByHr"
    )
    .lean();

  if (!interviewerUser || interviewerUser.portalExpired) {
    const clearTarget = interviewerUser?.portalCode
      ? `/api/interviewer/clear-session?code=${encodeURIComponent(interviewerUser.portalCode)}&expired=1`
      : "/api/interviewer/clear-session?expired=1";
    redirect(clearTarget);
  }

  let companyName = interviewerUser?.companyName || "";
  const owningCompanyId = interviewerUser?.companyId || interviewerUser?.createdByHr;
  if (!companyName && owningCompanyId) {
    const hrUser = await User.findOne({
      _id: owningCompanyId,
      role: "hr",
    })
      .select("companyName")
      .lean();
    companyName = hrUser?.companyName || "";
  }
  if (!companyName) {
    companyName = process.env.COMPANY_NAME || "TalentBridge Technologies";
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/35 to-teal-50/40">
      <DashboardHeader
        userName={interviewerUser?.name || session.name}
        userEmail={interviewerUser?.email || session.email}
        role={session.role}
        companyName={companyName}
        companyLogo={interviewerUser?.companyLogo || ""}
      />
      <InterviewerDashboardClient
        interviewerName={interviewerUser?.name || session.name}
        interviewerEmail={interviewerUser?.email || session.email}
        interviewerPhone={interviewerUser?.phone || ""}
        companyName={companyName}
        portalCode={interviewerUser?.portalCode || ""}
        livePhoto={interviewerUser?.livePhoto || ""}
        activatedAt={
          interviewerUser?.activatedAt
            ? new Date(interviewerUser.activatedAt).toISOString()
            : ""
        }
      />
    </div>
  );
}
