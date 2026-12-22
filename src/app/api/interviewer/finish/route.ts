import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import {
  getClearAuthCookieOptions,
  getSessionFromCookies,
  INTERVIEWER_AUTH_COOKIE_NAME,
  LEGACY_AUTH_COOKIE_NAME,
} from "@/lib/auth";
import {
  buildCompanyCandidateFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import { Candidate } from "@/models/Candidate";
import { PortalSessionArchive } from "@/models/PortalSessionArchive";
import { User } from "@/models/User";

const CLEAR_COOKIE_OPTIONS = getClearAuthCookieOptions();

/**
 * Finishes the active interviewer portal permanently:
 * 1. Saves an immutable company-scoped snapshot of all candidate/evaluation
 *    data into PortalSessionArchive (no other company can access it).
 * 2. Marks the interviewer's portal as `portalExpired: true` so nobody can
 *    re-join or reuse the same portal link/code again.
 * 3. Clears the interviewer session cookie to exit the portal immediately.
 */
export async function POST() {
  try {
    const session = await getSessionFromCookies("interviewer");
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const scope = await resolveCompanyScope(session);
    if (!scope) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    if (scope.portalExpired) {
      const expiredRes = NextResponse.json(
        {
          error:
            "This interviewer portal has already finished and expired.",
        },
        { status: 410 }
      );
      expiredRes.cookies.set(
        INTERVIEWER_AUTH_COOKIE_NAME,
        "",
        CLEAR_COOKIE_OPTIONS
      );
      expiredRes.cookies.set(
        LEGACY_AUTH_COOKIE_NAME,
        "",
        CLEAR_COOKIE_OPTIONS
      );
      return expiredRes;
    }

    const finishedAt = new Date();
    const companyFilter = buildCompanyCandidateFilter(scope);
    const companyCandidates = await Candidate.find(companyFilter)
      .sort({ createdAt: -1 })
      .lean();

    const companyName =
      scope.companyName ||
      process.env.COMPANY_NAME ||
      "TalentBridge Technologies";

    // Build immutable company-owned archive snapshot
    const archivedCandidates = companyCandidates.map((c) => ({
      candidateId: c._id as mongoose.Types.ObjectId,
      fullName: c.fullName,
      email: c.email,
      phone: c.phone || "",
      course: c.course || "",
      qualification: c.qualification || "",
      techStack: c.techStack || "",
      subTechnologies: c.subTechnologies || [],
      position: c.position || "",
      source: c.source || "manual",
      resumeUrl: c.resumeUrl || "",
      status: c.status || "pending",
      evaluationMode: c.evaluationMode || "ai",
      marks: c.marks
        ? {
            technical: c.marks.technical,
            communication: c.marks.communication,
            problemSolving: c.marks.problemSolving,
            totalScore: c.marks.totalScore,
            feedback: c.marks.feedback || "",
            evaluatedAt: c.marks.evaluatedAt,
          }
        : undefined,
      questionResponses: (c.questionResponses || []).map((q) => ({
        questionId: q.questionId,
        subTech: q.subTech,
        question: q.question,
        answer: q.answer,
        accepted: Boolean(q.accepted),
        transcript: q.transcript || "",
        note: q.note || "",
        answeredAt: q.answeredAt,
      })),
      aiAnalysis: c.aiAnalysis
        ? {
            companyName: c.aiAnalysis.companyName || companyName,
            mode: c.aiAnalysis.mode,
            summary: c.aiAnalysis.summary || "",
            strengths: c.aiAnalysis.strengths || [],
            improvements: c.aiAnalysis.improvements || [],
            recommendation: c.aiAnalysis.recommendation || "",
            confidence: c.aiAnalysis.confidence || "heuristic",
            analyzedAt: c.aiAnalysis.analyzedAt,
          }
        : undefined,
      createdAt: c.createdAt,
    }));

    const evaluatedCandidates = archivedCandidates.filter((c) =>
      Boolean(c.marks)
    ).length;

    const archivePortalCode =
      scope.portalCode || `PORTAL-${scope.userId.slice(-8).toUpperCase()}`;

    await Promise.all([
      PortalSessionArchive.findOneAndUpdate(
        {
          portalCode: archivePortalCode,
          companyId: scope.companyObjectId,
        },
        {
          $set: {
            companyId: scope.companyObjectId,
            companyName,
            hrUserId: scope.companyObjectId,
            interviewerId: new mongoose.Types.ObjectId(scope.userId),
            interviewerName: scope.userName,
            interviewerEmail: scope.userEmail,
            interviewerPhone: scope.userPhone,
            portalCode: archivePortalCode,
            expired: true,
            finishedAt,
            totalCandidates: archivedCandidates.length,
            evaluatedCandidates,
            candidates: archivedCandidates,
          },
        },
        { upsert: true, new: true }
      ),
      // Permanently expire this portal so nobody can sign in or rejoin again
      User.updateOne(
        {
          _id: scope.userId,
          role: "interviewer",
          companyId: scope.companyObjectId,
        },
        {
          $set: {
            portalExpired: true,
            portalActivated: false,
            portalFinishedAt: finishedAt,
          },
        }
      ),
    ]);

    const response = NextResponse.json({
      ok: true,
      message: "Successfully finished",
      companyName,
      portalCode: archivePortalCode,
      savedCandidates: archivedCandidates.length,
      evaluatedCandidates,
      finishedAt: finishedAt.toISOString(),
    });

    response.cookies.set(
      INTERVIEWER_AUTH_COOKIE_NAME,
      "",
      CLEAR_COOKIE_OPTIONS
    );
    response.cookies.set(LEGACY_AUTH_COOKIE_NAME, "", CLEAR_COOKIE_OPTIONS);

    return response;
  } catch (error) {
    console.error("Finish interviewer portal error:", error);
    return NextResponse.json(
      { error: "Failed to save company archive and finish portal." },
      { status: 500 }
    );
  }
}
