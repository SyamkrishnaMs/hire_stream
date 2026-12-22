import React from "react";
import { connectToDatabase } from "@/lib/mongodb";
import { User } from "@/models/User";
import { RoleAuthPage } from "@/components/RoleAuthPage";

export const dynamic = "force-dynamic";

export default async function InterviewerLoginPage({
  searchParams,
}: {
  searchParams?: { redirect?: string; code?: string; expired?: string };
}) {
  const rawCode =
    typeof searchParams?.code === "string" ? searchParams.code : "";
  const requestedCode = rawCode.trim().toUpperCase().replace(/\s+/g, "-");
  const expiredFlag = searchParams?.expired === "1";

  await connectToDatabase();

  let portalAvailable = false;
  let portalCheckReason: "none_exist" | "invalid_code" | "expired" | undefined;
  let portalCompanyName = "";

  if (expiredFlag && !requestedCode) {
    portalAvailable = false;
    portalCheckReason = "expired";
  } else if (requestedCode) {
    const matchedPortal = await User.findOne({
      role: "interviewer",
      portalCode: requestedCode,
    })
      .select("companyName portalExpired")
      .lean();

    if (matchedPortal) {
      portalCompanyName = matchedPortal.companyName || "";
      if (matchedPortal.portalExpired) {
        portalAvailable = false;
        portalCheckReason = "expired";
      } else {
        portalAvailable = true;
      }
    } else {
      portalAvailable = false;
      portalCheckReason = "invalid_code";
    }
  } else {
    const anyActivePortalExists = await User.exists({
      role: "interviewer",
      portalExpired: { $ne: true },
    });
    if (anyActivePortalExists) {
      portalAvailable = true;
    } else {
      const anyExpiredExists = await User.exists({
        role: "interviewer",
        portalExpired: true,
      });
      portalAvailable = false;
      portalCheckReason = anyExpiredExists ? "expired" : "none_exist";
    }
  }

  return (
    <RoleAuthPage
      role="interviewer"
      redirectPath={searchParams?.redirect}
      initialPortalCode={requestedCode}
      portalAvailable={portalAvailable}
      portalCheckReason={portalCheckReason}
      portalCompanyName={portalCompanyName}
    />
  );
}
