import React from "react";
import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { connectToDatabase } from "@/lib/mongodb";
import { getLoginPathForRole, getSessionFromCookies } from "@/lib/auth";
import {
  buildCompanyCandidateFilter,
  buildCompanyUserFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import {
  formatInterviewDateLabel,
  getInterviewDateKey,
  parseInterviewSessionId,
  UNASSIGNED_INTERVIEWER_KEY,
} from "@/lib/interview-grouping";
import { Candidate } from "@/models/Candidate";
import { User } from "@/models/User";
import { DashboardHeader } from "@/components/DashboardHeader";
import type { CandidateDTO } from "@/types/candidate";
import { InterviewSessionDetailClient } from "./InterviewSessionDetailClient";

export const dynamic = "force-dynamic";

export default async function InterviewSessionDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await getSessionFromCookies("hr");
  if (!session) {
    redirect(
      `${getLoginPathForRole("hr")}?redirect=/hr/interviews/${encodeURIComponent(params.id)}`
    );
  }

  await connectToDatabase();

  const hrUser = await User.findById(session.userId)
    .select("name email companyName companyLogo")
    .lean();

  const scope = await resolveCompanyScope(session);
  if (!scope) {
    redirect(getLoginPathForRole("hr"));
  }

  const companyName = hrUser?.companyName || scope.companyName || "";
  const companyLogo = hrUser?.companyLogo || "";

  const decodedId = decodeURIComponent(params.id || "").trim();
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(decodedId);
  const parsed = isDateOnly ? null : parseInterviewSessionId(decodedId);

  let interviewerInfo = {
    id: UNASSIGNED_INTERVIEWER_KEY,
    name: isDateOnly ? "All Interviewers" : "Unassigned / Pending",
    email: "",
    phone: "",
    photo: "",
    portalCode: "",
  };
  let dateKey = "";
  let dateLabel = "Interview Details";
  let sessionCandidates: CandidateDTO[] = [];
  let notFoundSession = false;

  if (!isDateOnly && !parsed) {
    notFoundSession = true;
  } else {
    dateKey = isDateOnly ? decodedId : parsed!.dateKey;
    dateLabel = formatInterviewDateLabel(dateKey);

    if (
      !isDateOnly &&
      parsed &&
      parsed.interviewerId !== UNASSIGNED_INTERVIEWER_KEY &&
      mongoose.Types.ObjectId.isValid(parsed.interviewerId)
    ) {
      const interviewerDoc = await User.findOne({
        _id: parsed.interviewerId,
        role: "interviewer",
        ...buildCompanyUserFilter(scope),
      })
        .select("name email phone livePhoto portalCode")
        .lean();

      if (interviewerDoc) {
        interviewerInfo = {
          id: String(interviewerDoc._id),
          name: interviewerDoc.name || "Interviewer",
          email: interviewerDoc.email || "",
          phone: interviewerDoc.phone || "",
          photo: interviewerDoc.livePhoto || "",
          portalCode: interviewerDoc.portalCode || "",
        };
      }
    }

    const companyFilter = buildCompanyCandidateFilter(scope);
    const allCandidates = await Candidate.find(companyFilter)
      .populate("marks.evaluatedBy", "name email livePhoto")
      .populate("offerLetter.sentBy", "name email")
      .sort({ createdAt: -1 })
      .lean();

    const serialized = JSON.parse(
      JSON.stringify(allCandidates)
    ) as CandidateDTO[];

    sessionCandidates = serialized.filter((c) => {
      const cDateKey = getInterviewDateKey(c.marks?.evaluatedAt || c.createdAt);
      if (cDateKey !== dateKey) return false;
      if (isDateOnly) return true;
      const cInterviewerId =
        c.marks?.evaluatedBy?._id || UNASSIGNED_INTERVIEWER_KEY;
      return cInterviewerId === parsed!.interviewerId;
    });

    // If viewing a date card that has exactly 1 interviewer, display their profile cleanly
    if (isDateOnly) {
      const uniqueInterviewers = new Map<
        string,
        { _id: string; name: string; email: string; livePhoto?: string }
      >();
      for (const c of sessionCandidates) {
        const ev = c.marks?.evaluatedBy;
        if (ev?._id && !uniqueInterviewers.has(ev._id)) {
          uniqueInterviewers.set(ev._id, ev);
        }
      }
      if (uniqueInterviewers.size === 1) {
        const only = Array.from(uniqueInterviewers.values())[0];
        interviewerInfo = {
          id: only._id,
          name: only.name || "Interviewer",
          email: only.email || "",
          phone: "",
          photo: only.livePhoto || "",
          portalCode: "",
        };
      } else if (uniqueInterviewers.size > 1) {
        interviewerInfo = {
          id: "all",
          name: `${uniqueInterviewers.size} Interviewers`,
          email: `${sessionCandidates.length} interviews on ${dateLabel}`,
          phone: "",
          photo: "",
          portalCode: "",
        };
      }
    } else if (
      sessionCandidates.length > 0 &&
      interviewerInfo.id === UNASSIGNED_INTERVIEWER_KEY &&
      parsed!.interviewerId !== UNASSIGNED_INTERVIEWER_KEY
    ) {
      const ev = sessionCandidates[0].marks?.evaluatedBy;
      if (ev) {
        interviewerInfo = {
          id: ev._id,
          name: ev.name || "Interviewer",
          email: ev.email || "",
          phone: "",
          photo: ev.livePhoto || "",
          portalCode: "",
        };
      }
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-sky-50/50">
      <DashboardHeader
        userName={hrUser?.name || session.name}
        userEmail={hrUser?.email || session.email}
        role={session.role}
        companyName={companyName}
        companyLogo={companyLogo}
      />
      <InterviewSessionDetailClient
        companyName={companyName}
        dateKey={dateKey}
        dateLabel={dateLabel}
        interviewer={interviewerInfo}
        initialCandidates={sessionCandidates}
        notFoundSession={notFoundSession}
      />
    </div>
  );
}
