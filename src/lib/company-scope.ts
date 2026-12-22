import mongoose from "mongoose";
import { Candidate } from "@/models/Candidate";
import { User } from "@/models/User";
import type { SessionPayload } from "@/lib/auth";

export interface CompanyScopeContext {
  userId: string;
  role: "hr" | "interviewer";
  /** Authoritative immutable tenant key (root HR User _id). */
  companyId: string;
  companyObjectId: mongoose.Types.ObjectId;
  companyName: string;
  hrUserId: string;
  companyMemberIds: mongoose.Types.ObjectId[];
  portalExpired: boolean;
  portalCode: string;
  userName: string;
  userEmail: string;
  userPhone: string;
}

/**
 * Resolves the authoritative multi-tenant company boundary directly from
 * the authenticated server session's MongoDB user document.
 *
 * Isolation is strictly enforced by immutable `companyId` (the root HR user's
 * ObjectId) — NEVER by mutable `companyName` strings — preventing cross-company
 * data leakage even if two companies share the same display name.
 */
export async function resolveCompanyScope(
  session: SessionPayload
): Promise<CompanyScopeContext | null> {
  if (!session?.userId || !mongoose.Types.ObjectId.isValid(session.userId)) {
    return null;
  }

  const currentUser = await User.findById(session.userId)
    .select(
      "name email phone role companyId companyName createdByHr portalExpired portalCode"
    )
    .lean();

  if (!currentUser || currentUser.role !== session.role) return null;

  // Determine the authoritative immutable companyId (root HR account _id).
  let companyObjectId: mongoose.Types.ObjectId | null = null;
  if (currentUser.role === "hr") {
    companyObjectId = currentUser.companyId
      ? new mongoose.Types.ObjectId(String(currentUser.companyId))
      : new mongoose.Types.ObjectId(String(currentUser._id));
  } else if (currentUser.companyId) {
    companyObjectId = new mongoose.Types.ObjectId(String(currentUser.companyId));
  } else if (currentUser.createdByHr) {
    companyObjectId = new mongoose.Types.ObjectId(
      String(currentUser.createdByHr)
    );
  }

  if (!companyObjectId) {
    // Reject orphaned interviewer accounts without a verifiable owning company
    return null;
  }

  const companyId = companyObjectId.toString();

  // Lazily backfill missing `companyId` on this user record for legacy accounts.
  if (!currentUser.companyId) {
    await User.updateOne(
      {
        _id: currentUser._id,
        $or: [{ companyId: { $exists: false } }, { companyId: null }],
      },
      { $set: { companyId: companyObjectId } }
    );
  }

  // Always load the owning HR display name if the interviewer lacks one.
  let companyName = (currentUser.companyName || "").trim();
  if (!companyName && currentUser.role === "interviewer") {
    const hrUser = await User.findOne({
      _id: companyObjectId,
      role: "hr",
    })
      .select("companyName")
      .lean();
    companyName = (hrUser?.companyName || "").trim();
  }

  // Lazily backfill legacy interviewers belonging to this HR tenant.
  await User.updateMany(
    {
      role: "interviewer",
      createdByHr: companyObjectId,
      $or: [{ companyId: { $exists: false } }, { companyId: null }],
    },
    { $set: { companyId: companyObjectId } }
  );

  // Gather verified member ObjectIds belonging strictly to this companyId.
  const memberIds = new Set<string>([companyId, String(currentUser._id)]);
  const siblings = await User.find({
    $or: [{ companyId: companyObjectId }, { createdByHr: companyObjectId }],
  })
    .select("_id")
    .lean();
  for (const s of siblings) {
    memberIds.add(String(s._id));
  }
  const companyMemberIds = Array.from(memberIds).map(
    (id) => new mongoose.Types.ObjectId(id)
  );

  // Lazily stamp `companyId` onto legacy candidates created by verified members
  // of this exact tenant (never matched by companyName).
  await Candidate.updateMany(
    {
      $or: [{ companyId: { $exists: false } }, { companyId: null }],
      createdBy: { $in: companyMemberIds },
    },
    { $set: { companyId: companyObjectId } }
  );

  return {
    userId: String(currentUser._id),
    role: currentUser.role,
    companyId,
    companyObjectId,
    companyName,
    hrUserId: companyId,
    companyMemberIds,
    portalExpired:
      currentUser.role === "interviewer" && Boolean(currentUser.portalExpired),
    portalCode: currentUser.portalCode || "",
    userName: currentUser.name || session.name,
    userEmail: currentUser.email || session.email,
    userPhone: currentUser.phone || "",
  };
}

/**
 * Returns a strict MongoDB tenant filter keyed exclusively on the verified
 * `companyId` from the authenticated server session.
 */
export function buildCompanyCandidateFilter(
  scope: CompanyScopeContext
): Record<string, unknown> {
  return { companyId: scope.companyObjectId };
}

/**
 * Returns a strict MongoDB tenant filter for User records belonging to this company.
 */
export function buildCompanyUserFilter(
  scope: CompanyScopeContext
): Record<string, unknown> {
  return { companyId: scope.companyObjectId };
}

/**
 * Strict ownership check verifying a document's immutable `companyId` matches
 * the currently authenticated company scope (never compares `companyName`).
 */
export function candidateBelongsToCompany(
  candidate: {
    companyId?: mongoose.Types.ObjectId | string | null;
    companyName?: string | null;
    createdBy?: mongoose.Types.ObjectId | string | null;
  },
  scope: CompanyScopeContext
): boolean {
  if (!candidate.companyId) {
    return false;
  }
  return String(candidate.companyId) === scope.companyId;
}
