import { matchTechStackPreset } from "@/lib/tech-stacks";
import type { CandidateDTO } from "@/types/candidate";

export const UNASSIGNED_INTERVIEWER_KEY = "unassigned";

/**
 * Returns a deterministic UTC YYYY-MM-DD key from an ISO date string.
 * Shared between dashboard cards and the server details page so links always match.
 */
export function getInterviewDateKey(isoString?: string | Date): string {
  if (!isoString) return "unknown-date";
  const d = typeof isoString === "string" ? new Date(isoString) : isoString;
  if (Number.isNaN(d.getTime())) return "unknown-date";
  return d.toISOString().slice(0, 10);
}

/**
 * Formats a YYYY-MM-DD key into a friendly display date (e.g. "22 Dec 2026").
 */
export function formatInterviewDateLabel(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return "Unknown Date";
  const [year, month, day] = dateKey.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Resolves a canonical category label (e.g. "MERN Stack", "Digital Marketing").
 */
export function getCandidateCategory(candidate: {
  techStack?: string;
  course?: string;
  position?: string;
}): string {
  const raw =
    candidate.techStack?.trim() ||
    candidate.course?.trim() ||
    candidate.position?.trim() ||
    "General";
  const preset = matchTechStackPreset(raw);
  if (preset) return preset.name;
  return raw;
}

export function buildInterviewSessionId(
  dateKey: string,
  interviewerId?: string
): string {
  const safeInterviewer =
    interviewerId && interviewerId.trim()
      ? interviewerId.trim()
      : UNASSIGNED_INTERVIEWER_KEY;
  return `${dateKey}__${safeInterviewer}`;
}

export function parseInterviewSessionId(
  sessionId: string
): { dateKey: string; interviewerId: string } | null {
  const decoded = decodeURIComponent(sessionId || "").trim();
  const separatorIdx = decoded.indexOf("__");
  if (separatorIdx === -1) return null;
  const dateKey = decoded.slice(0, separatorIdx).trim();
  const interviewerId = decoded.slice(separatorIdx + 2).trim();
  if (!dateKey || !interviewerId) return null;
  return { dateKey, interviewerId };
}

export interface InterviewSessionSummary {
  sessionId: string;
  dateKey: string;
  dateLabel: string;
  interviewerId: string;
  interviewerName: string;
  interviewerEmail: string;
  interviewerPhoto: string;
  candidates: CandidateDTO[];
  categories: string[];
  counts: {
    total: number;
    evaluated: number;
    selected: number;
    offered: number;
    rejected: number;
    pending: number;
  };
  averageScore: number | null;
}

/**
 * Groups candidates by (interview date + interviewer) into card-friendly sessions,
 * sorted by most recent date first.
 */
export function groupCandidatesIntoSessions(
  candidates: CandidateDTO[]
): InterviewSessionSummary[] {
  const map = new Map<string, InterviewSessionSummary>();

  for (const c of candidates) {
    const dateIso = c.marks?.evaluatedAt || c.createdAt;
    const dateKey = getInterviewDateKey(dateIso);
    const evaluator = c.marks?.evaluatedBy;
    const snap = c.marks?.evaluatorSnapshot;
    const interviewerId =
      evaluator?._id || snap?.id || UNASSIGNED_INTERVIEWER_KEY;
    const interviewerName =
      evaluator?.name || snap?.name || "Unassigned / Pending";
    const interviewerEmail = evaluator?.email || snap?.email || "";
    const interviewerPhoto = evaluator?.livePhoto || snap?.photo || "";
    const sessionId = buildInterviewSessionId(dateKey, interviewerId);
    const category = getCandidateCategory(c);

    let session = map.get(sessionId);
    if (!session) {
      session = {
        sessionId,
        dateKey,
        dateLabel: formatInterviewDateLabel(dateKey),
        interviewerId,
        interviewerName,
        interviewerEmail,
        interviewerPhoto,
        candidates: [],
        categories: [],
        counts: {
          total: 0,
          evaluated: 0,
          selected: 0,
          offered: 0,
          rejected: 0,
          pending: 0,
        },
        averageScore: null,
      };
      map.set(sessionId, session);
    }

    if (!session.interviewerPhoto && interviewerPhoto) {
      session.interviewerPhoto = interviewerPhoto;
    }

    session.candidates.push(c);
    if (!session.categories.includes(category)) {
      session.categories.push(category);
    }
    session.counts.total += 1;
    if (typeof c.marks?.totalScore === "number") {
      session.counts.evaluated += 1;
    }
    if (c.status === "shortlisted") session.counts.selected += 1;
    else if (c.status === "offered") session.counts.offered += 1;
    else if (c.status === "rejected") session.counts.rejected += 1;
    else if (c.status === "pending") session.counts.pending += 1;
  }

  const sessions = Array.from(map.values());
  for (const session of sessions) {
    session.categories.sort((a, b) => a.localeCompare(b));
    const scored = session.candidates.filter(
      (c) => typeof c.marks?.totalScore === "number"
    );
    if (scored.length > 0) {
      const sum = scored.reduce(
        (acc, c) => acc + (c.marks?.totalScore ?? 0),
        0
      );
      session.averageScore = Math.round(sum / scored.length);
    }
  }

  return sessions.sort((a, b) => {
    if (b.dateKey !== a.dateKey) return b.dateKey.localeCompare(a.dateKey);
    if (
      a.interviewerId === UNASSIGNED_INTERVIEWER_KEY &&
      b.interviewerId !== UNASSIGNED_INTERVIEWER_KEY
    ) {
      return 1;
    }
    if (
      b.interviewerId === UNASSIGNED_INTERVIEWER_KEY &&
      a.interviewerId !== UNASSIGNED_INTERVIEWER_KEY
    ) {
      return -1;
    }
    return b.counts.total - a.counts.total;
  });
}

export interface DateInterviewerRef {
  id: string;
  name: string;
  email: string;
  photo: string;
  candidateCount: number;
}

export interface InterviewDateGroupSummary {
  dateKey: string;
  dateLabel: string;
  interviewers: DateInterviewerRef[];
  candidates: CandidateDTO[];
  categories: string[];
  counts: {
    total: number;
    evaluated: number;
    selected: number;
    offered: number;
    rejected: number;
    pending: number;
    practicalDone: number;
  };
  averageScore: number | null;
}

/**
 * Groups candidates strictly by interview date (YYYY-MM-DD) so each dashboard
 * card represents one date and clicking it opens ALL interviews from that date.
 */
export function groupCandidatesByDate(
  candidates: CandidateDTO[]
): InterviewDateGroupSummary[] {
  const map = new Map<string, InterviewDateGroupSummary>();
  const interviewerMaps = new Map<string, Map<string, DateInterviewerRef>>();

  for (const c of candidates) {
    const dateIso = c.marks?.evaluatedAt || c.createdAt;
    const dateKey = getInterviewDateKey(dateIso);
    const category = getCandidateCategory(c);
    const evaluator = c.marks?.evaluatedBy;
    const snap = c.marks?.evaluatorSnapshot;
    const interviewerId =
      evaluator?._id || snap?.id || UNASSIGNED_INTERVIEWER_KEY;
    const interviewerName =
      evaluator?.name || snap?.name || "Unassigned / Pending";
    const interviewerEmail = evaluator?.email || snap?.email || "";
    const interviewerPhoto = evaluator?.livePhoto || snap?.photo || "";

    let group = map.get(dateKey);
    if (!group) {
      group = {
        dateKey,
        dateLabel: formatInterviewDateLabel(dateKey),
        interviewers: [],
        candidates: [],
        categories: [],
        counts: {
          total: 0,
          evaluated: 0,
          selected: 0,
          offered: 0,
          rejected: 0,
          pending: 0,
          practicalDone: 0,
        },
        averageScore: null,
      };
      map.set(dateKey, group);
      interviewerMaps.set(dateKey, new Map());
    }

    const iMap = interviewerMaps.get(dateKey)!;
    let iRef = iMap.get(interviewerId);
    if (!iRef) {
      iRef = {
        id: interviewerId,
        name: interviewerName,
        email: interviewerEmail,
        photo: interviewerPhoto,
        candidateCount: 0,
      };
      iMap.set(interviewerId, iRef);
    }
    if (!iRef.photo && interviewerPhoto) {
      iRef.photo = interviewerPhoto;
    }
    iRef.candidateCount += 1;

    group.candidates.push(c);
    if (!group.categories.includes(category)) {
      group.categories.push(category);
    }
    group.counts.total += 1;
    if (typeof c.marks?.totalScore === "number") group.counts.evaluated += 1;
    if (c.status === "shortlisted") group.counts.selected += 1;
    else if (c.status === "offered") group.counts.offered += 1;
    else if (c.status === "rejected") group.counts.rejected += 1;
    else if (c.status === "pending") group.counts.pending += 1;
    if (c.practicalTest?.completed) group.counts.practicalDone += 1;
  }

  const groups = Array.from(map.values());
  for (const group of groups) {
    const iMap = interviewerMaps.get(group.dateKey)!;
    group.interviewers = Array.from(iMap.values()).sort((a, b) => {
      if (a.id === UNASSIGNED_INTERVIEWER_KEY && b.id !== UNASSIGNED_INTERVIEWER_KEY) {
        return 1;
      }
      if (b.id === UNASSIGNED_INTERVIEWER_KEY && a.id !== UNASSIGNED_INTERVIEWER_KEY) {
        return -1;
      }
      return b.candidateCount - a.candidateCount;
    });
    group.categories.sort((a, b) => a.localeCompare(b));
    const scored = group.candidates.filter(
      (c) => typeof c.marks?.totalScore === "number"
    );
    if (scored.length > 0) {
      const sum = scored.reduce(
        (acc, c) => acc + (c.marks?.totalScore ?? 0),
        0
      );
      group.averageScore = Math.round(sum / scored.length);
    }
  }

  return groups.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export function getInitials(name: string): string {
  const cleaned = (name || "").trim();
  if (!cleaned) return "IN";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
