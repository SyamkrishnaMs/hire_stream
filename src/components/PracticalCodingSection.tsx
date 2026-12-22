"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Code2,
  FileCode2,
  FileText,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Timer,
} from "lucide-react";
import {
  getFileExtForLanguage,
  inferLanguageForCategory,
  LANGUAGE_OPTIONS,
} from "@/lib/practical-challenges";
import type { PracticalTestDTO } from "@/types/candidate";

interface PracticalCodingSectionProps {
  candidateId: string;
  candidateName: string;
  category: string;
  initialPractical?: PracticalTestDTO;
  onClose: () => void;
  onVerified: (result: PracticalTestDTO) => void;
}

const TIMER_PRESETS = [10, 15, 20, 30, 45];

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function PracticalCodingSection({
  candidateId,
  candidateName,
  category,
  initialPractical,
  onClose,
  onVerified,
}: PracticalCodingSectionProps) {
  const [language, setLanguage] = useState<string>(
    initialPractical?.language || inferLanguageForCategory(category)
  );
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">(
    initialPractical?.difficulty || "medium"
  );
  const [questionTitle, setQuestionTitle] = useState<string>(
    initialPractical?.questionTitle || ""
  );
  const [questionPrompt, setQuestionPrompt] = useState<string>(
    initialPractical?.questionPrompt || ""
  );
  const [starterCode, setStarterCode] = useState<string>(
    initialPractical?.starterCode || ""
  );
  const [expectedPoints, setExpectedPoints] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string>(
    `solution.${getFileExtForLanguage(
      initialPractical?.language || inferLanguageForCategory(category)
    )}`
  );
  const [code, setCode] = useState<string>(initialPractical?.code || "");
  const [questionSource, setQuestionSource] = useState<"ai" | "catalog" | null>(
    null
  );

  // VS Code editor tab state
  const [activeTab, setActiveTab] = useState<"code" | "problem">("code");
  const [generating, setGenerating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifiedResult, setVerifiedResult] = useState<PracticalTestDTO | null>(
    initialPractical?.completed ? initialPractical : null
  );

  // Timer state
  const [durationMinutes, setDurationMinutes] = useState<number>(
    initialPractical?.durationMinutes || 15
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    (initialPractical?.durationMinutes || 15) * 60
  );
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timeExpired, setTimeExpired] = useState<boolean>(false);
  const didAutoGenerateRef = useRef(false);

  const lineNumbersRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const generateQuestion = useCallback(
    async (opts?: { lang?: string; diff?: "easy" | "medium" | "hard" }) => {
      const targetLang = opts?.lang || language;
      const targetDiff = opts?.diff || difficulty;
      setGenerating(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/candidates/${candidateId}/practical/generate`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              category,
              language: targetLang,
              difficulty: targetDiff,
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Failed to generate coding question.");
          return;
        }
        const ch = data.challenge;
        if (ch) {
          setQuestionTitle(ch.title || "Practical Coding Task");
          setQuestionPrompt(ch.prompt || "");
          setStarterCode(ch.starterCode || "");
          setCode(ch.starterCode || "");
          setLanguage(ch.language || targetLang);
          setDifficulty(ch.difficulty || targetDiff);
          setFileName(
            ch.fileName ||
              `solution.${getFileExtForLanguage(ch.language || targetLang)}`
          );
          setExpectedPoints(
            Array.isArray(ch.expectedPoints) ? ch.expectedPoints : []
          );
          setQuestionSource(data.confidence === "ai" ? "ai" : "catalog");
          setVerifiedResult(null);
        }
      } catch {
        setError("Network error while generating coding question.");
      } finally {
        setGenerating(false);
      }
    },
    [candidateId, category, language, difficulty]
  );

  // Auto-generate a coding question on first open if none exists
  useEffect(() => {
    if (didAutoGenerateRef.current) return;
    didAutoGenerateRef.current = true;
    if (!initialPractical?.questionPrompt) {
      generateQuestion();
    }
  }, [initialPractical?.questionPrompt, generateQuestion]);

  // Live countdown timer
  useEffect(() => {
    if (!timerRunning) return;
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setTimerRunning(false);
          setTimeExpired(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning]);

  function handleSelectDuration(mins: number) {
    const safeMins = Math.max(1, Math.min(180, Math.round(mins)));
    setDurationMinutes(safeMins);
    setRemainingSeconds(safeMins * 60);
    setTimerRunning(false);
    setTimeExpired(false);
  }

  function handleResetTimer() {
    setRemainingSeconds(durationMinutes * 60);
    setTimerRunning(false);
    setTimeExpired(false);
  }

  function handleCodeKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = `${code.slice(0, start)}  ${code.slice(end)}`;
      setCode(updated);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 2;
          textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  }

  function handleSyncScroll() {
    if (lineNumbersRef.current && textareaRef.current) {
      lineNumbersRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  }

  const lines = useMemo(() => {
    const count = Math.max(18, code.split("\n").length + 2);
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [code]);

  const timeSpentSeconds = Math.max(
    0,
    durationMinutes * 60 - remainingSeconds
  );

  async function handleFinishAndVerify() {
    if (!questionPrompt.trim()) {
      setError("Generate a coding question first before verifying.");
      return;
    }
    setTimerRunning(false);
    setVerifying(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/candidates/${candidateId}/practical/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            language,
            questionTitle,
            questionPrompt,
            starterCode,
            code,
            difficulty,
            durationMinutes,
            timeSpentSeconds,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to verify practical code.");
        return;
      }
      if (data.practicalTest) {
        setVerifiedResult(data.practicalTest as PracticalTestDTO);
        onVerified(data.practicalTest as PracticalTestDTO);
      }
    } catch {
      setError("Network error while verifying code with AI.");
    } finally {
      setVerifying(false);
    }
  }

  const timerTone = timeExpired
    ? "bg-red-500/20 border-red-400/50 text-red-200 animate-pulse"
    : remainingSeconds <= 120
      ? "bg-rose-500/20 border-rose-400/40 text-rose-200"
      : remainingSeconds <= 300
        ? "bg-amber-500/20 border-amber-400/40 text-amber-200"
        : "bg-emerald-500/15 border-emerald-400/35 text-emerald-200";

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Top Toolbar: Back + Optional Label + Timer Controls */}
      <div className="rounded-2xl border border-white/10 bg-[#18181b]/95 backdrop-blur-xl p-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 shadow-xl">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-slate-200 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Theory Summary</span>
          </button>

          <div className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-cyan-300" />
            <span className="text-sm font-bold text-white">
              Practical Coding Lab
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200">
              Optional • Separate Mark
            </span>
          </div>
        </div>

        {/* Countdown Timer Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 bg-black/35 border border-white/10 rounded-xl p-1">
            {TIMER_PRESETS.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => handleSelectDuration(mins)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition ${
                  durationMinutes === mins
                    ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/40"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {mins}m
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={180}
              value={durationMinutes}
              onChange={(e) => handleSelectDuration(Number(e.target.value) || 15)}
              aria-label="Custom timer minutes"
              className="w-12 bg-white/[0.06] text-white text-[11px] font-bold text-center rounded-lg py-1 outline-none border border-white/10 focus:border-cyan-400"
            />
          </div>

          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border font-mono text-sm font-extrabold ${timerTone}`}
          >
            {timeExpired ? (
              <Clock className="h-4 w-4" />
            ) : (
              <Timer className="h-4 w-4" />
            )}
            <span>{timeExpired ? "00:00 TIME UP" : formatCountdown(remainingSeconds)}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (timeExpired) {
                handleResetTimer();
                setTimerRunning(true);
              } else {
                setTimerRunning((prev) => !prev);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              timerRunning
                ? "bg-amber-500 hover:bg-amber-400 text-slate-950"
                : "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
            }`}
          >
            {timerRunning ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>{remainingSeconds === durationMinutes * 60 ? "Start" : "Resume"}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleResetTimer}
            title="Reset timer"
            className="p-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-4 py-2.5 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* VS Code Window Shell */}
      <div className="rounded-2xl overflow-hidden border border-[#3c3c3c] bg-[#1e1e1e] shadow-2xl shadow-black/70">
        {/* VS Code Title Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[#323233] border-b border-[#252526] text-xs">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-[#ff5f56]" />
              <span className="h-3 w-3 rounded-full bg-[#ffbd2e]" />
              <span className="h-3 w-3 rounded-full bg-[#27c93f]" />
            </div>
            <span className="text-slate-300 font-medium hidden sm:inline">
              {candidateName} — Practical Workspace ({category})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={language}
              onChange={(e) => {
                const nextLang = e.target.value;
                setLanguage(nextLang);
                setFileName(`solution.${getFileExtForLanguage(nextLang)}`);
              }}
              aria-label="Select coding language"
              className="bg-[#252526] text-slate-200 border border-[#454545] rounded-md px-2 py-1 text-[11px] font-medium outline-none focus:border-[#007acc]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={difficulty}
              onChange={(e) =>
                setDifficulty(e.target.value as "easy" | "medium" | "hard")
              }
              aria-label="Select difficulty"
              className="bg-[#252526] text-slate-200 border border-[#454545] rounded-md px-2 py-1 text-[11px] font-medium outline-none focus:border-[#007acc]"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>

            <button
              type="button"
              disabled={generating}
              onClick={() => generateQuestion({ lang: language, diff: difficulty })}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0e639c] hover:bg-[#1177bb] disabled:opacity-60 text-white text-[11px] font-semibold transition"
            >
              {generating ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              <span>AI New Question</span>
            </button>
          </div>
        </div>

        {/* VS Code Main Split Area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[440px]">
          {/* Left: Problem Statement Sidebar (always visible on desktop, tab on mobile) */}
          <aside
            className={`lg:col-span-4 bg-[#252526] border-b lg:border-b-0 lg:border-r border-[#3c3c3c] p-4 space-y-4 overflow-y-auto max-h-[480px] ${
              activeTab === "problem" ? "block" : "hidden lg:block"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {questionSource === "ai"
                    ? "AI Generated Problem"
                    : "Coding Problem"}
                </span>
              </span>
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                  difficulty === "easy"
                    ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                    : difficulty === "hard"
                      ? "bg-rose-500/15 border-rose-400/35 text-rose-300"
                      : "bg-amber-500/15 border-amber-400/35 text-amber-300"
                }`}
              >
                {difficulty}
              </span>
            </div>

            {generating ? (
              <div className="py-12 flex flex-col items-center gap-2.5 text-slate-300">
                <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
                <p className="text-xs font-medium">
                  AI is generating a {category} coding task...
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <h3 className="text-base font-bold text-white leading-snug">
                    {questionTitle || "Ready to generate problem"}
                  </h3>
                  <p className="text-xs text-slate-300 whitespace-pre-line leading-relaxed">
                    {questionPrompt}
                  </p>
                </div>

                {expectedPoints.length > 0 && (
                  <div className="rounded-xl bg-[#1e1e1e] border border-[#3c3c3c] p-3 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Evaluation Focus
                    </div>
                    <ul className="space-y-1 text-[11px] text-slate-300 list-disc list-inside">
                      {expectedPoints.map((pt, idx) => (
                        <li key={idx}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="rounded-xl bg-sky-500/10 border border-sky-400/25 p-3 text-[11px] text-sky-200 leading-relaxed">
                  <strong>Note:</strong> This practical coding mark is stored{" "}
                  <span className="underline">separately</span> from the theory
                  interview score and is completely optional.
                </div>
              </>
            )}
          </aside>

          {/* Right: Editor Tabs + Code Editor */}
          <div className="lg:col-span-8 flex flex-col bg-[#1e1e1e]">
            {/* VS Code Tab Bar */}
            <div className="flex items-center bg-[#252526] border-b border-[#3c3c3c] overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab("code")}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border-r border-[#3c3c3c] transition ${
                  activeTab === "code"
                    ? "bg-[#1e1e1e] text-white border-t-2 border-t-[#007acc]"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <FileCode2 className="h-3.5 w-3.5 text-cyan-400" />
                <span className="font-mono">{fileName}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("problem")}
                className={`lg:hidden inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border-r border-[#3c3c3c] transition ${
                  activeTab === "problem"
                    ? "bg-[#1e1e1e] text-white border-t-2 border-t-[#007acc]"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <FileText className="h-3.5 w-3.5 text-amber-300" />
                <span>PROBLEM.md</span>
              </button>

              <div className="ml-auto px-3 py-1.5 hidden sm:flex items-center gap-2 text-[10px] text-slate-400">
                <span>Press Tab for 2-space indent</span>
              </div>
            </div>

            {/* Code Editor Body */}
            <div
              className={`flex-1 flex min-h-[340px] max-h-[420px] overflow-hidden ${
                activeTab === "code" ? "flex" : "hidden lg:flex"
              }`}
            >
              {/* Line Numbers Gutter */}
              <div
                ref={lineNumbersRef}
                aria-hidden="true"
                className="w-12 shrink-0 select-none overflow-hidden bg-[#1e1e1e] border-r border-[#2d2d2d] py-3 pr-2.5 text-right font-mono text-xs leading-6 text-[#858585]"
              >
                {lines.map((n) => (
                  <div key={n}>{n}</div>
                ))}
              </div>

              {/* Editable Code Textarea */}
              <textarea
                ref={textareaRef}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={handleCodeKeyDown}
                onScroll={handleSyncScroll}
                spellCheck={false}
                placeholder={`// Write your ${language} solution here...`}
                className="flex-1 w-full bg-[#1e1e1e] text-[#d4d4d4] font-mono text-xs sm:text-[13px] leading-6 p-3 outline-none resize-none overflow-auto caret-cyan-300 selection:bg-[#264f78]"
              />
            </div>

            {/* VS Code Bottom Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1 bg-[#007acc] text-white text-[11px] font-medium">
              <div className="flex items-center gap-3">
                <span>{fileName}</span>
                <span className="uppercase">{language}</span>
              </div>
              <div className="flex items-center gap-3">
                <span>Lines: {code.split("\n").length}</span>
                <span>Chars: {code.length}</span>
                <span>UTF-8</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Action Footer: Finish & Verify with AI */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#18181b]/95 p-4">
        <div className="text-xs text-slate-300">
          When the candidate finishes coding, click{" "}
          <span className="font-semibold text-white">
            Finish &amp; AI Verify Code
          </span>{" "}
          to automatically grade their coding skill separately from theory.
        </div>

        <button
          type="button"
          disabled={verifying || generating}
          onClick={handleFinishAndVerify}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 disabled:opacity-60 text-slate-950 font-bold text-sm shadow-lg shadow-cyan-500/20 transition shrink-0"
        >
          {verifying ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>AI Verifying Code...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Finish &amp; AI Verify Code</span>
            </>
          )}
        </button>
      </div>

      {/* Verified AI Practical Result Card */}
      {verifiedResult && (
        <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 backdrop-blur-xl p-5 space-y-4 animate-fade-up">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-6 w-6 text-emerald-300" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Practical Coding Verified ({verifiedResult.confidence === "ai" ? "AI Graded" : "Smart Review"})
                </div>
                <h4 className="text-lg font-bold text-white">
                  {verifiedResult.verdict || "Evaluated"}
                </h4>
              </div>
            </div>

            <div className="rounded-2xl bg-black/35 border border-emerald-400/35 px-5 py-2 text-center shrink-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Coding Score
              </div>
              <div className="text-2xl font-extrabold text-white">
                {verifiedResult.score ?? 0}%
              </div>
            </div>
          </div>

          {verifiedResult.summary && (
            <p className="text-xs text-slate-200 leading-relaxed">
              {verifiedResult.summary}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {verifiedResult.strengths && verifiedResult.strengths.length > 0 && (
              <div className="rounded-xl bg-black/25 border border-emerald-400/20 p-3 space-y-1">
                <div className="font-bold text-emerald-300">Strengths</div>
                <ul className="list-disc list-inside text-slate-200 space-y-0.5">
                  {verifiedResult.strengths.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            )}

            {verifiedResult.improvements &&
              verifiedResult.improvements.length > 0 && (
                <div className="rounded-xl bg-black/25 border border-amber-400/20 p-3 space-y-1">
                  <div className="font-bold text-amber-300">
                    Areas to Improve
                  </div>
                  <ul className="list-disc list-inside text-slate-200 space-y-0.5">
                    {verifiedResult.improvements.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Done — Return to Final Evaluation</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
