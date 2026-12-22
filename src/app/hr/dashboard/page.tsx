import React from "react";
import { redirect } from "next/navigation";
import { connectToDatabase } from "@/lib/mongodb";
import { getLoginPathForRole, getSessionFromCookies } from "@/lib/auth";
import { User } from "@/models/User";
import { DashboardHeader } from "@/components/DashboardHeader";
import { HrDashboardClient } from "./HrDashboardClient";

export const dynamic = "force-dynamic";

export default async function HrDashboardPage() {
  const session = await getSessionFromCookies("hr");
  if (!session) {
    redirect(`${getLoginPathForRole("hr")}?redirect=/hr/dashboard`);
  }

  await connectToDatabase();
  const hrUser = await User.findById(session.userId)
    .select(
      "name email phone companyName companyLogo registrationNumber companyLocation"
    )
    .lean();

  const hrPhone = hrUser?.phone || "";
  const companyName = hrUser?.companyName || "";
  const companyLogo = hrUser?.companyLogo || "";
  const registrationNumber = hrUser?.registrationNumber || "";
  const companyLocationAddress = hrUser?.companyLocation?.address || "";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-sky-50/50">
      <DashboardHeader
        userName={hrUser?.name || session.name}
        userEmail={hrUser?.email || session.email}
        role={session.role}
        companyName={companyName}
        companyLogo={companyLogo}
      />
      <HrDashboardClient
        hrName={hrUser?.name || session.name}
        hrPhone={hrPhone}
        companyName={companyName}
        companyLogo={companyLogo}
        registrationNumber={registrationNumber}
        companyLocationAddress={companyLocationAddress}
      />
    </div>
  );
}
