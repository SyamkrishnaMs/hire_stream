"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  Check,
  ExternalLink,
  FileText,
  GraduationCap,
  Layers,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Sparkles,
  Upload,
  User as UserIcon,
  UserPlus,
  X,
} from "lucide-react";
import type { CandidateSource } from "@/models/Candidate";
import {
  getLocalCategorizedStack,
  TECH_STACK_PRESETS,
} from "@/lib/tech-stacks";

type OnboardingMode = "manual" | "auto";

interface ParsedResultMeta {
  provider: "gemini" | "openai" | "heuristic";
  confidence: "ai" | "heuristic";
  summary: string;
  warnings: string[];
}

interface CandidateOnboardingSectionProps {
  companyName?: string;
  onCandidateSaved: () => Promise<void> | void;
}

const QUALIFICATION_SUGGESTIONS = [
  "B.Tech",
  "M.Tech",
  "BE",
  "ME",
  "BCA",
  "MCA",
  "B.Sc",
  "M.Sc",
  "MBA",
  "BBA",
  "B.Com",
  "M.Com",
  "Diploma",
  "PhD",
];

const ACCEPTED_CV_TYPES =
  ".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/png,image/jpeg,image/webp";

export function CandidateOnboardingSection({
  companyName,
  onCandidateSaved,
}: CandidateOnboardingSectionProps) {
  const router = useRouter();
  const [mode, setMode] = useState<OnboardingMode>("manual");

  // Shared editable candidate fields
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [course, setCourse] = useState("");
  const [qualification, setQualification] = useState("");
  const [techStack, setTechStack] = useState("");
  const [position, setPosition] = useState("");
  const [candidateSource, setCandidateSource] =
    useState<CandidateSource>("manual");

  const categorizedStack = useMemo(
    () => (techStack.trim() ? getLocalCategorizedStack(techStack) : null),
    [techStack]
  );

  // Resume state
  const [manualResumeFile, setManualResumeFile] = useState<File | null>(null);
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvText, setCvText] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedResumeUrl, setUploadedResumeUrl] = useState("");
  const [uploadedResumePublicId, setUploadedResumePublicId] = useState("");

  // Processing & feedback state
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [parsedMeta, setParsedMeta] = useState<ParsedResultMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const manualResumeRef = useRef<HTMLInputElement | null>(null);
  const cvFileInputRef = useRef<HTMLInputElement | null>(null);

  function resetFormFields(keepMode = true) {
    setFullName("");
    setPhone("");
    setEmail("");
    setCourse("");
    setQualification("");
    setTechStack("");
    setPosition("");
    setManualResumeFile(null);
    setCvFile(null);
    setCvText("");
    setUploadedResumeUrl("");
    setUploadedResumePublicId("");
    setParsedMeta(null);
    setCandidateSource(keepMode && mode === "auto" ? "whatsapp" : "manual");
    if (manualResumeRef.current) manualResumeRef.current.value = "";
    if (cvFileInputRef.current) cvFileInputRef.current.value = "";
  }

  function handleModeSwitch(nextMode: OnboardingMode) {
    setMode(nextMode);
    setError(null);
    setSuccess(null);
    setCandidateSource(nextMode === "auto" ? "whatsapp" : "manual");
  }

  function handleDroppedCv(file: File | undefined) {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError("CV file size must be 8 MB or less.");
      return;
    }
    setError(null);
    setCvFile(file);
  }

  async function handleParseCv() {
    setError(null);
    setSuccess(null);

    if (!cvFile && !cvText.trim()) {
      setError(
        "Upload a CV file (PDF, DOC, DOCX, TXT, or WhatsApp image) or paste the CV / WhatsApp message text."
      );
      return;
    }

    setParsing(true);
    try {
      const formData = new FormData();
      if (cvFile) {
        formData.append("file", cvFile);
      }
      if (cvText.trim()) {
        formData.append("text", cvText.trim());
      }

      const res = await fetch("/api/candidates/parse-cv", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Unable to parse the CV right now.");
        return;
      }

      const parsed = data.parsed || {};
      setFullName(parsed.fullName || "");
      setEmail(parsed.email || "");
      setPhone(parsed.phone || "");
      setCourse(parsed.course || "");
      setQualification(parsed.qualification || "");
      setPosition(parsed.position || "");
      setUploadedResumeUrl(data.resumeUrl || "");
      setUploadedResumePublicId(data.resumePublicId || "");
      setCandidateSource(cvText.trim() ? "whatsapp" : "cv_upload");

      const warnings: string[] = Array.isArray(parsed.warnings)
        ? [...parsed.warnings]
        : [];
      if (data.uploadWarning) {
        warnings.push(data.uploadWarning);
      }

      setParsedMeta({
        provider: parsed.provider || "heuristic",
        confidence: parsed.confidence || "heuristic",
        summary: parsed.summary || "",
        warnings,
      });

      setSuccess(
        parsed.confidence === "ai"
          ? `Details extracted using ${String(parsed.provider || "AI").toUpperCase()}. Please review and save below.`
          : "Basic extraction complete. Please verify or fill in any missing fields before saving."
      );
    } catch {
      setError("Network error while parsing CV. Please try again.");
    } finally {
      setParsing(false);
    }
  }

  async function handleSaveCandidate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedCourse = course.trim();
    const trimmedQualification = qualification.trim();
    const trimmedPosition = position.trim();

    if (!trimmedName || !trimmedPhone || !trimmedEmail) {
      setError("Full name, mobile number, and email address are required.");
      return;
    }

    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      setError("Please enter a valid candidate email address.");
      return;
    }

    if (mode === "manual" && (!trimmedCourse || !trimmedQualification)) {
      setError("Please enter both the candidate's course and qualification.");
      return;
    }

    if (manualResumeFile && manualResumeFile.size > 8 * 1024 * 1024) {
      setError("Resume file size must be 8 MB or less.");
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("fullName", trimmedName);
      formData.append("phone", trimmedPhone);
      formData.append("email", trimmedEmail);
      formData.append("course", trimmedCourse);
      formData.append("qualification", trimmedQualification);
      formData.append("techStack", techStack.trim());
      if (categorizedStack?.subTechnologies?.length) {
        formData.append(
          "subTechnologies",
          JSON.stringify(categorizedStack.subTechnologies)
        );
      }
      if (companyName) {
        formData.append("companyName", companyName);
      }
      formData.append(
        "position",
        trimmedPosition || techStack.trim() || trimmedCourse || "Candidate"
      );
      formData.append(
        "source",
        mode === "manual" ? "manual" : candidateSource || "whatsapp"
      );

      if (mode === "manual" && manualResumeFile) {
        formData.append("resume", manualResumeFile);
      } else if (uploadedResumeUrl) {
        formData.append("resumeUrl", uploadedResumeUrl);
        formData.append("resumePublicId", uploadedResumePublicId);
      }

      const res = await fetch("/api/candidates", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to save candidate details.");
        return;
      }

      const newCandidateId: string | undefined = data.candidate?._id;
      resetFormFields(true);
      await onCandidateSaved();

      if (newCandidateId) {
        setSuccess(
          `Candidate "${trimmedName}" saved! Starting evaluation...`
        );
        router.push(`/interviewer/evaluate/${newCandidateId}`);
        return;
      }

      setSuccess(
        `Candidate "${trimmedName}" onboarded successfully and added to evaluations.`
      );
    } catch {
      setError("Network error while saving candidate. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bg-white/95 backdrop-blur-md rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden animate-fade-up">
      {/* Subtle animated top accent bar */}
      <div
        className={`h-1 w-full bg-gradient-to-r transition-all duration-500 ${
          mode === "auto"
            ? "from-emerald-500 via-teal-400 to-cyan-500"
            : "from-slate-300 via-emerald-400 to-teal-500"
        }`}
      />

      {/* Redesigned Header with Animated Dual-Mode Toggle Switch */}
      <header className="px-6 sm:px-7 py-5 sm:py-6 bg-gradient-to-b from-slate-50/80 to-white border-b border-slate-100">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Left: Icon + Title + Dynamic Subtitle */}
          <div className="flex items-start sm:items-center gap-3.5">
            <div
              className={`h-12 w-12 rounded-2xl text-white flex items-center justify-center shadow-md shrink-0 transition-all duration-300 ${
                mode === "auto"
                  ? "bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-600 shadow-teal-500/20"
                  : "bg-gradient-to-br from-emerald-600 to-teal-600 shadow-emerald-500/20"
              }`}
            >
              {mode === "auto" ? (
                <Sparkles className="h-5 w-5 transition-transform duration-300 scale-110" />
              ) : (
                <UserPlus className="h-5 w-5 transition-transform duration-300" />
              )}
            </div>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                  Candidate Onboarding
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors duration-300 ${
                    mode === "auto"
                      ? "bg-teal-50 text-teal-700 border border-teal-200/80"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      mode === "auto"
                        ? "bg-teal-500 animate-pulse"
                        : "bg-emerald-500"
                    }`}
                  />
                  {mode === "auto" ? "AI Auto Mode" : "Manual Mode"}
                </span>
                {companyName && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    <Building2 className="h-3 w-3 text-emerald-600" />
                    {companyName}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-[13px] text-slate-500 transition-opacity duration-300">
                {mode === "auto"
                  ? "Upload a CV from WhatsApp or paste message text to auto-populate candidate details with AI."
                  : "Enter candidate details directly or toggle right for automatic AI CV parsing."}
              </p>
            </div>
          </div>

          {/* Right: Animated Toggle Switch (Manual ↔ Automatic) */}
          <div className="self-start lg:self-center inline-flex items-center gap-2.5 rounded-2xl bg-slate-100/90 border border-slate-200/90 p-1.5 shadow-inner">
            <button
              type="button"
              onClick={() => handleModeSwitch("manual")}
              aria-pressed={mode === "manual"}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-300 ${
                mode === "manual"
                  ? "text-emerald-800 bg-white shadow-sm ring-1 ring-slate-200/80"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Manual</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={mode === "auto"}
              aria-label="Toggle between Manual Entry and Automatic AI CV Parsing"
              onClick={() =>
                handleModeSwitch(mode === "manual" ? "auto" : "manual")
              }
              className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-all duration-300 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:ring-offset-2 ${
                mode === "auto"
                  ? "bg-gradient-to-r from-emerald-500 to-teal-500 shadow-inner"
                  : "bg-slate-300/90 hover:bg-slate-300 shadow-inner"
              }`}
            >
              <span
                className={`pointer-events-none flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-md transform transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                  mode === "auto" ? "translate-x-6" : "translate-x-0"
                }`}
              >
                {mode === "auto" ? (
                  <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 text-slate-600" />
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleModeSwitch("auto")}
              aria-pressed={mode === "auto"}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-300 ${
                mode === "auto"
                  ? "text-teal-800 bg-white shadow-sm ring-1 ring-teal-200/80"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Automatic</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Onboarding Body */}
      <div className="p-6 sm:p-7 space-y-6">
        {/* Feedback Banners */}
        {error && (
          <div className="rounded-2xl bg-red-50 border border-red-200/90 px-4 py-3 text-sm text-red-700 flex items-start justify-between gap-2 animate-fade-up">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="text-red-500 hover:text-red-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {success && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200/90 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between gap-2 animate-fade-up">
            <div className="flex items-center gap-2.5">
              <div className="h-5 w-5 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              </div>
              <span>{success}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccess(null)}
              aria-label="Dismiss notification"
              className="text-emerald-700 hover:text-emerald-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Smooth Expanding Panel for Automatic CV Parsing (AI / WhatsApp) */}
        <div
          className={`grid transition-all duration-300 ease-out ${
            mode === "auto"
              ? "grid-rows-[1fr] opacity-100 visible"
              : "grid-rows-[0fr] opacity-0 invisible pointer-events-none"
          }`}
          aria-hidden={mode !== "auto"}
        >
          <div className="overflow-hidden">
            <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-br from-emerald-50/70 via-teal-50/40 to-cyan-50/30 p-5 sm:p-6 space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Drag & Drop CV Upload */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleDroppedCv(e.dataTransfer.files?.[0]);
                  }}
                  className={`rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center text-center transition-all duration-200 ${
                    isDragging
                      ? "border-teal-500 bg-teal-50/80 scale-[1.01]"
                      : "border-emerald-300/80 bg-white/85 hover:border-teal-400 hover:bg-white"
                  }`}
                >
                  <input
                    ref={cvFileInputRef}
                    id="autoCvUpload"
                    type="file"
                    accept={ACCEPTED_CV_TYPES}
                    onChange={(e) => handleDroppedCv(e.target.files?.[0])}
                    className="sr-only"
                  />
                  <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-100 text-teal-700 flex items-center justify-center mb-3 shadow-sm">
                    <Upload className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800">
                    Drop WhatsApp CV file here
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs">
                    PDF, DOC, DOCX, TXT, or CV screenshots/photos (PNG, JPG,
                    WEBP • max 8 MB)
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <label
                      htmlFor="autoCvUpload"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer shadow-sm transition"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>{cvFile ? "Change File" : "Browse CV File"}</span>
                    </label>
                    {cvFile && (
                      <button
                        type="button"
                        onClick={() => {
                          setCvFile(null);
                          if (cvFileInputRef.current) {
                            cvFileInputRef.current.value = "";
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:text-red-600 hover:border-red-200 transition"
                      >
                        <span className="max-w-[160px] truncate">
                          {cvFile.name}
                        </span>
                        <X className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Paste WhatsApp Message / CV Text */}
                <div className="flex flex-col space-y-2">
                  <label
                    htmlFor="whatsappCvText"
                    className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-teal-600" />
                    <span>Or paste WhatsApp message / CV text</span>
                  </label>
                  <textarea
                    id="whatsappCvText"
                    rows={5}
                    value={cvText}
                    onChange={(e) => setCvText(e.target.value)}
                    placeholder={`Example:\nName: Priya Nair\nMobile: +91 9876543210\nEmail: priya@example.com\nQualification: MCA\nCourse: Computer Applications`}
                    className="flex-1 w-full rounded-2xl border border-slate-200 bg-white/90 focus:bg-white px-4 py-3 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none resize-none transition"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="inline-flex items-center gap-2 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">
                    Source Tag:
                  </span>
                  <select
                    value={candidateSource}
                    onChange={(e) =>
                      setCandidateSource(e.target.value as CandidateSource)
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 transition"
                  >
                    <option value="whatsapp">WhatsApp CV</option>
                    <option value="cv_upload">Direct CV Upload</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={parsing || (!cvFile && !cvText.trim())}
                  onClick={handleParseCv}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm shadow-teal-600/20 transition"
                >
                  {parsing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Extracting with AI...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Extract &amp; Populate Details</span>
                    </>
                  )}
                </button>
              </div>

              {/* Extraction Meta & Warnings */}
              {parsedMeta && (
                <div className="space-y-2.5 pt-3 border-t border-teal-100/80 animate-fade-up">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold ${
                        parsedMeta.confidence === "ai"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      {parsedMeta.confidence === "ai"
                        ? `Extracted by ${parsedMeta.provider.toUpperCase()} AI`
                        : "Extracted with basic text parser"}
                    </span>

                    {uploadedResumeUrl && (
                      <a
                        href={uploadedResumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-teal-700 font-semibold hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Preview Uploaded CV</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  {parsedMeta.summary && (
                    <p className="text-xs text-slate-600 bg-white/90 rounded-xl border border-teal-100 px-3.5 py-2.5 leading-relaxed">
                      <span className="font-semibold text-slate-800">
                        AI Summary:
                      </span>{" "}
                      {parsedMeta.summary}
                    </p>
                  )}

                  {parsedMeta.warnings.length > 0 && (
                    <div className="rounded-xl bg-amber-50/90 border border-amber-200/90 px-3.5 py-2.5 text-xs text-amber-800 space-y-1">
                      {parsedMeta.warnings.map((warning, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                          <span>{warning}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Candidate Details Form */}
        <form onSubmit={handleSaveCandidate} className="space-y-5">
          {mode === "auto" && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 animate-fade-up">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-teal-500" />
                <h3 className="text-sm font-bold text-slate-900">
                  Review &amp; Save Extracted Details
                </h3>
              </div>
              <span className="text-[11px] font-medium text-slate-400">
                Verify or edit any field before saving
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-4">
            <div>
              <label
                htmlFor="onboardFullName"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Full Name <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <UserIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="onboardFullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Aarav Verma"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="onboardPhone"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Mobile / WhatsApp <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Phone className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="onboardPhone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +919876543210"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="onboardEmail"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Email Address <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="onboardEmail"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="candidate@email.com"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="onboardCourse"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Course{" "}
                {mode === "manual" && <span className="text-red-500">*</span>}
              </label>
              <div className="relative">
                <BookOpen className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="onboardCourse"
                  type="text"
                  required={mode === "manual"}
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="e.g. Computer Science, Full Stack"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="onboardQualification"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Qualification{" "}
                {mode === "manual" && <span className="text-red-500">*</span>}
              </label>
              <div className="relative">
                <GraduationCap className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="onboardQualification"
                  type="text"
                  list="qualification-suggestions"
                  required={mode === "manual"}
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="e.g. B.Tech, MCA, MBA"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none transition"
                />
                <datalist id="qualification-suggestions">
                  {QUALIFICATION_SUGGESTIONS.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label
                htmlFor="onboardPosition"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Position / Role{" "}
                <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <div className="relative">
                <Briefcase className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="onboardPosition"
                  type="text"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="Defaults to course if left blank"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none transition"
                />
              </div>
            </div>
          </div>

          {/* Tech Stack Selection & Live Auto-Categorization */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label
                htmlFor="onboardTechStack"
                className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <Layers className="h-4 w-4 text-emerald-600" />
                <span>Tech Stack (Auto-Categorized into Sub-Technologies)</span>
              </label>
              <span className="text-[11px] text-slate-400">
                Select a preset or type a custom stack (e.g. MERN)
              </span>
            </div>

            <div className="flex flex-col md:flex-row gap-2.5">
              <select
                value={
                  TECH_STACK_PRESETS.some((p) => p.name === techStack)
                    ? techStack
                    : ""
                }
                onChange={(e) => {
                  if (e.target.value) setTechStack(e.target.value);
                }}
                aria-label="Choose tech stack preset"
                className="md:w-64 px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none transition"
              >
                <option value="">Choose preset stack...</option>
                {TECH_STACK_PRESETS.map((preset) => (
                  <option key={preset.name} value={preset.name}>
                    {preset.name}
                  </option>
                ))}
              </select>

              <input
                id="onboardTechStack"
                type="text"
                value={techStack}
                onChange={(e) => setTechStack(e.target.value)}
                placeholder="Or type custom tech stack (e.g. MERN, MEAN, Python, DevOps)"
                className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none transition"
              />
            </div>

            {categorizedStack && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">
                  Auto-Categorized:
                </span>
                {categorizedStack.subTechnologies.map((sub) => (
                  <span
                    key={sub}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-emerald-800 text-[11px] font-semibold shadow-sm"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {sub}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Clean Action Footer */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-5 border-t border-slate-100">
            {mode === "manual" ? (
              <div className="flex-1 max-w-md">
                <label
                  htmlFor="manualResumeUpload"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Attach Resume{" "}
                  <span className="text-slate-400 font-normal">
                    (optional • PDF, DOC, DOCX, Image, max 8 MB)
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="manualResumeUpload"
                    className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 hover:bg-emerald-50/50 hover:border-emerald-400 text-xs text-slate-600 cursor-pointer transition overflow-hidden"
                  >
                    <Upload className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span className="truncate font-medium">
                      {manualResumeFile
                        ? manualResumeFile.name
                        : "Choose resume file..."}
                    </span>
                  </label>
                  <input
                    ref={manualResumeRef}
                    id="manualResumeUpload"
                    type="file"
                    accept={ACCEPTED_CV_TYPES}
                    onChange={(e) =>
                      setManualResumeFile(e.target.files?.[0] ?? null)
                    }
                    className="sr-only"
                  />
                  {manualResumeFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setManualResumeFile(null);
                        if (manualResumeRef.current) {
                          manualResumeRef.current.value = "";
                        }
                      }}
                      aria-label="Remove selected resume"
                      className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 transition"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <div
                  className={`h-2 w-2 rounded-full ${
                    uploadedResumeUrl ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                />
                <span>
                  {uploadedResumeUrl
                    ? "Parsed CV is uploaded and will be linked automatically."
                    : "Tip: Use 'Extract & Populate Details' above to auto-fill fields."}
                </span>
              </div>
            )}

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSuccess(null);
                  resetFormFields(true);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-600 hover:text-slate-800 transition"
              >
                Clear
              </button>

              <button
                type="submit"
                disabled={saving}
                className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm shadow-emerald-600/20 inline-flex items-center justify-center gap-2 transition shrink-0"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving &amp; Starting...</span>
                  </>
                ) : (
                  <>
                    <span>Add Candidate &amp; Start Interview</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
