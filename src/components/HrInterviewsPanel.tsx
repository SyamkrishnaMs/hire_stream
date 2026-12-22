"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Filter,
  Layers,
  Loader2,
  Mail,
  Phone,
  RotateCcw,
  Search,
  Send,
  Trophy,
  User as UserIcon,
  UserCheck,
  Users,
  UserX,
  X,
} from "lucide-react";
import {
  getCandidateCategory,
  getInitials,
  groupCandidatesByDate,
  UNASSIGNED_INTERVIEWER_KEY,
} from "@/lib/interview-grouping";
import type { CandidateStatus } from "@/models/Candidate";
import type { CandidateDTO } from "@/types/candidate";
import { OfferLetterModal } from "@/components/OfferLetterModal";

interface HrInterviewsPanelProps {
  companyName: string;
}

export function HrInterviewsPanel({ companyName }: HrInterviewsPanelProps) {
  const [candidates, setCandidates] = useState<CandidateDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [showRejectedView, setShowRejectedView] = useState(false);
  const [showHiringRecordsView, setShowHiringRecordsView] = useState(false);
  const [loadingHiringRecords, setLoadingHiringRecords] = useState(false);
  const [hiringDates, setHiringDates] = useState<
    Array<{
      dateKey: string;
      dateLabel: string;
      selectedCount: number;
      offeredCount: number;
      records: Array<{
        _id: string;
        candidateId: string;
        status: "shortlisted" | "offered";
        candidate: {
          fullName: string;
          email: string;
          phone: string;
          qualification?: string;
          category: string;
          position?: string;
          resumeUrl?: string;
        };
        interviewer: {
          id?: string;
          name: string;
          email: string;
          phone?: string;
          photo?: string;
          portalCode?: string;
        };
        marks?: { totalScore: number };
        practicalTest?: { completed: boolean; score?: number };
        offerLetter?: {
          pdfUrl?: string;
          salary?: string;
          joiningDate?: string;
          sentVia?: string[];
        };
      }>;
    }>
  >([]);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [offerTarget, setOfferTarget] = useState<CandidateDTO | null>(null);

  const loadHiringRecords = useCallback(async () => {
    setLoadingHiringRecords(true);
    setError(null);
    try {
      const res = await fetch("/api/hr/hiring-records");
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load selected & offered records.");
        return;
      }
      setHiringDates(data.dates || []);
    } catch {
      setError("Network error while loading selected & offered records.");
    } finally {
      setLoadingHiringRecords(false);
    }
  }, []);

  const loadCandidates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/candidates");
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load interview records.");
        return;
      }
      setCandidates(data.candidates || []);
    } catch {
      setError("Network error while loading candidate interviews.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCandidates();
  }, [loadCandidates]);

  const rejectedCandidates = useMemo(
    () =>
      candidates
        .filter((c) => c.status === "rejected")
        .sort(
          (a, b) =>
            new Date(b.updatedAt || b.createdAt).getTime() -
            new Date(a.updatedAt || a.createdAt).getTime()
        ),
    [candidates]
  );

  const activeCandidates = useMemo(
    () => candidates.filter((c) => c.status !== "rejected"),
    [candidates]
  );

  const allDateGroups = useMemo(
    () => groupCandidatesByDate(activeCandidates),
    [activeCandidates]
  );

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
          : nextStatus === "interviewed"
            ? `${candidate.fullName} restored to active interviews.`
            : `${candidate.fullName} updated.`
      );
    } catch {
      setError("Network error while updating candidate status.");
    } finally {
      setUpdatingStatusId(null);
    }
  }

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const group of allDateGroups) {
      for (const cat of group.categories) {
        set.add(cat);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allDateGroups]);

  const filteredDateGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allDateGroups.filter((group) => {
      if (dateFilter && group.dateKey !== dateFilter) return false;
      if (
        categoryFilter !== "all" &&
        !group.categories.some(
          (cat) => cat.toLowerCase() === categoryFilter.toLowerCase()
        )
      ) {
        return false;
      }
      if (q) {
        const haystack = [
          group.dateLabel,
          group.dateKey,
          ...group.interviewers.map((i) => `${i.name} ${i.email}`),
          ...group.categories,
          ...group.candidates.map((c) => `${c.fullName} ${c.email}`),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allDateGroups, searchQuery, categoryFilter, dateFilter]);

  const summaryCounts = useMemo(() => {
    return {
      total: candidates.length,
      evaluated: candidates.filter((c) => Boolean(c.marks)).length,
      selected: candidates.filter((c) => c.status === "shortlisted").length,
      offered: candidates.filter((c) => c.status === "offered").length,
      rejected: candidates.filter((c) => c.status === "rejected").length,
    };
  }, [candidates]);

  const hasFilters =
    categoryFilter !== "all" || dateFilter !== "" || searchQuery.trim() !== "";

  function resetFilters() {
    setCategoryFilter("all");
    setDateFilter("");
    setSearchQuery("");
  }

  return (
    <section className="bg-white/95 backdrop-blur rounded-3xl border border-slate-200 shadow-sm p-6 space-y-5 animate-fade-up">
      {/* Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Interview Details
            </h2>
            <p className="text-xs text-slate-500">
              Click any interview card to view categories, interview questions,
              AI suggestions, reject, or send offer letters
              {companyName ? ` for ${companyName}` : ""}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          <button
            type="button"
            onClick={() => {
              const next = !showHiringRecordsView;
              setShowHiringRecordsView(next);
              if (next) {
                setShowRejectedView(false);
                loadHiringRecords();
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition shadow-sm ${
              showHiringRecordsView
                ? "bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700"
                : "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>
              {showHiringRecordsView
                ? "Active Interviews"
                : "Selected & Offered"}
            </span>
            <span
              className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold ${
                showHiringRecordsView
                  ? "bg-white/25 text-white"
                  : "bg-emerald-200/80 text-emerald-900"
              }`}
            >
              {summaryCounts.selected + summaryCounts.offered}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !showRejectedView;
              setShowRejectedView(next);
              if (next) setShowHiringRecordsView(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition ${
              showRejectedView
                ? "bg-red-600 border-red-600 text-white hover:bg-red-700"
                : "bg-red-50 border-red-200 text-red-700 hover:bg-red-100"
            }`}
          >
            <UserX className="h-3.5 w-3.5" />
            <span>
              {showRejectedView ? "Active Interviews" : "Rejected Candidates"}
            </span>
            <span
              className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold ${
                showRejectedView
                  ? "bg-white/25 text-white"
                  : "bg-red-200/80 text-red-900"
              }`}
            >
              {rejectedCandidates.length}
            </span>
          </button>

          <button
            type="button"
            onClick={loadCandidates}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Total</div>
          <div className="text-xl font-bold text-slate-900">
            {summaryCounts.total}
          </div>
        </div>
        <div className="rounded-2xl bg-sky-50 border border-sky-200 px-4 py-3">
          <div className="text-[11px] font-medium text-sky-700">Evaluated</div>
          <div className="text-xl font-bold text-sky-800">
            {summaryCounts.evaluated}
          </div>
        </div>
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3">
          <div className="text-[11px] font-medium text-emerald-700">
            Selected
          </div>
          <div className="text-xl font-bold text-emerald-800">
            {summaryCounts.selected}
          </div>
        </div>
        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-4 py-3">
          <div className="text-[11px] font-medium text-indigo-700">Offered</div>
          <div className="text-xl font-bold text-indigo-800">
            {summaryCounts.offered}
          </div>
        </div>
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 col-span-2 sm:col-span-1">
          <div className="text-[11px] font-medium text-red-700">Rejected</div>
          <div className="text-xl font-bold text-red-800">
            {summaryCounts.rejected}
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-700 flex items-center justify-between gap-2">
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

      {/* Toast Banner */}
      {toast && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800 flex items-center justify-between gap-2">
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

      {showHiringRecordsView ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-emerald-600" />
                <span>Selected &amp; Offered Records (Date-Wise)</span>
              </h3>
              <p className="text-xs text-slate-500">
                Permanently saved in backend with candidate, offer, and
                interviewer details (preserved even after deleting a portal).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadHiringRecords}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setShowHiringRecordsView(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Interview Cards</span>
              </button>
            </div>
          </div>

          {loadingHiringRecords ? (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-10 text-center text-sm text-slate-500">
              Loading saved selected &amp; offered records...
            </div>
          ) : hiringDates.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-10 text-center space-y-2">
              <UserCheck className="h-8 w-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                No selected or offered candidates saved yet.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {hiringDates.map((dateGroup) => (
                <div
                  key={dateGroup.dateKey}
                  className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 text-white px-3 py-1 text-xs font-bold shadow-sm">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{dateGroup.dateLabel}</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                        {dateGroup.selectedCount} Selected
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700">
                        {dateGroup.offeredCount} Offered
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {dateGroup.records.map((rec) => (
                      <div
                        key={rec._id}
                        className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="font-bold text-slate-900 truncate">
                                {rec.candidate.fullName}
                              </h4>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  rec.status === "offered"
                                    ? "bg-indigo-50 border-indigo-200 text-indigo-700"
                                    : "bg-emerald-50 border-emerald-200 text-emerald-700"
                                }`}
                              >
                                {rec.status === "offered"
                                  ? "Offered"
                                  : "Selected"}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-700">
                                <Layers className="h-3 w-3 text-indigo-500" />
                                {rec.candidate.category}
                              </span>
                              {typeof rec.marks?.totalScore === "number" && (
                                <span className="font-bold text-sky-700">
                                  Theory: {rec.marks.totalScore}%
                                </span>
                              )}
                              {rec.practicalTest?.completed && (
                                <span className="font-bold text-cyan-700">
                                  Practical: {rec.practicalTest.score ?? 0}%
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1 truncate">
                            <Mail className="h-3.5 w-3.5 text-slate-400" />
                            {rec.candidate.email}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            {rec.candidate.phone}
                          </span>
                        </div>

                        {/* Saved Interviewer Details (preserved even after portal delete) */}
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 flex items-center gap-2.5 text-xs">
                          {rec.interviewer.photo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={rec.interviewer.photo}
                              alt={rec.interviewer.name}
                              className="h-8 w-8 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="h-8 w-8 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-bold flex items-center justify-center shrink-0">
                              {getInitials(rec.interviewer.name)}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-slate-800 truncate">
                              Interviewer: {rec.interviewer.name}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {[
                                rec.interviewer.email,
                                rec.interviewer.phone,
                                rec.interviewer.portalCode,
                              ]
                                .filter(Boolean)
                                .join(" • ") || "Saved snapshot"}
                            </div>
                          </div>
                        </div>

                        {/* Offer Info + Links */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                          <div className="flex flex-wrap items-center gap-2 text-slate-600">
                            {rec.offerLetter?.salary && (
                              <span className="font-semibold text-indigo-800">
                                {rec.offerLetter.salary}
                              </span>
                            )}
                            {rec.offerLetter?.joiningDate && (
                              <span className="text-slate-500">
                                Join: {rec.offerLetter.joiningDate}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {rec.candidate.resumeUrl && (
                              <a
                                href={rec.candidate.resumeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:underline"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>Resume</span>
                              </a>
                            )}
                            {rec.offerLetter?.pdfUrl && (
                              <a
                                href={rec.offerLetter.pdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>Offer PDF</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : showRejectedView ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <UserX className="h-4 w-4 text-red-600" />
              <span>Rejected Candidates ({rejectedCandidates.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowRejectedView(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Interview Cards</span>
            </button>
          </div>

          {rejectedCandidates.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-10 text-center space-y-2">
              <UserX className="h-8 w-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                No rejected candidates yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rejectedCandidates.map((c) => {
                const isBusy = updatingStatusId === c._id;
                const cat = getCandidateCategory(c);
                return (
                  <div
                    key={c._id}
                    className="rounded-2xl border border-red-200/80 bg-white p-5 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-bold text-slate-900 truncate">
                            {c.fullName}
                          </h4>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700">
                            Rejected
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-700 text-[11px]">
                            <Layers className="h-3 w-3 text-indigo-500" />
                            {cat}
                          </span>
                          {c.marks?.evaluatedBy?.name && (
                            <span>By {c.marks.evaluatedBy.name}</span>
                          )}
                        </div>
                      </div>
                      {typeof c.marks?.totalScore === "number" && (
                        <span className="px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 text-xs font-extrabold text-slate-800 shrink-0">
                          {c.marks.totalScore}%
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
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        {c.resumeUrl && (
                          <a
                            href={c.resumeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span>Resume</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateStatus(c, "interviewed")}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <ArrowLeft className="h-3 w-3" />
                          )}
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateStatus(c, "shortlisted")}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-600 text-emerald-700 hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition disabled:opacity-60"
                        >
                          <UserCheck className="h-3 w-3" />
                          <span>Select</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setOfferTarget(c)}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Send className="h-3 w-3" />
                          <span>Offer</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
      <>
      {/* Search & Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3">
        <div className="md:col-span-5 relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search interviewer, candidate, category..."
            className="w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 outline-none"
          />
        </div>

        <div className="md:col-span-4 relative">
          <Filter className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-indigo-500 outline-none"
          >
            <option value="all">All Categories (MERN, Digital Marketing...)</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex gap-2">
          <div className="relative flex-1">
            <Calendar className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full pl-9 pr-2.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-indigo-500 outline-none"
            />
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              title="Reset filters"
              className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Interview Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-56 rounded-2xl border border-slate-200 bg-slate-50 animate-pulse p-5"
            />
          ))}
        </div>
      ) : filteredDateGroups.length === 0 ? (
        <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-10 text-center space-y-2">
          <ClipboardCheck className="h-8 w-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            {hasFilters
              ? "No interview dates match your filters."
              : "No candidate interviews recorded for your company yet."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDateGroups.map((group, idx) => {
            const href = `/hr/interviews/${encodeURIComponent(group.dateKey)}`;
            const primaryInterviewer = group.interviewers[0];

            return (
              <Link
                key={group.dateKey}
                href={href}
                style={{ animationDelay: `${Math.min(idx * 55, 330)}ms` }}
                className="group relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-xl hover:shadow-indigo-500/10 hover:border-indigo-300 hover:-translate-y-1 transition-all duration-300 overflow-hidden animate-card-pop"
              >
                {/* Top Accent Line */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-blue-500 to-cyan-400 opacity-0 group-hover:opacity-100 transition-opacity" />

                <div className="space-y-4">
                  {/* Date & Candidate Count Badge */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{group.dateLabel}</span>
                    </span>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
                      <Users className="h-3.5 w-3.5 text-slate-500" />
                      <span>
                        {group.counts.total}{" "}
                        {group.counts.total === 1 ? "Candidate" : "Candidates"}
                      </span>
                    </span>
                  </div>

                  {/* Interviewers on this date (Avatars + Names) */}
                  <div className="flex items-center gap-3">
                    <div className="flex -space-x-2.5 shrink-0">
                      {group.interviewers.slice(0, 3).map((person) => {
                        const isUnassigned =
                          person.id === UNASSIGNED_INTERVIEWER_KEY;
                        return person.photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={person.id}
                            src={person.photo}
                            alt={person.name}
                            className="h-12 w-12 rounded-2xl object-cover border-2 border-white shadow-sm ring-1 ring-indigo-100"
                          />
                        ) : (
                          <div
                            key={person.id}
                            className={`h-12 w-12 rounded-2xl flex items-center justify-center font-bold text-sm border-2 border-white shadow-sm ring-1 ring-slate-200 ${
                              isUnassigned
                                ? "bg-slate-100 text-slate-500"
                                : "bg-gradient-to-br from-indigo-600 to-blue-600 text-white"
                            }`}
                          >
                            {isUnassigned ? (
                              <UserIcon className="h-5 w-5" />
                            ) : (
                              getInitials(person.name)
                            )}
                          </div>
                        );
                      })}
                      {group.interviewers.length > 3 && (
                        <div className="h-12 w-12 rounded-2xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center border-2 border-white shadow-sm">
                          +{group.interviewers.length - 3}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        {group.interviewers.length > 1
                          ? `${group.interviewers.length} Interviewers`
                          : "Interviewer"}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 truncate group-hover:text-indigo-700 transition">
                        {group.interviewers.length > 1
                          ? group.interviewers.map((i) => i.name).join(", ")
                          : primaryInterviewer?.name || "Unassigned"}
                      </h3>
                      <p className="text-[11px] text-slate-500 truncate">
                        Click to view all interviews on {group.dateLabel}
                      </p>
                    </div>
                  </div>

                  {/* Categories Preview */}
                  <div className="flex flex-wrap gap-1.5">
                    {group.categories.slice(0, 3).map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                      >
                        <Layers className="h-3 w-3 text-indigo-500" />
                        {cat}
                      </span>
                    ))}
                    {group.categories.length > 3 && (
                      <span className="inline-flex items-center rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                        +{group.categories.length - 3} more
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Footer: Score, Statuses & Redirect CTA */}
                <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    {group.averageScore !== null && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700">
                        Avg {group.averageScore}%
                      </span>
                    )}
                    {group.counts.practicalDone > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-700">
                        {group.counts.practicalDone} Practical
                      </span>
                    )}
                    {group.counts.offered > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700">
                        {group.counts.offered} Offered
                      </span>
                    )}
                    {group.counts.selected > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                        {group.counts.selected} Selected
                      </span>
                    )}
                    {group.counts.offered === 0 &&
                      group.counts.selected === 0 &&
                      group.averageScore === null && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                          {group.counts.pending} Pending
                        </span>
                      )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 group-hover:translate-x-0.5 transition-transform shrink-0">
                    <span>Open</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
      </>
      )}

      <OfferLetterModal
        candidate={offerTarget}
        companyName={companyName}
        onClose={() => setOfferTarget(null)}
        onOfferSuccess={(updated) => {
          setCandidates((prev) =>
            prev.map((c) => (c._id === updated._id ? updated : c))
          );
          setToast(
            `Offer letter generated & marked Offered for ${updated.fullName}!`
          );
        }}
      />
    </section>
  );
}
