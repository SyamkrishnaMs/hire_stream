import mongoose from "mongoose";
import { getCandidateCategory, getInterviewDateKey } from "@/lib/interview-grouping";
import type { ICandidate } from "@/models/Candidate";
import { HiringRecord } from "@/models/HiringRecord";
import { User } from "@/models/User";

interface PopulatedEvaluatorLike {
  _id?: unknown;
  name?: string;
  email?: string;
  phone?: string;
  livePhoto?: string;
  portalCode?: string;
}

/**
 * Resolves the best available interviewer details for a candidate — preferring
 * the immutable evaluatorSnapshot when an interviewer portal has been deleted
 * so the email can be reused without losing historical interviewer info.
 */
export async function resolveInterviewerSnapshot(
  candidate: ICandidate,
  companyObjectId: mongoose.Types.ObjectId
): Promise<{
  id: string;
  name: string;
  email: string;
  phone: string;
  photo: string;
  portalCode: string;
}> {
  const snap = candidate.marks?.evaluatorSnapshot;
  if (snap && (snap.name || snap.email)) {
    return {
      id: snap.id || "",
      name: snap.name || "Interviewer",
      email: snap.email || "",
      phone: snap.phone || "",
      photo: snap.photo || "",
      portalCode: snap.portalCode || "",
    };
  }

  const evalRef = candidate.marks?.evaluatedBy as unknown;
  if (evalRef && typeof evalRef === "object" && "name" in evalRef) {
    const p = evalRef as PopulatedEvaluatorLike;
    return {
      id: p._id ? String(p._id) : "",
      name: p.name || "Interviewer",
      email: p.email || "",
      phone: p.phone || "",
      photo: p.livePhoto || "",
      portalCode: p.portalCode || "",
    };
  }

  if (evalRef && mongoose.Types.ObjectId.isValid(String(evalRef))) {
    const userDoc = await User.findOne({
      _id: evalRef,
      companyId: companyObjectId,
    })
      .select("name email phone livePhoto portalCode")
      .lean();
    if (userDoc) {
      return {
        id: String(userDoc._id),
        name: userDoc.name || "Interviewer",
        email: userDoc.email || "",
        phone: userDoc.phone || "",
        photo: userDoc.livePhoto || "",
        portalCode: userDoc.portalCode || "",
      };
    }
  }

  return {
    id: "",
    name: "Unassigned / Pending",
    email: "",
    phone: "",
    photo: "",
    portalCode: "",
  };
}

/**
 * Syncs a Selected (`shortlisted`) or Offered (`offered`) candidate + their
 * interviewer snapshot into the permanent company-scoped `HiringRecord` collection.
 * Removes the record only if status changes back out of selected/offered.
 */
export async function syncHiringRecord(
  candidate: ICandidate,
  companyObjectId: mongoose.Types.ObjectId
): Promise<void> {
  const isHiringOutcome =
    candidate.status === "shortlisted" || candidate.status === "offered";

  if (!isHiringOutcome) {
    await HiringRecord.deleteOne({
      companyId: companyObjectId,
      candidateId: candidate._id,
    });
    return;
  }

  const interviewer = await resolveInterviewerSnapshot(
    candidate,
    companyObjectId
  );
  const dateSource =
    candidate.offerLetter?.sentAt ||
    candidate.marks?.evaluatedAt ||
    candidate.updatedAt ||
    candidate.createdAt;
  const dateKey = getInterviewDateKey(dateSource);

  await HiringRecord.findOneAndUpdate(
    {
      companyId: companyObjectId,
      candidateId: candidate._id,
    },
    {
      $set: {
        companyId: companyObjectId,
        candidateId: candidate._id,
        dateKey,
        status: candidate.status,
        candidate: {
          fullName: candidate.fullName,
          email: candidate.email,
          phone: candidate.phone || "",
          qualification: candidate.qualification || "",
          course: candidate.course || "",
          techStack: candidate.techStack || "",
          category: getCandidateCategory(candidate),
          position: candidate.position || "",
          resumeUrl: candidate.resumeUrl || "",
        },
        interviewer,
        marks: candidate.marks
          ? {
              technical: candidate.marks.technical,
              communication: candidate.marks.communication,
              problemSolving: candidate.marks.problemSolving,
              totalScore: candidate.marks.totalScore,
              feedback: candidate.marks.feedback || "",
              evaluatedAt: candidate.marks.evaluatedAt,
            }
          : undefined,
        practicalTest: candidate.practicalTest
          ? {
              completed: Boolean(candidate.practicalTest.completed),
              score: candidate.practicalTest.score,
              language: candidate.practicalTest.language || "",
              questionTitle: candidate.practicalTest.questionTitle || "",
              verdict: candidate.practicalTest.verdict || "",
            }
          : undefined,
        offerLetter: candidate.offerLetter
          ? {
              pdfUrl: candidate.offerLetter.pdfUrl || "",
              salary: candidate.offerLetter.salary || "",
              joiningDate: candidate.offerLetter.joiningDate || "",
              sentVia: candidate.offerLetter.sentVia || [],
              sentAt: candidate.offerLetter.sentAt,
            }
          : undefined,
        recordedAt: dateSource ? new Date(dateSource) : new Date(),
      },
    },
    { upsert: true, new: true }
  );
}
