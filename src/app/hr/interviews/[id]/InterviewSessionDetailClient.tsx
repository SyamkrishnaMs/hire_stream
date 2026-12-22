"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Code2,
  ExternalLink,
  FileText,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Layers,
  Loader2,
  Mail,
  MessageSquareText,
  Phone,
  Send,
  Sparkles,
  User as UserIcon,
  UserCheck,
  Users,
  UserX,
  X,
  XCircle,
} from "lucide-react";
import {
  getCandidateCategory,
  getInitials,
  UNASSIGNED_INTERVIEWER_KEY,
} from "@/lib/interview-grouping";
import { getLocalCategorizedStack } from "@/lib/tech-stacks";
import type { CandidateStatus } from "@/models/Candidate";
import type { AIEvaluationSummaryDTO, CandidateDTO } from "@/types/candidate";
import { OfferLetterModal } from "@/components/OfferLetterModal";

interface InterviewerInfo {
  id: string;
  name: string;
  email: string;
  phone: string;
  photo: string;
  portalCode: string;
}

type AiVerdict = "strong_hire" | "shortlist" | "maybe" | "reject";

interface AiRankingItem {
  candidateId: string;
  fitScore: number;
  verdict: AiVerdict;
  reason: string;
}

interface AiCategoryFilterState {
  recommendedIds: string[];
  rankings: Record<string, AiRankingItem>;
  summary: string;
  provider: string;
  confidence: "ai" | "heuristic";
  filterActive: boolean;
}

interface InterviewSessionDetailClientProps {
  companyName: string;
  dateKey: string;
  dateLabel: string;
  interviewer: InterviewerInfo;
  initialCandidates: CandidateDTO[];
  notFoundSession: boolean;
}

function getStatusBadgeMeta(status: CandidateStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "shortlisted":
      return {
        label: "Selected",
        className: "bg-emerald-50 border-emerald-200 text-emerald-700",
      };
    case "rejected":
      return {
        label: "Rejected",
        className: "bg-red-50 border-red-200 text-red-700",
      };
    case "offered":
      return {
        label: "Offered",
        className: "bg-indigo-50 border-indigo-200 text-indigo-700",
      };
    case "interviewed":
      return {
        label: "Interviewed",
        className: "bg-sky-50 border-sky-200 text-sky-700",
      };
    default:
      return {
        label: "Pending",
        className: "bg-slate-100 border-slate-200 text-slate-600",
      };
  }
}

function getVerdictMeta(verdict: AiVerdict): {
  label: string;
  className: string;
} {
  switch (verdict) {
    case "strong_hire":
      return {
        label: "AI Strong Pick",
        className: "bg-emerald-100 border-emerald-300 text-emerald-800",
      };
    case "shortlist":
      return {
        label: "AI Shortlist",
        className: "bg-violet-100 border-violet-300 text-violet-800",
      };
    case "maybe":
      return {
        label: "Consider",
        className: "bg-amber-50 border-amber-200 text-amber-800",
      };
    default:
      return {
        label: "Not Recommended",
        className: "bg-red-50 border-red-200 text-red-700",
      };
  }
}

interface AggregatedQuestion {
  key: string;
  subTech: string;
  question: string;
  difficulty?: "easy" | "medium" | "hard";
  expectedHint?: string;
  yesCount: number;
  noCount: number;
  skippedCount: number;
  fromLogged: boolean;
}

export function InterviewSessionDetailClient({
  companyName,
  dateLabel,
  interviewer,
  initialCandidates,
  notFoundSession,
}: InterviewSessionDetailClientProps) {
  const [candidates, setCandidates] =
    useState<CandidateDTO[]>(initialCandidates);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [analysisById, setAnalysisById] = useState<
    Record<string, AIEvaluationSummaryDTO>
  >(() => {
    const map: Record<string, AIEvaluationSummaryDTO> = {};
    for (const c of initialCandidates) {
      if (c.aiAnalysis) map[c._id] = c.aiAnalysis;
    }
    return map;
  });

  // Offer modal target
  const [offerTarget, setOfferTarget] = useState<CandidateDTO | null>(null);

  // Toggle expanded VS Code submission preview per candidate
  const [expandedCodeIds, setExpandedCodeIds] = useState<Record<string, boolean>>({});

  // Rejected candidates drawer/view toggle
  const [showRejectedView, setShowRejectedView] = useState(false);

  // Optional interviewer filter when viewing a date card with multiple interviewers
  const [selectedInterviewerId, setSelectedInterviewerId] = useState<string>("all");

  // AI category filter state
  const [aiFilteringCategory, setAiFilteringCategory] = useState<string | null>(
    null
  );
  const [aiFilterByCategory, setAiFilterByCategory] = useState<
    Record<string, AiCategoryFilterState>
  >({});

  // Unique interviewers present in this date's interviews
  const dateInterviewers = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; email: string; photo: string; count: number }
    >();
    for (const c of candidates) {
      const ev = c.marks?.evaluatedBy;
      const snap = c.marks?.evaluatorSnapshot;
      const id = ev?._id || snap?.id || UNASSIGNED_INTERVIEWER_KEY;
      const name = ev?.name || snap?.name || "Unassigned / Pending";
      const email = ev?.email || snap?.email || "";
      const photo = ev?.livePhoto || snap?.photo || "";
      const existing = map.get(id);
      if (existing) {
        existing.count += 1;
        if (!existing.photo && photo) existing.photo = photo;
      } else {
        map.set(id, { id, name, email, photo, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [candidates]);

  const interviewerScopedCandidates = useMemo(() => {
    if (selectedInterviewerId === "all") return candidates;
    return candidates.filter((c) => {
      const id =
        c.marks?.evaluatedBy?._id ||
        c.marks?.evaluatorSnapshot?.id ||
        UNASSIGNED_INTERVIEWER_KEY;
      return id === selectedInterviewerId;
    });
  }, [candidates, selectedInterviewerId]);

  // All rejected candidates in this session
  const rejectedCandidates = useMemo(
    () =>
      interviewerScopedCandidates
        .filter((c) => c.status === "rejected")
        .sort((a, b) => (b.marks?.totalScore ?? -1) - (a.marks?.totalScore ?? -1)),
    [interviewerScopedCandidates]
  );

  // Group non-rejected (active) candidates by normalized category (MERN Stack, Digital Marketing, etc.)
  const categoryGroups = useMemo(() => {
    const map = new Map<string, CandidateDTO[]>();
    for (const c of interviewerScopedCandidates) {
      if (c.status === "rejected") continue;
      const cat = getCandidateCategory(c);
      const list = map.get(cat) || [];
      list.push(c);
      map.set(cat, list);
    }

    return Array.from(map.entries())
      .map(([category, list]) => {
        const scored = list.filter(
          (c) => typeof c.marks?.totalScore === "number"
        );
        const avgScore =
          scored.length > 0
            ? Math.round(
                scored.reduce((acc, c) => acc + (c.marks?.totalScore ?? 0), 0) /
                  scored.length
              )
            : null;
        return {
          category,
          candidates: list,
          avgScore,
          selectedCount: list.filter((c) => c.status === "shortlisted").length,
          offeredCount: list.filter((c) => c.status === "offered").length,
        };
      })
      .sort((a, b) => a.category.localeCompare(b.category));
  }, [interviewerScopedCandidates]);

  const [selectedCategory, setSelectedCategory] = useState<string | null>(
    () => {
      if (initialCandidates.length === 0) return null;
      const cats = Array.from(
        new Set(initialCandidates.map((c) => getCandidateCategory(c)))
      ).sort((a, b) => a.localeCompare(b));
      return cats[0] || null;
    }
  );

  const activeGroup = useMemo(() => {
    if (!selectedCategory) return null;
    return (
      categoryGroups.find((g) => g.category === selectedCategory) ||
      categoryGroups[0] ||
      null
    );
  }, [categoryGroups, selectedCategory]);

  const activeAiFilter = activeGroup
    ? aiFilterByCategory[activeGroup.category]
    : undefined;

  const displayedCandidates = useMemo(() => {
    if (!activeGroup) return [];
    let list = activeGroup.candidates.slice();

    if (activeAiFilter?.filterActive) {
      const recSet = new Set(activeAiFilter.recommendedIds);
      list = list.filter((c) => recSet.has(c._id));
    }

    // Sort by AI fitScore when AI filter ran, otherwise by evaluation score
    return list.sort((a, b) => {
      const aAi = activeAiFilter?.rankings[a._id]?.fitScore;
      const bAi = activeAiFilter?.rankings[b._id]?.fitScore;
      if (typeof bAi === "number" && typeof aAi === "number" && bAi !== aAi) {
        return bAi - aAi;
      }
      const aScore = a.marks?.totalScore ?? -1;
      const bScore = b.marks?.totalScore ?? -1;
      if (bScore !== aScore) return bScore - aScore;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [activeGroup, activeAiFilter]);

  // Build on-screen interview questions list for the active category
  const categoryQuestions = useMemo<AggregatedQuestion[]>(() => {
    if (!activeGroup) return [];
    const byKey = new Map<string, AggregatedQuestion>();

    // 1. Pull every logged question response across candidates in this category
    for (const c of activeGroup.candidates) {
      for (const qr of c.questionResponses || []) {
        const key = qr.question.trim().toLowerCase();
        const existing = byKey.get(key);
        const isYes = qr.accepted || qr.answer === "yes";
        const isNo = qr.answer === "no";
        if (existing) {
          if (isYes) existing.yesCount += 1;
          else if (isNo) existing.noCount += 1;
          else existing.skippedCount += 1;
        } else {
          byKey.set(key, {
            key,
            subTech: qr.subTech || "General",
            question: qr.question,
            yesCount: isYes ? 1 : 0,
            noCount: isNo ? 1 : 0,
            skippedCount: !isYes && !isNo ? 1 : 0,
            fromLogged: true,
          });
        }
      }
    }

    // 2. Merge curated interview questions for this category so HR always sees questions on screen
    const catalog = getLocalCategorizedStack(activeGroup.category);
    for (const item of catalog.questions) {
      const key = item.question.trim().toLowerCase();
      const existing = byKey.get(key);
      if (existing) {
        existing.difficulty = item.difficulty;
        existing.expectedHint = item.expectedHint;
      } else {
        byKey.set(key, {
          key,
          subTech: item.subTech,
          question: item.question,
          difficulty: item.difficulty,
          expectedHint: item.expectedHint,
          yesCount: 0,
          noCount: 0,
          skippedCount: 0,
          fromLogged: false,
        });
      }
    }

    // Show logged (asked) questions first, then standard bank questions
    return Array.from(byKey.values()).sort((a, b) => {
      if (a.fromLogged !== b.fromLogged) return a.fromLogged ? -1 : 1;
      return a.subTech.localeCompare(b.subTech);
    });
  }, [activeGroup]);

  const sessionStats = useMemo(() => {
    return {
      total: candidates.length,
      evaluated: candidates.filter((c) => Boolean(c.marks)).length,
      selected: candidates.filter((c) => c.status === "shortlisted").length,
      offered: candidates.filter((c) => c.status === "offered").length,
      rejected: candidates.filter((c) => c.status === "rejected").length,
    };
  }, [candidates]);

  async function handleUpdateStatus(
    candidate: CandidateDTO,
    nextStatus: CandidateStatus
  ) {
    setUpdatingStatusId(candidate._id);
    setError(null);
    setToast(null);
    try {
      const res = await fetch(`/api/candidates/${candidate._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update candidate status.");
        return;
      }

      const updated: CandidateDTO = data.candidate;
      setCandidates((prev) =>
        prev.map((c) => (c._id === updated._id ? updated : c))
      );
      setToast(
        nextStatus === "shortlisted"
          ? `${candidate.fullName} marked as Selected.`
          : nextStatus === "rejected"
            ? `${candidate.fullName} rejected and moved to Rejected Candidates.`
            : nextStatus === "interviewed"
              ? `${candidate.fullName} restored to active candidates.`
              : `${candidate.fullName} updated to ${nextStatus}.`
      );
    } catch {
      setError("Network error while updating candidate status.");
    } finally {
      setUpdatingStatusId(null);
    }
  }

  async function handleRunCategoryAiFilter(category: string, list: CandidateDTO[]) {
    if (list.length === 0) return;
    setAiFilteringCategory(category);
    setError(null);
    setToast(null);
    try {
      const res = await fetch("/api/candidates/ai-filter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateIds: list.map((c) => c._id),
          category,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to run AI suggestion filter.");
        return;
      }

      const rankingsMap: Record<string, AiRankingItem> = {};
      for (const r of (data.rankings || []) as AiRankingItem[]) {
        rankingsMap[r.candidateId] = r;
      }
      const recommendedIds: string[] = Array.isArray(data.recommendedIds)
        ? data.recommendedIds
        : [];

      setAiFilterByCategory((prev) => ({
        ...prev,
        [category]: {
          recommendedIds,
          rankings: rankingsMap,
          summary: data.summary || "",
          provider: data.provider || "heuristic",
          confidence: data.confidence === "ai" ? "ai" : "heuristic",
          filterActive: recommendedIds.length > 0,
        },
      }));

      setToast(
        recommendedIds.length > 0
          ? `AI filtered ${recommendedIds.length} top candidate${
              recommendedIds.length === 1 ? "" : "s"
            } in ${category}!`
          : `AI reviewed ${category} candidates. See fit scores below.`
      );
    } catch {
      setError("Network error while running AI suggestion filter.");
    } finally {
      setAiFilteringCategory(null);
    }
  }

  function toggleAiFilterView(category: string) {
    setAiFilterByCategory((prev) => {
      const current = prev[category];
      if (!current) return prev;
      return {
        ...prev,
        [category]: { ...current, filterActive: !current.filterActive },
      };
    });
  }

  async function handleRunSingleAi(candidate: CandidateDTO) {
    setAnalyzingId(candidate._id);
    setError(null);
    setToast(null);
    try {
      const res = await fetch(`/api/candidates/${candidate._id}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: candidate.evaluationMode || "ai",
          notes: candidate.marks?.feedback || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to generate AI analysis.");
        return;
      }
      if (data.analysis) {
        setAnalysisById((prev) => ({
          ...prev,
          [candidate._id]: data.analysis as AIEvaluationSummaryDTO,
        }));
      }
      setToast(`AI analysis updated for ${candidate.fullName}.`);
    } catch {
      setError("Network error while running AI analysis.");
    } finally {
      setAnalyzingId(null);
    }
  }

  function handleOfferSuccess(updatedCandidate: CandidateDTO) {
    setCandidates((prev) =>
      prev.map((c) => (c._id === updatedCandidate._id ? updatedCandidate : c))
    );
    setToast(`Offer letter generated & marked Offered for ${updatedCandidate.fullName}!`);
  }

  const isUnassigned = interviewer.id === UNASSIGNED_INTERVIEWER_KEY;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Back Navigation + Top Rejected Candidates Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/hr/dashboard"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700 shadow-sm transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Dashboard</span>
        </Link>

        {!notFoundSession && (
          <button
            type="button"
            onClick={() => setShowRejectedView((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border shadow-sm transition ${
              showRejectedView
                ? "bg-red-600 border-red-600 text-white hover:bg-red-700"
                : "bg-red-50 border-red-200 text-red-700 hover:bg-red-100"
            }`}
          >
            <UserX className="h-4 w-4" />
            <span>
              {showRejectedView
                ? "Back to Active Candidates"
                : "Rejected Candidates"}
            </span>
            <span
              className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-xs font-bold ${
                showRejectedView
                  ? "bg-white/25 text-white"
                  : "bg-red-200/80 text-red-900"
              }`}
            >
              {rejectedCandidates.length}
            </span>
          </button>
        )}
      </div>

      {/* Banners */}
      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center justify-between gap-2 shadow-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-500 hover:text-red-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {toast && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between gap-2 shadow-sm">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{toast}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {notFoundSession ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-12 text-center space-y-3 shadow-sm">
          <ClipboardCheck className="h-10 w-10 text-slate-400 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">
            Interview Session Not Found
          </h1>
          <p className="text-sm text-slate-500">
            Please return to the dashboard and click an interview card.
          </p>
        </div>
      ) : (
        <>
          {/* Interviewer & Date Hero Card */}
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 animate-gradient-shift text-white p-6 sm:p-8 shadow-lg animate-fade-up">
            <div className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full bg-blue-500/25 blur-2xl animate-float-slow" />
            <div className="pointer-events-none absolute -bottom-14 left-1/3 h-40 w-40 rounded-full bg-cyan-400/15 blur-2xl animate-float-slow" />
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="flex items-center gap-4 sm:gap-5">
                {interviewer.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={interviewer.photo}
                    alt={interviewer.name}
                    className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl object-cover border-2 border-white/30 shadow-md shrink-0"
                  />
                ) : (
                  <div
                    className={`h-16 w-16 sm:h-20 sm:w-20 rounded-2xl flex items-center justify-center font-bold text-xl border-2 border-white/25 shrink-0 ${
                      isUnassigned
                        ? "bg-white/10 text-blue-200"
                        : "bg-indigo-600/80 text-white"
                    }`}
                  >
                    {isUnassigned ? (
                      <UserIcon className="h-8 w-8" />
                    ) : interviewer.id === "all" ? (
                      <Users className="h-8 w-8" />
                    ) : (
                      getInitials(interviewer.name)
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-semibold text-blue-100">
                      <Calendar className="h-3.5 w-3.5 text-cyan-300" />
                      <span>{dateLabel}</span>
                    </div>
                    {companyName && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-bold backdrop-blur-sm">
                        <span className="bg-gradient-to-r from-white via-cyan-100 to-indigo-200 bg-clip-text text-transparent animate-text-gradient">
                          {companyName}
                        </span>
                      </span>
                    )}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    {interviewer.name}
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-blue-100/85">
                    {interviewer.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5 text-blue-300" />
                        {interviewer.email}
                      </span>
                    )}
                    {interviewer.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-emerald-300" />
                        {interviewer.phone}
                      </span>
                    )}
                    {interviewer.portalCode && (
                      <span className="inline-flex items-center gap-1 font-mono bg-white/10 px-2 py-0.5 rounded-md">
                        <KeyRound className="h-3 w-3 text-amber-300" />
                        {interviewer.portalCode}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
                <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur px-4 py-2.5 text-center">
                  <div className="text-[11px] text-blue-200">Candidates</div>
                  <div className="text-xl font-bold">{sessionStats.total}</div>
                </div>
                <div className="rounded-2xl bg-emerald-500/20 border border-emerald-300/30 backdrop-blur px-4 py-2.5 text-center">
                  <div className="text-[11px] text-emerald-200">Selected</div>
                  <div className="text-xl font-bold">
                    {sessionStats.selected}
                  </div>
                </div>
                <div className="rounded-2xl bg-indigo-500/25 border border-indigo-300/30 backdrop-blur px-4 py-2.5 text-center">
                  <div className="text-[11px] text-indigo-200">Offered</div>
                  <div className="text-xl font-bold">
                    {sessionStats.offered}
                  </div>
                </div>
                <div className="rounded-2xl bg-red-500/20 border border-red-300/30 backdrop-blur px-4 py-2.5 text-center">
                  <div className="text-[11px] text-red-200">Rejected</div>
                  <div className="text-xl font-bold">
                    {sessionStats.rejected}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Interviewer Filter Strip (shown when multiple interviewers worked on this date) */}
          {dateInterviewers.length > 1 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
                Interviewers on {dateLabel}:
              </span>
              <button
                type="button"
                onClick={() => setSelectedInterviewerId("all")}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  selectedInterviewerId === "all"
                    ? "bg-indigo-600 border-indigo-600 text-white shadow-sm"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                All ({candidates.length})
              </button>
              {dateInterviewers.map((person) => {
                const isSelected = selectedInterviewerId === person.id;
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => setSelectedInterviewerId(person.id)}
                    className={`inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full text-xs font-semibold border transition ${
                      isSelected
                        ? "bg-indigo-600 border-indigo-600 text-white shadow-sm"
                        : "bg-white border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50"
                    }`}
                  >
                    {person.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={person.photo}
                        alt={person.name}
                        className="h-6 w-6 rounded-full object-cover border border-white/60"
                      />
                    ) : (
                      <span
                        className={`h-6 w-6 rounded-full text-[10px] font-bold flex items-center justify-center ${
                          isSelected
                            ? "bg-white/25 text-white"
                            : "bg-indigo-100 text-indigo-700"
                        }`}
                      >
                        {getInitials(person.name)}
                      </span>
                    )}
                    <span>
                      {person.name} ({person.count})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {showRejectedView ? (
            <section className="space-y-4">
              <div className="bg-white rounded-3xl border border-red-200 shadow-sm p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                    <UserX className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Rejected Candidates ({rejectedCandidates.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      All rejected candidates from this interview session. You
                      can restore or send an offer anytime.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRejectedView(false)}
                  className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Active List</span>
                </button>
              </div>

              {rejectedCandidates.length === 0 ? (
                <div className="rounded-3xl bg-white border border-dashed border-slate-300 p-12 text-center space-y-2">
                  <UserX className="h-9 w-9 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">
                    No rejected candidates in this session.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {rejectedCandidates.map((c) => {
                    const isBusy = updatingStatusId === c._id;
                    const category = getCandidateCategory(c);
                    return (
                      <div
                        key={c._id}
                        className="rounded-3xl bg-white border border-red-200/80 shadow-sm p-5 sm:p-6 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-lg font-bold text-slate-900">
                                {c.fullName}
                              </h3>
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs font-semibold">
                                <Layers className="h-3 w-3" />
                                {category}
                              </span>
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-red-50 border-red-200 text-red-700">
                                Rejected
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <Mail className="h-3.5 w-3.5" />
                                {c.email}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Phone className="h-3.5 w-3.5" />
                                {c.phone}
                              </span>
                              {c.qualification && (
                                <span className="inline-flex items-center gap-1">
                                  <GraduationCap className="h-3.5 w-3.5 text-indigo-500" />
                                  {c.qualification}
                                </span>
                              )}
                            </div>
                          </div>

                          {c.marks && (
                            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-center shrink-0">
                              <div className="text-[10px] font-semibold text-slate-400 uppercase">
                                Score
                              </div>
                              <div className="text-base font-extrabold text-slate-800">
                                {c.marks.totalScore}%
                              </div>
                            </div>
                          )}
                        </div>

                        {c.marks?.feedback && (
                          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs text-slate-700">
                            {c.marks.feedback}
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-slate-100">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {c.resumeUrl && (
                              <a
                                href={c.resumeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold transition"
                              >
                                <FileText className="h-3.5 w-3.5 text-indigo-600" />
                                <span>Resume</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleUpdateStatus(c, "interviewed")
                              }
                              className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-60"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <ArrowLeft className="h-3.5 w-3.5" />
                              )}
                              <span>Restore</span>
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleUpdateStatus(c, "shortlisted")
                              }
                              className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-600 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-60"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              <span>Select</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setOfferTarget(c)}
                              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-sm"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>Offer</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : candidates.length === 0 ? (
            <div className="rounded-3xl bg-white border border-dashed border-slate-300 p-12 text-center space-y-2">
              <Users className="h-9 w-9 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                No candidates recorded for this interview session yet.
              </p>
            </div>
          ) : categoryGroups.length === 0 ? (
            <div className="rounded-3xl bg-white border border-dashed border-slate-300 p-12 text-center space-y-3">
              <Users className="h-9 w-9 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                All candidates in this session have been rejected.
              </p>
              <button
                type="button"
                onClick={() => setShowRejectedView(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold transition"
              >
                <UserX className="h-4 w-4" />
                <span>View Rejected Candidates ({rejectedCandidates.length})</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Categories One-by-One */}
              <aside className="lg:col-span-4 space-y-3">
                <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Layers className="h-4 w-4 text-indigo-600" />
                      <span>Categories ({categoryGroups.length})</span>
                    </h2>
                    <span className="text-[11px] text-slate-400">
                      Click to inspect
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {categoryGroups.map((group) => {
                      const isActive =
                        activeGroup?.category === group.category;
                      const aiState = aiFilterByCategory[group.category];
                      return (
                        <button
                          key={group.category}
                          type="button"
                          onClick={() => {
                            setShowRejectedView(false);
                            setSelectedCategory(group.category);
                          }}
                          className={`w-full text-left rounded-2xl border p-4 transition-all duration-200 flex items-center justify-between gap-3 ${
                            isActive
                              ? "bg-gradient-to-r from-indigo-600 to-blue-600 border-indigo-600 text-white shadow-md"
                              : "bg-slate-50/70 border-slate-200 text-slate-800 hover:bg-indigo-50/60 hover:border-indigo-200"
                          }`}
                        >
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm truncate">
                                {group.category}
                              </span>
                              {aiState && (
                                <span
                                  className={`inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                    isActive
                                      ? "bg-white/20 text-white"
                                      : "bg-violet-100 text-violet-700"
                                  }`}
                                >
                                  <Sparkles className="h-2.5 w-2.5" />
                                  AI
                                </span>
                              )}
                            </div>

                            <div
                              className={`flex flex-wrap items-center gap-2 text-[11px] font-medium ${
                                isActive ? "text-blue-100" : "text-slate-500"
                              }`}
                            >
                              <span>
                                {group.candidates.length} candidate
                                {group.candidates.length === 1 ? "" : "s"}
                              </span>
                              {group.avgScore !== null && (
                                <span>• Avg {group.avgScore}%</span>
                              )}
                              {group.offeredCount > 0 && (
                                <span>• {group.offeredCount} offered</span>
                              )}
                            </div>
                          </div>

                          <ChevronRight
                            className={`h-4 w-4 shrink-0 transition-transform ${
                              isActive
                                ? "text-white translate-x-0.5"
                                : "text-slate-400"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </aside>

              {/* Right Column: Selected Category Details + Interview Questions + AI Filter + Candidates */}
              {activeGroup && (
                <section className="lg:col-span-8 space-y-5">
                  {/* Category Header + AI Suggestion Filter Action */}
                  <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                      <div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                          <Layers className="h-3.5 w-3.5" />
                          <span>Selected Category</span>
                        </div>
                        <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                          {activeGroup.category}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {activeGroup.candidates.length} candidate
                          {activeGroup.candidates.length === 1 ? "" : "s"} •{" "}
                          {categoryQuestions.length} interview question
                          {categoryQuestions.length === 1 ? "" : "s"} available
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {activeAiFilter && (
                          <button
                            type="button"
                            onClick={() =>
                              toggleAiFilterView(activeGroup.category)
                            }
                            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                              activeAiFilter.filterActive
                                ? "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                                : "bg-violet-50 border-violet-300 text-violet-800 hover:bg-violet-100"
                            }`}
                          >
                            {activeAiFilter.filterActive
                              ? `Show All (${activeGroup.candidates.length})`
                              : `Filter Good Ones (${activeAiFilter.recommendedIds.length})`}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={
                            aiFilteringCategory === activeGroup.category
                          }
                          onClick={() =>
                            handleRunCategoryAiFilter(
                              activeGroup.category,
                              activeGroup.candidates
                            )
                          }
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition"
                        >
                          {aiFilteringCategory === activeGroup.category ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>AI Filtering...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-4 w-4" />
                              <span>AI Suggest Good Candidates</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* AI Summary Banner */}
                    {activeAiFilter && (
                      <div className="rounded-2xl bg-gradient-to-r from-violet-50 to-indigo-50 border border-violet-200 p-4 space-y-1.5 animate-fade-up">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-900">
                            <Sparkles className="h-4 w-4 text-violet-600" />
                            <span>
                              AI Filter Result (
                              {activeAiFilter.confidence === "ai"
                                ? activeAiFilter.provider.toUpperCase()
                                : "Smart Scoring"}
                              )
                            </span>
                          </div>
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white border border-violet-200 text-violet-700">
                            {activeAiFilter.recommendedIds.length} Recommended
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {activeAiFilter.summary}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* On-Screen Interview Questions Section */}
                  <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <HelpCircle className="h-4 w-4 text-indigo-600" />
                        <span>
                          {activeGroup.category} Interview Questions
                        </span>
                      </h3>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
                        {categoryQuestions.length} Questions
                      </span>
                    </div>

                    <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                      {categoryQuestions.map((q, idx) => (
                        <div
                          key={q.key}
                          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900 flex-1">
                              <span className="text-indigo-600 mr-1.5">
                                Q{idx + 1}.
                              </span>
                              {q.question}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700">
                                {q.subTech}
                              </span>
                              {q.difficulty && (
                                <span
                                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                                    q.difficulty === "easy"
                                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                      : q.difficulty === "hard"
                                        ? "bg-red-50 border-red-200 text-red-700"
                                        : "bg-amber-50 border-amber-200 text-amber-700"
                                  }`}
                                >
                                  {q.difficulty}
                                </span>
                              )}
                            </div>
                          </div>

                          {q.expectedHint && (
                            <p className="text-xs text-slate-500">
                              Expected focus: {q.expectedHint}
                            </p>
                          )}

                          {q.fromLogged && (
                            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold">
                              <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                <CheckCircle2 className="h-3 w-3" />
                                Yes: {q.yesCount}
                              </span>
                              <span className="inline-flex items-center gap-1 text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                                <XCircle className="h-3 w-3" />
                                No: {q.noCount}
                              </span>
                              {q.skippedCount > 0 && (
                                <span className="text-slate-600 bg-slate-200/70 px-2 py-0.5 rounded-full">
                                  Skipped: {q.skippedCount}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Candidates List in Active Category */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                        {activeAiFilter?.filterActive
                          ? `AI Recommended Candidates (${displayedCandidates.length})`
                          : `Candidates (${displayedCandidates.length})`}
                      </h3>
                    </div>

                    {displayedCandidates.length === 0 ? (
                      <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 space-y-2">
                        <p>
                          No candidates passed the AI filter threshold in this
                          category.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            toggleAiFilterView(activeGroup.category)
                          }
                          className="text-xs font-bold text-indigo-600 hover:underline"
                        >
                          Show all candidates
                        </button>
                      </div>
                    ) : (
                      displayedCandidates.map((c, idx) => {
                        const badge = getStatusBadgeMeta(c.status);
                        const aiRank = activeAiFilter?.rankings[c._id];
                        const verdictMeta = aiRank
                          ? getVerdictMeta(aiRank.verdict)
                          : null;
                        const singleAnalysis = analysisById[c._id];
                        const isRecommended = Boolean(
                          activeAiFilter?.recommendedIds.includes(c._id)
                        );
                        const isBusy = updatingStatusId === c._id;

                        return (
                          <div
                            key={c._id}
                            style={{
                              animationDelay: `${Math.min(idx * 60, 360)}ms`,
                            }}
                            className={`rounded-3xl bg-white border shadow-sm p-5 sm:p-6 space-y-4 transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 animate-card-pop ${
                              isRecommended
                                ? "border-violet-300 ring-2 ring-violet-100"
                                : "border-slate-200 hover:border-indigo-200"
                            }`}
                          >
                            {/* Candidate Header */}
                            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex items-center justify-center h-7 min-w-[28px] px-2 rounded-lg text-xs font-extrabold border ${
                                      idx === 0
                                        ? "bg-amber-100 border-amber-300 text-amber-800"
                                        : "bg-slate-100 border-slate-200 text-slate-700"
                                    }`}
                                  >
                                    #{idx + 1}
                                  </span>
                                  <h4 className="text-lg font-bold text-slate-900">
                                    {c.fullName}
                                  </h4>
                                  <span
                                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badge.className}`}
                                  >
                                    {badge.label}
                                  </span>
                                  {verdictMeta && aiRank && (
                                    <span
                                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${verdictMeta.className}`}
                                    >
                                      <Sparkles className="h-3 w-3" />
                                      {verdictMeta.label} • {aiRank.fitScore}%
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                                  <span className="inline-flex items-center gap-1">
                                    <Mail className="h-3.5 w-3.5" />
                                    {c.email}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <Phone className="h-3.5 w-3.5" />
                                    {c.phone}
                                  </span>
                                  {c.qualification && (
                                    <span className="inline-flex items-center gap-1">
                                      <GraduationCap className="h-3.5 w-3.5 text-indigo-500" />
                                      {c.qualification}
                                    </span>
                                  )}
                                  {(c.marks?.evaluatedBy?.name ||
                                    c.marks?.evaluatorSnapshot?.name) && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                      {c.marks?.evaluatedBy?.livePhoto ||
                                      c.marks?.evaluatorSnapshot?.photo ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                          src={
                                            c.marks?.evaluatedBy?.livePhoto ||
                                            c.marks?.evaluatorSnapshot?.photo
                                          }
                                          alt={
                                            c.marks?.evaluatedBy?.name ||
                                            c.marks?.evaluatorSnapshot?.name ||
                                            "Interviewer"
                                          }
                                          className="h-4 w-4 rounded-full object-cover"
                                        />
                                      ) : (
                                        <UserIcon className="h-3 w-3 text-indigo-500" />
                                      )}
                                      <span>
                                        {c.marks?.evaluatedBy?.name ||
                                          c.marks?.evaluatorSnapshot?.name}
                                      </span>
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Score Badge */}
                              {c.marks ? (
                                <div className="flex items-center gap-2 shrink-0 text-center text-xs">
                                  <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-1.5">
                                    <div className="text-[10px] font-semibold text-indigo-600 uppercase">
                                      Total
                                    </div>
                                    <div className="text-base font-extrabold text-indigo-900">
                                      {c.marks.totalScore}%
                                    </div>
                                  </div>
                                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                                    <div className="text-[10px] text-slate-400">
                                      Tech
                                    </div>
                                    <div className="font-bold text-slate-800">
                                      {c.marks.technical}
                                    </div>
                                  </div>
                                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                                    <div className="text-[10px] text-slate-400">
                                      Comm
                                    </div>
                                    <div className="font-bold text-slate-800">
                                      {c.marks.communication}
                                    </div>
                                  </div>
                                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                                    <div className="text-[10px] text-slate-400">
                                      PS
                                    </div>
                                    <div className="font-bold text-slate-800">
                                      {c.marks.problemSolving}
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <span className="text-xs font-semibold text-slate-400 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl self-start">
                                  Not Scored Yet
                                </span>
                              )}
                            </div>

                            {/* AI Reason Line */}
                            {aiRank && (
                              <div className="rounded-xl bg-violet-50/70 border border-violet-200 px-3.5 py-2 text-xs text-violet-900 flex items-start gap-2">
                                <Award className="h-4 w-4 text-violet-600 shrink-0 mt-0.5" />
                                <span>{aiRank.reason}</span>
                              </div>
                            )}

                            {/* Feedback */}
                            {c.marks?.feedback && (
                              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 flex items-start gap-2">
                                <MessageSquareText className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                                <p className="leading-relaxed">
                                  {c.marks.feedback}
                                </p>
                              </div>
                            )}

                            {/* Single AI Analysis Summary */}
                            {singleAnalysis && (
                              <div className="rounded-xl bg-indigo-50/50 border border-indigo-100 p-3 text-xs text-slate-700 space-y-1">
                                <div className="font-bold text-indigo-900 flex items-center gap-1">
                                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                                  <span>AI Evaluation Summary</span>
                                </div>
                                <p>{singleAnalysis.summary}</p>
                                <p className="font-semibold text-indigo-800">
                                  Recommendation:{" "}
                                  {singleAnalysis.recommendation}
                                </p>
                              </div>
                            )}

                            {/* Candidate's Logged Question Answers */}
                            {c.questionResponses &&
                              c.questionResponses.length > 0 && (
                                <div className="space-y-2">
                                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                    Interview Question Responses (
                                    {c.questionResponses.length})
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {c.questionResponses.map((qr) => (
                                      <div
                                        key={qr.questionId}
                                        className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs flex items-start justify-between gap-2"
                                      >
                                        <div className="min-w-0">
                                          <div className="font-semibold text-slate-800 leading-snug">
                                            {qr.question}
                                          </div>
                                          <div className="text-[10px] text-slate-400 mt-0.5">
                                            {qr.subTech}
                                            {qr.note ? ` • ${qr.note}` : ""}
                                          </div>
                                        </div>
                                        {qr.accepted || qr.answer === "yes" ? (
                                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold shrink-0">
                                            <CheckCircle2 className="h-3 w-3" />
                                            Yes
                                          </span>
                                        ) : qr.answer === "no" ? (
                                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-bold shrink-0">
                                            <XCircle className="h-3 w-3" />
                                            No
                                          </span>
                                        ) : (
                                          <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 font-semibold shrink-0">
                                            Skip
                                          </span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                            {/* Candidate's Practical Coding Section (Separate from Theory Mark) */}
                            <div
                              className={`rounded-2xl border p-4 space-y-3 ${
                                c.practicalTest?.completed
                                  ? "bg-cyan-50/50 border-cyan-200"
                                  : "bg-slate-50/70 border-slate-200"
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                                    <Code2
                                      className={`h-4 w-4 ${
                                        c.practicalTest?.completed
                                          ? "text-cyan-600"
                                          : "text-slate-400"
                                      }`}
                                    />
                                    <span>Practical Coding Section</span>
                                  </span>
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-500">
                                    Optional • Separate Mark
                                  </span>
                                </div>

                                {c.practicalTest?.completed ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs font-extrabold">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Done • {c.practicalTest.score ?? 0}%
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-0.5 rounded-full bg-slate-200/70 text-slate-600 text-xs font-semibold">
                                    Not Done
                                  </span>
                                )}
                              </div>

                              {c.practicalTest?.completed && (
                                <div className="space-y-2.5 text-xs">
                                  <div className="rounded-xl bg-white border border-cyan-100 p-3 space-y-1">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="font-bold text-slate-900">
                                        {c.practicalTest.questionTitle ||
                                          "Practical Coding Question"}
                                      </span>
                                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase">
                                        <span className="px-2 py-0.5 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-700">
                                          {c.practicalTest.language}
                                        </span>
                                        {c.practicalTest.difficulty && (
                                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                            {c.practicalTest.difficulty}
                                          </span>
                                        )}
                                        {typeof c.practicalTest.durationMinutes ===
                                          "number" && (
                                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                            {c.practicalTest.durationMinutes} min
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <p className="text-slate-600 whitespace-pre-line leading-relaxed">
                                      {c.practicalTest.questionPrompt}
                                    </p>
                                  </div>

                                  {(c.practicalTest.verdict ||
                                    c.practicalTest.summary) && (
                                    <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1">
                                      {c.practicalTest.verdict && (
                                        <div className="font-bold text-cyan-800">
                                          AI Verdict: {c.practicalTest.verdict}
                                        </div>
                                      )}
                                      {c.practicalTest.summary && (
                                        <p className="text-slate-600 leading-relaxed">
                                          {c.practicalTest.summary}
                                        </p>
                                      )}
                                    </div>
                                  )}

                                  {c.practicalTest.code && (
                                    <div className="space-y-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedCodeIds((prev) => ({
                                            ...prev,
                                            [c._id]: !prev[c._id],
                                          }))
                                        }
                                        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-cyan-700 hover:text-cyan-900"
                                      >
                                        <Code2 className="h-3.5 w-3.5" />
                                        <span>
                                          {expandedCodeIds[c._id]
                                            ? "Hide Submitted Code"
                                            : "View Submitted Code"}
                                        </span>
                                      </button>

                                      {expandedCodeIds[c._id] && (
                                        <pre className="rounded-xl bg-[#1e1e1e] text-[#d4d4d4] border border-[#3c3c3c] p-3.5 text-[11px] font-mono leading-relaxed overflow-x-auto max-h-64">
                                          <code>{c.practicalTest.code}</code>
                                        </pre>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Footer Links & Action Buttons (AI, Select, Reject, Offer) */}
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-slate-100">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                {c.resumeUrl && (
                                  <a
                                    href={c.resumeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold transition"
                                  >
                                    <FileText className="h-3.5 w-3.5 text-indigo-600" />
                                    <span>Resume</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                                {c.offerLetter?.pdfUrl && (
                                  <a
                                    href={c.offerLetter.pdfUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold transition"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                    <span>Offer PDF</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={analyzingId === c._id}
                                  onClick={() => handleRunSingleAi(c)}
                                  className="px-3 py-2 rounded-xl bg-violet-50 border border-violet-200 hover:bg-violet-100 disabled:opacity-60 text-violet-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                >
                                  {analyzingId === c._id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Sparkles className="h-3.5 w-3.5" />
                                  )}
                                  <span>AI Insight</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleUpdateStatus(c, "shortlisted")
                                  }
                                  className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition disabled:opacity-60 ${
                                    c.status === "shortlisted"
                                      ? "bg-emerald-600 border-emerald-600 text-white"
                                      : "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-600 hover:text-white"
                                  }`}
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <UserCheck className="h-3.5 w-3.5" />
                                  )}
                                  <span>Select</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleUpdateStatus(c, "rejected")
                                  }
                                  className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition disabled:opacity-60 ${
                                    c.status === "rejected"
                                      ? "bg-red-600 border-red-600 text-white"
                                      : "bg-red-50 border-red-200 text-red-700 hover:bg-red-600 hover:text-white"
                                  }`}
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <UserX className="h-3.5 w-3.5" />
                                  )}
                                  <span>Reject</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setOfferTarget(c)}
                                  className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-sm ${
                                    c.status === "offered"
                                      ? "bg-indigo-700 hover:bg-indigo-800 text-white"
                                      : "bg-indigo-600 hover:bg-indigo-700 text-white"
                                  }`}
                                >
                                  <Send className="h-3.5 w-3.5" />
                                  <span>
                                    {c.status === "offered"
                                      ? "Re-send Offer"
                                      : "Offer"}
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}

      {/* Shared Offer Letter Modal */}
      <OfferLetterModal
        candidate={offerTarget}
        companyName={companyName}
        onClose={() => setOfferTarget(null)}
        onOfferSuccess={handleOfferSuccess}
      />
    </main>
  );
}
