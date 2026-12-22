"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  ExternalLink,
  FileText,
  Filter,
  GraduationCap,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  Mail,
  MessageCircle,
  Phone,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { CandidateOnboardingSection } from "@/components/CandidateOnboardingSection";
import type { CandidateDTO } from "@/types/candidate";

function toLocalDateKey(isoString?: string): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

interface InterviewerDashboardClientProps {
  interviewerName: string;
  interviewerEmail: string;
  interviewerPhone?: string;
  companyName?: string;
  portalCode?: string;
  livePhoto?: string;
  activatedAt?: string;
}

export function InterviewerDashboardClient({
  interviewerName,
  interviewerEmail,
  interviewerPhone,
  companyName,
  portalCode,
  livePhoto,
  activatedAt,
}: InterviewerDashboardClientProps) {
  const [candidates, setCandidates] = useState<CandidateDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);

  // Interview List filters
  const [filterDate, setFilterDate] = useState("");
  const [filterCourse, setFilterCourse] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Finish Portal state
  const [finishingPortal, setFinishingPortal] = useState(false);
  const [portalFinished, setPortalFinished] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);

  const loadCandidates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/candidates");
      const data = await res.json();
      if (res.ok) {
        setCandidates(data.candidates || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCandidates();
  }, [loadCandidates]);

  const courseOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of candidates) {
      if (c.course?.trim()) set.add(c.course.trim());
      if (c.techStack?.trim()) set.add(c.techStack.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      if (filterCourse !== "all") {
        const target = filterCourse.toLowerCase();
        const matchesCourse =
          c.course?.trim().toLowerCase() === target ||
          c.techStack?.trim().toLowerCase() === target;
        if (!matchesCourse) return false;
      }

      if (filterDate) {
        const candidateDateIso = c.marks?.evaluatedAt || c.createdAt;
        if (toLocalDateKey(candidateDateIso) !== filterDate) {
          return false;
        }
      }

      if (normalizedSearch) {
        const haystack = [
          c.fullName,
          c.email,
          c.phone,
          c.course,
          c.qualification,
          c.techStack,
          c.position,
          ...(c.subTechnologies || []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(normalizedSearch)) return false;
      }

      return true;
    });
  }, [candidates, filterCourse, filterDate, searchQuery]);

  const hasActiveFilters =
    filterDate !== "" || filterCourse !== "all" || searchQuery.trim() !== "";

  function handleResetFilters() {
    setFilterDate("");
    setFilterCourse("all");
    setSearchQuery("");
  }

  async function handleCopyPortalCode() {
    if (!portalCode) return;
    try {
      await navigator.clipboard.writeText(portalCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  async function handleFinishPortal() {
    if (finishingPortal || portalFinished) return;
    setFinishError(null);
    setFinishingPortal(true);
    try {
      const res = await fetch("/api/interviewer/finish", {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFinishError(
          data.error || "Unable to finish portal. Please try again."
        );
        setFinishingPortal(false);
        return;
      }

      setPortalFinished(true);
      const exitUrl = portalCode
        ? `/interviewer/login?code=${encodeURIComponent(portalCode)}&expired=1`
        : "/interviewer/login?expired=1";
      setTimeout(() => {
        window.location.assign(exitUrl);
      }, 1800);
    } catch {
      setFinishError("Network error while finishing portal.");
      setFinishingPortal(false);
    }
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Dedicated Interviewer Portal Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-emerald-950 to-teal-900 animate-gradient-shift text-white p-6 sm:p-8 shadow-lg animate-fade-up">
        <div className="pointer-events-none absolute -top-14 -right-14 h-48 w-48 rounded-full bg-emerald-400/20 blur-2xl animate-float-slow" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-teal-400/20 blur-2xl animate-float-slow" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          {/* Left: Live Photo & Interviewer Profile Details */}
          <div className="flex items-start sm:items-center gap-4 sm:gap-5">
            {livePhoto ? (
              <a
                href={livePhoto}
                target="_blank"
                rel="noopener noreferrer"
                title="View verification photo"
                className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-white/10 border-2 border-emerald-300/60 overflow-hidden shadow-md shrink-0 hover:opacity-90 transition"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={livePhoto}
                  alt={interviewerName}
                  className="h-full w-full object-cover"
                />
              </a>
            ) : (
              <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-white/10 border border-white/20 backdrop-blur-md flex items-center justify-center shadow-md shrink-0">
                <UserIcon className="h-9 w-9 text-emerald-200" />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-semibold text-emerald-100 backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                <span>Portal Activated</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {interviewerName}
              </h1>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-100/85">
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5 text-emerald-300" />
                  {interviewerEmail}
                </span>
                {interviewerPhone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-teal-300" />
                    {interviewerPhone}
                  </span>
                )}
                {companyName && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5 text-emerald-300" />
                    {companyName}
                  </span>
                )}
                {activatedAt && (
                  <span className="text-emerald-200/80">
                    Verified {new Date(activatedAt).toLocaleString()}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: Portal Code Display & Finish Portal Button */}
          <div className="self-start lg:self-center flex flex-wrap items-center gap-3">
            {portalCode && (
              <button
                type="button"
                onClick={handleCopyPortalCode}
                title="Click to copy portal code"
                className="flex items-center gap-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/20 backdrop-blur-md px-5 py-3 transition"
              >
                <div className="h-10 w-10 rounded-xl bg-emerald-500/25 border border-emerald-300/30 flex items-center justify-center shrink-0">
                  <KeyRound className="h-5 w-5 text-emerald-200" />
                </div>
                <div className="text-left">
                  <div className="text-[11px] font-medium text-emerald-200/85 uppercase tracking-wider">
                    Portal Code
                  </div>
                  <div className="text-lg font-mono font-bold tracking-wider text-white">
                    {portalCode}
                  </div>
                </div>
                <div className="pl-2 text-emerald-200">
                  {copiedCode ? (
                    <Check className="h-4 w-4 text-emerald-300" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </div>
              </button>
            )}

            <button
              type="button"
              disabled={finishingPortal || portalFinished}
              onClick={handleFinishPortal}
              className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 disabled:opacity-60 text-slate-950 font-bold text-sm px-5 py-3.5 shadow-lg shadow-emerald-950/30 transition hover:scale-[1.02] active:scale-[0.98]"
            >
              {finishingPortal ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Finishing...</span>
                </>
              ) : (
                <>
                  <LogOut className="h-4 w-4" />
                  <span>Finish Portal</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {finishError && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 animate-fade-up">
          {finishError}
        </div>
      )}

      {/* Dual-Mode Candidate Onboarding Section */}
      <CandidateOnboardingSection
        companyName={companyName}
        onCandidateSaved={loadCandidates}
      />

      {/* Dedicated Past Interview List & Evaluation Filters */}
      <section className="bg-white/95 backdrop-blur rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-5 animate-fade-up">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Interview List &amp; Past Evaluations
              </h2>
              <p className="text-xs text-slate-500">
                Filter past evaluations by interview date and course category.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 self-start lg:self-center">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              Showing {filteredCandidates.length} of {candidates.length}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600 transition"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Date & Course Category Filter Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 rounded-2xl bg-slate-50/80 border border-slate-200/80 p-3.5">
          <div className="md:col-span-5 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search candidate, email, tech stack..."
              className="w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none"
            />
          </div>

          <div className="md:col-span-4 relative">
            <Filter className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={filterCourse}
              onChange={(e) => setFilterCourse(e.target.value)}
              aria-label="Filter by course category"
              className="w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none"
            >
              <option value="all">All Course Categories</option>
              {courseOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 relative">
            <Calendar className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              aria-label="Filter by interview date"
              className="w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none"
            />
          </div>
        </div>

        {/* Filtered Interview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {loading ? (
            <div className="col-span-full rounded-2xl bg-slate-50/70 border border-slate-200 p-10 text-center text-sm text-slate-500">
              Loading interviews...
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="col-span-full rounded-2xl bg-slate-50/70 border border-dashed border-slate-300 p-10 text-center space-y-2">
              <div className="mx-auto h-11 w-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-slate-800">
                {hasActiveFilters
                  ? "No candidates match the selected date and course filters."
                  : "No interviews recorded yet."}
              </p>
              <p className="text-xs text-slate-500">
                {hasActiveFilters
                  ? "Try clearing your date or course category filter to see other evaluations."
                  : "Onboard a candidate above and click 'Add Candidate & Start Interview' to begin."}
              </p>
            </div>
          ) : (
            filteredCandidates.map((c) => {
              const displayDate = c.marks?.evaluatedAt || c.createdAt;
              const yesCount = (c.questionResponses || []).filter(
                (r) => r.accepted || r.answer === "yes"
              ).length;
              const totalLogged = (c.questionResponses || []).filter(
                (r) => r.answer !== "skipped"
              ).length;

              return (
                <div
                  key={c._id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-sm hover:shadow-md hover:border-emerald-200 hover:-translate-y-0.5 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-900 truncate">
                          {c.fullName}
                        </h3>
                        <p className="text-xs text-slate-500 truncate">
                          {c.position || c.techStack || c.course || "Candidate"}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full capitalize ${
                            c.status === "interviewed" ||
                            c.status === "shortlisted" ||
                            c.status === "offered"
                              ? "bg-emerald-50 border border-emerald-200 text-emerald-700"
                              : c.status === "rejected"
                                ? "bg-red-50 border border-red-200 text-red-700"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {c.status}
                        </span>
                        {c.source === "whatsapp" ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                            <MessageCircle className="h-2.5 w-2.5" />
                            WhatsApp CV
                          </span>
                        ) : c.source === "cv_upload" ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-700">
                            <Sparkles className="h-2.5 w-2.5" />
                            AI Parsed
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Course, Qualification, Tech Stack badges */}
                    <div className="flex flex-wrap gap-1.5">
                      {c.qualification && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
                          <GraduationCap className="h-3 w-3 text-emerald-600" />
                          {c.qualification}
                        </span>
                      )}
                      {c.course && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
                          <BookOpen className="h-3 w-3 text-teal-600" />
                          {c.course}
                        </span>
                      )}
                      {c.techStack && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                          <Layers className="h-3 w-3" />
                          {c.techStack}
                        </span>
                      )}
                    </div>

                    {c.subTechnologies && c.subTechnologies.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {c.subTechnologies.slice(0, 4).map((sub) => (
                          <span
                            key={sub}
                            className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-teal-50/70 text-teal-700 border border-teal-100"
                          >
                            {sub}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="space-y-1 text-xs text-slate-500">
                      <div className="flex items-center gap-1.5 truncate">
                        <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{c.email}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span>{c.phone}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span>
                          {c.marks?.evaluatedAt ? "Evaluated" : "Added"}{" "}
                          {new Date(displayDate).toLocaleDateString()}
                        </span>
                      </div>
                      {c.companyName && (
                        <div className="flex items-center gap-1.5 truncate">
                          <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{c.companyName}</span>
                        </div>
                      )}
                    </div>

                    {c.resumeUrl && (
                      <a
                        href={c.resumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Open Candidate Resume</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}

                    {/* Practical Coding Status (Optional, Separate from Theory Score) */}
                    <div
                      className={`rounded-xl border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                        c.practicalTest?.completed
                          ? "bg-cyan-50/70 border-cyan-200 text-cyan-900"
                          : "bg-slate-50 border-slate-200 text-slate-600"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Code2
                          className={`h-3.5 w-3.5 ${
                            c.practicalTest?.completed
                              ? "text-cyan-600"
                              : "text-slate-400"
                          }`}
                        />
                        <span>Practical (Optional)</span>
                      </span>
                      {c.practicalTest?.completed ? (
                        <span className="font-bold text-cyan-800 bg-white border border-cyan-200 px-2 py-0.5 rounded-full text-[11px]">
                          Done • {c.practicalTest.score ?? 0}%
                        </span>
                      ) : (
                        <span className="font-semibold text-slate-500 text-[11px]">
                          Not Done
                        </span>
                      )}
                    </div>

                    {(c.marks || totalLogged > 0) && (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                        {c.marks && (
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-800">
                              Overall Score
                            </span>
                            <span className="font-bold text-emerald-700">
                              {c.marks.totalScore}%
                            </span>
                          </div>
                        )}
                        {c.marks && (
                          <div className="text-slate-500">
                            Tech {c.marks.technical} • Comm{" "}
                            {c.marks.communication} • PS{" "}
                            {c.marks.problemSolving}
                          </div>
                        )}
                        {totalLogged > 0 && (
                          <div className="flex items-center gap-1 text-emerald-700 font-medium pt-0.5">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              Accepted answers (Yes): {yesCount} / {totalLogged}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <Link
                    href={`/interviewer/evaluate/${c._id}`}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition shadow-sm"
                  >
                    <span>
                      {c.marks ? "View / Re-Evaluate" : "Start Evaluation"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Full-Screen Confirmation Overlay When Interviewer Portal Finishes */}
      {portalFinished && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-6 animate-fade-up"
        >
          <div className="max-w-sm w-full rounded-3xl border border-emerald-400/35 bg-slate-900/95 p-8 text-center shadow-2xl space-y-4">
            <div className="mx-auto h-16 w-16 rounded-full bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center shadow-lg shadow-emerald-500/25">
              <CheckCircle2 className="h-9 w-9 text-emerald-300" />
            </div>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Successfully finished
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              All interview data has been saved to MongoDB. Exiting portal...
            </p>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300 pt-1">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Redirecting to login</span>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
