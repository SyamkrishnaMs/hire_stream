import React from "react";
import { notFound, redirect } from "next/navigation";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { getLoginPathForRole, getSessionFromCookies } from "@/lib/auth";
import { Candidate } from "@/models/Candidate";
import "@/models/User";
import {
  buildCompanyCandidateFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import { EvaluationWorkspaceClient } from "./EvaluationWorkspaceClient";
import type { CandidateDTO } from "@/types/candidate";

export const dynamic = "force-dynamic";

export default async function InterviewerEvaluatePage({
  params,
}: {
  params: { id: string };
}) {
  const session = await getSessionFromCookies("interviewer");
  if (!session) {
    redirect(
      `${getLoginPathForRole("interviewer")}?redirect=/interviewer/evaluate/${params.id}`
    );
  }

  if (!mongoose.Types.ObjectId.isValid(params.id)) {
    notFound();
  }

  await connectToDatabase();

  const scope = await resolveCompanyScope(session);

  if (!scope || scope.portalExpired) {
    const clearTarget = scope?.portalCode
      ? `/api/interviewer/clear-session?code=${encodeURIComponent(scope.portalCode)}&expired=1`
      : "/api/interviewer/clear-session?expired=1";
    redirect(clearTarget);
  }

  const candidateDoc = await Candidate.findOne({
    _id: params.id,
    ...buildCompanyCandidateFilter(scope),
  })
    .populate("marks.evaluatedBy", "name email livePhoto")
    .lean();

  if (!candidateDoc) {
    notFound();
  }

  const companyName =
    scope.companyName ||
    candidateDoc.companyName ||
    process.env.COMPANY_NAME ||
    "TalentBridge Technologies";

  // Safely serialize MongoDB lean document into plain DTO for the Client Component
  const candidateDto: CandidateDTO = JSON.parse(
    JSON.stringify({
      ...candidateDoc,
      companyName: candidateDoc.companyName || companyName,
    })
  );

  return (
    <div className="min-h-screen bg-[#050814] text-slate-100">
      <EvaluationWorkspaceClient
        initialCandidate={candidateDto}
        companyName={companyName}
      />
    </div>
  );
}
