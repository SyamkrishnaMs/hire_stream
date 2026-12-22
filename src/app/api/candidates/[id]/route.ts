import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import { deleteFromCloudinary } from "@/lib/cloudinary";
import {
  Candidate,
  type CandidateStatus,
  type EvaluationMode,
} from "@/models/Candidate";
import { User } from "@/models/User";
import {
  buildCompanyCandidateFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import { syncHiringRecord } from "@/lib/hiring-records";

const VALID_STATUSES: CandidateStatus[] = [
  "pending",
  "interviewed",
  "shortlisted",
  "offered",
  "rejected",
];

function isValidScore(val: unknown): val is number {
  return typeof val === "number" && !Number.isNaN(val) && val >= 0 && val <= 100;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json(
        { error: "Invalid candidate ID." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const scope = await resolveCompanyScope(session);
    if (!scope || scope.portalExpired) {
      return NextResponse.json(
        {
          error: scope?.portalExpired
            ? "This interviewer portal has finished and expired."
            : "Unauthorized",
        },
        { status: scope?.portalExpired ? 403 : 401 }
      );
    }

    const candidate = await Candidate.findOne({
      _id: params.id,
      ...buildCompanyCandidateFilter(scope),
    })
      .populate("marks.evaluatedBy", "name email livePhoto")
      .populate("offerLetter.sentBy", "name email");

    if (!candidate) {
      return NextResponse.json(
        { error: "Candidate not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ candidate });
  } catch (error) {
    console.error("Get candidate error:", error);
    return NextResponse.json(
      { error: "Failed to fetch candidate." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const hrSession = await getSessionFromCookies("hr");
    const interviewerSession = await getSessionFromCookies("interviewer");
    if (!hrSession && !interviewerSession) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json(
        { error: "Invalid candidate ID." },
        { status: 400 }
      );
    }

    const body = await req.json();

    // Prefer HR session when changing hiring status (select/reject/offer) so
    // an expired or stale interviewer cookie in the same browser never blocks HR.
    const activeSession =
      body.status !== undefined && hrSession
        ? hrSession
        : interviewerSession || hrSession;

    if (!activeSession) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    const scope = await resolveCompanyScope(activeSession);
    if (!scope || scope.portalExpired) {
      return NextResponse.json(
        {
          error: scope?.portalExpired
            ? "This interviewer portal has finished and expired."
            : "Unauthorized",
        },
        { status: scope?.portalExpired ? 403 : 401 }
      );
    }

    const candidate = await Candidate.findOne({
      _id: params.id,
      ...buildCompanyCandidateFilter(scope),
    });
    if (!candidate) {
      return NextResponse.json(
        { error: "Candidate not found." },
        { status: 404 }
      );
    }

    // Ensure companyId stays pinned to the authenticated tenant
    candidate.companyId = scope.companyObjectId;

    // Ensure companyName is consistently populated from the active HR/Interviewer
    if (!candidate.companyName) {
      const user = await User.findById(activeSession.userId)
        .select("companyName createdByHr")
        .lean();
      let resolvedCompany = user?.companyName || "";
      if (!resolvedCompany && user?.createdByHr) {
        const hrUser = await User.findById(user.createdByHr)
          .select("companyName")
          .lean();
        resolvedCompany = hrUser?.companyName || "";
      }
      if (resolvedCompany) {
        candidate.companyName = resolvedCompany;
      }
    }

    // Update evaluation mode (AI vs Voice)
    if (body.evaluationMode === "ai" || body.evaluationMode === "voice") {
      candidate.evaluationMode = body.evaluationMode as EvaluationMode;
    }

    // Update tech stack and auto-categorized sub-technologies
    if (typeof body.techStack === "string") {
      candidate.techStack = body.techStack.trim();
    }
    if (Array.isArray(body.subTechnologies)) {
      candidate.subTechnologies = body.subTechnologies
        .filter((s: unknown): s is string => typeof s === "string" && s.trim().length > 0)
        .map((s: string) => s.trim())
        .slice(0, 8);
    }

    // Log individual question response & acceptance ("Yes" / "No" / "Skipped")
    if (body.questionResponse && typeof body.questionResponse === "object") {
      const qr = body.questionResponse as Record<string, unknown>;
      const questionId =
        typeof qr.questionId === "string" ? qr.questionId.trim() : "";
      const question =
        typeof qr.question === "string" ? qr.question.trim() : "";
      const subTech =
        typeof qr.subTech === "string" && qr.subTech.trim()
          ? qr.subTech.trim()
          : "General";
      const rawAnswer =
        qr.answer === "yes" || qr.answer === "no" || qr.answer === "skipped"
          ? qr.answer
          : null;

      if (!questionId || !question || !rawAnswer) {
        return NextResponse.json(
          {
            error:
              "questionId, question text, and answer ('yes' | 'no' | 'skipped') are required.",
          },
          { status: 400 }
        );
      }

      const accepted = rawAnswer === "yes";
      const transcript =
        typeof qr.transcript === "string" ? qr.transcript.trim().slice(0, 1000) : "";
      const note =
        typeof qr.note === "string" ? qr.note.trim().slice(0, 500) : "";

      const existingList = candidate.questionResponses || [];
      const existingIdx = existingList.findIndex(
        (item) => item.questionId === questionId
      );
      const nextEntry = {
        questionId,
        subTech,
        question,
        answer: rawAnswer as "yes" | "no" | "skipped",
        accepted,
        transcript,
        note,
        answeredAt: new Date(),
      };

      if (existingIdx >= 0) {
        existingList[existingIdx] = nextEntry;
      } else {
        existingList.push(nextEntry);
      }
      candidate.questionResponses = existingList;
      candidate.markModified("questionResponses");
    }

    // Update marks (Interviewer or HR)
    if (body.marks && typeof body.marks === "object") {
      const technical = Number(body.marks.technical);
      const communication = Number(body.marks.communication);
      const problemSolving = Number(body.marks.problemSolving);
      const feedback =
        typeof body.marks.feedback === "string"
          ? body.marks.feedback.trim()
          : "";

      if (
        !isValidScore(technical) ||
        !isValidScore(communication) ||
        !isValidScore(problemSolving)
      ) {
        return NextResponse.json(
          {
            error:
              "Technical, communication, and problemSolving marks must be numbers between 0 and 100.",
          },
          { status: 400 }
        );
      }

      const totalScore = Math.round(
        (technical + communication + problemSolving) / 3
      );

      const evaluatorDoc = await User.findById(activeSession.userId)
        .select("name email phone livePhoto portalCode")
        .lean();

      candidate.marks = {
        technical,
        communication,
        problemSolving,
        totalScore,
        feedback,
        evaluatedBy: new mongoose.Types.ObjectId(activeSession.userId),
        evaluatorSnapshot: evaluatorDoc
          ? {
              id: String(evaluatorDoc._id),
              name: evaluatorDoc.name || activeSession.name,
              email: evaluatorDoc.email || activeSession.email,
              phone: evaluatorDoc.phone || "",
              photo: evaluatorDoc.livePhoto || "",
              portalCode: evaluatorDoc.portalCode || "",
            }
          : candidate.marks?.evaluatorSnapshot,
        evaluatedAt: new Date(),
      };

      if (candidate.status === "pending") {
        candidate.status = "interviewed";
      }
    }

    // Update status (HR Manager only)
    if (body.status !== undefined) {
      if (!hrSession) {
        return NextResponse.json(
          { error: "Only HR Managers can change hiring status." },
          { status: 403 }
        );
      }
      if (!VALID_STATUSES.includes(body.status)) {
        return NextResponse.json(
          { error: "Invalid candidate status." },
          { status: 400 }
        );
      }
      candidate.status = body.status;
    }

    await candidate.save();

    // Keep permanent company-scoped Selected/Offered HiringRecord synced
    await syncHiringRecord(candidate, scope.companyObjectId);

    const populated = await Candidate.findOne({
      _id: candidate._id,
      ...buildCompanyCandidateFilter(scope),
    })
      .populate("marks.evaluatedBy", "name email livePhoto")
      .populate("offerLetter.sentBy", "name email");

    return NextResponse.json({ candidate: populated });
  } catch (error) {
    console.error("Update candidate error:", error);
    return NextResponse.json(
      { error: "Failed to update candidate." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSessionFromCookies("hr");
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json(
        { error: "Invalid candidate ID." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const scope = await resolveCompanyScope(session);
    if (!scope) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const candidate = await Candidate.findOneAndDelete({
      _id: params.id,
      ...buildCompanyCandidateFilter(scope),
    });
    if (!candidate) {
      return NextResponse.json(
        { error: "Candidate not found." },
        { status: 404 }
      );
    }

    // Best-effort cleanup of Cloudinary assets
    await Promise.allSettled([
      deleteFromCloudinary(candidate.resumePublicId, "raw"),
      candidate.offerLetter?.pdfPublicId
        ? deleteFromCloudinary(candidate.offerLetter.pdfPublicId, "raw")
        : Promise.resolve(),
    ]);

    return NextResponse.json({ message: "Candidate deleted successfully." });
  } catch (error) {
    console.error("Delete candidate error:", error);
    return NextResponse.json(
      { error: "Failed to delete candidate." },
      { status: 500 }
    );
  }
}
