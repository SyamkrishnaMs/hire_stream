"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  Code2,
  GraduationCap,
  Loader2,
  Mail,
  Mic,
  MicOff,
  Minus,
  Phone,
  Plus,
  RotateCcw,
  Search,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react";
import type { EvaluationMode } from "@/models/Candidate";
import type { CandidateDTO, PracticalTestDTO } from "@/types/candidate";
import { PracticalCodingSection } from "@/components/PracticalCodingSection";
import {
  getLocalCategorizedStack,
  type InterviewQuestionItem,
} from "@/lib/tech-stacks";

type QuizPhase = "setup" | "active" | "completed";
type AnswerChoice = "yes" | "no" | "skipped";

interface SpeechRecognitionResultAlternative {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: SpeechRecognitionResultAlternative;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface GsapInstance {
  to: (target: unknown, vars: Record<string, unknown>) => unknown;
  fromTo: (
    target: unknown,
    fromVars: Record<string, unknown>,
    toVars: Record<string, unknown>
  ) => unknown;
}

interface LoggedAnswer {
  number: number;
  category: string;
  question: string;
  answer: AnswerChoice;
}

interface EvaluationWorkspaceClientProps {
  initialCandidate: CandidateDTO;
  companyName: string;
}

const CATEGORIES = [
  "MERN Stack",
  "Python",
  "Java",
  "React",
  "Node.js",
  "MongoDB",
  "SQL",
  "TypeScript",
  "Data Science",
  "AI / ML",
  "DevOps & Cloud",
  "QA & Testing",
  "Cyber Security",
  "UI/UX Design",
  "Digital Marketing",
  "Graphic Design",
  "SEO & SEM",
  "AWS Certification",
  "Google Cloud",
  "Power BI & Excel",
  "Salesforce",
  "PMP / Agile Scrum",
  "Accounting & Tally",
  "HR & Management",
  "SAP",
];

const PRESET_COUNTS = [5, 10, 15, 20];
const RING_RADIUS = 104;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const GSAP_CDN_URL =
  "https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js";

function getWindowGsap(): GsapInstance | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { gsap?: GsapInstance };
  return w.gsap || null;
}

function splitQuestionCounts(
  categories: string[],
  total: number
): Array<{ category: string; count: number }> {
  const safeCats = categories.length > 0 ? categories : ["MERN Stack"];
  const safeTotal = Math.max(1, Math.round(total));
  const base = Math.floor(safeTotal / safeCats.length);
  const remainder = safeTotal % safeCats.length;
  return safeCats
    .map((category, idx) => ({
      category,
      count: base + (idx < remainder ? 1 : 0),
    }))
    .filter((item) => item.count > 0);
}

/**
 * Ensures AI Mode always has at least `targetCount` topic-focused questions
 * without falling short when using the local catalog.
 */
function buildAiQuestionPool(
  category: string,
  baseQuestions: InterviewQuestionItem[],
  targetCount: number
): InterviewQuestionItem[] {
  const pool: InterviewQuestionItem[] = [...baseQuestions];
  const seen = new Set(pool.map((q) => q.question.toLowerCase()));

  if (pool.length < targetCount) {
    const supplementTemplates = [
      `Walk through a real project where you used ${category} and explain the architecture you chose.`,
      `How do you handle debugging, logging, and error recovery in production ${category} applications?`,
      `What are the most important performance optimizations you apply when working with ${category}?`,
      `How do you test and validate reliability for features built using ${category}?`,
      `Explain a difficult technical bug you solved in ${category} and what you learned from it.`,
      `What security best practices should every developer follow when building with ${category}?`,
      `How do you structure code and manage dependencies cleanly in a growing ${category} codebase?`,
      `Compare two common tools or approaches in ${category} and explain when you choose each one.`,
      `How would you design a scalable API or workflow powered by ${category} for thousands of users?`,
      `What new features or recent best practices in ${category} do you recommend adopting?`,
    ];

    let idx = 0;
    while (pool.length < targetCount && idx < supplementTemplates.length) {
      const qText = supplementTemplates[idx];
      if (!seen.has(qText.toLowerCase())) {
        seen.add(qText.toLowerCase());
        pool.push({
          id: `ai-extra-${idx + 1}-${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          subTech: category,
          question: qText,
          difficulty: idx % 3 === 0 ? "easy" : idx % 3 === 1 ? "medium" : "hard",
        });
      }
      idx += 1;
    }
  }

  return pool.slice(0, Math.max(targetCount, pool.length));
}

export function EvaluationWorkspaceClient({
  initialCandidate,
  companyName,
}: EvaluationWorkspaceClientProps) {
  const router = useRouter();
  const resolvedCompanyName =
    companyName || initialCandidate.companyName || "TalentBridge";

  // Interactive cursor spotlight
  const bgRef = useRef<HTMLDivElement | null>(null);
  const [spotPos, setSpotPos] = useState({ x: 50, y: 35 });

  // Dual mode + multi-category selection (splits total questions evenly across selected categories)
  const [mode, setMode] = useState<EvaluationMode>(
    initialCandidate.evaluationMode === "voice" ? "voice" : "ai"
  );
  const [selectedCategories, setSelectedCategories] = useState<string[]>(() => {
    const existingSubs = (initialCandidate.subTechnologies || []).filter((s) =>
      CATEGORIES.some((cat) => cat.toLowerCase() === s.toLowerCase())
    );
    const initial = initialCandidate.techStack || initialCandidate.course || "";
    const parts = initial
      .split(/\s*[&,+]\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
    const matchedParts = parts
      .map((part) => {
        const exact = CATEGORIES.find(
          (cat) => cat.toLowerCase() === part.toLowerCase()
        );
        return exact || part;
      })
      .filter(Boolean);
    if (matchedParts.length > 0) return Array.from(new Set(matchedParts));
    if (existingSubs.length > 0) return Array.from(new Set(existingSubs));
    return ["MERN Stack"];
  });
  const selectedCategory = selectedCategories.join(" & ");
  const [categorySearch, setCategorySearch] = useState("");
  const [showAllCategories, setShowAllCategories] = useState(false);

  const trimmedCategorySearch = categorySearch.trim();
  const filteredCategories = trimmedCategorySearch
    ? CATEGORIES.filter((cat) =>
        cat.toLowerCase().includes(trimmedCategorySearch.toLowerCase())
      )
    : CATEGORIES;
  const hasExactCategoryMatch =
    trimmedCategorySearch.length > 0 &&
    CATEGORIES.some(
      (cat) => cat.toLowerCase() === trimmedCategorySearch.toLowerCase()
    );

  // Pre-set scoring & quiz state
  const [phase, setPhase] = useState<QuizPhase>("setup");
  const [totalQuestions, setTotalQuestions] = useState<number>(10);
  const [answers, setAnswers] = useState<LoggedAnswer[]>([]);
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  // AI Mode question pool state
  const [aiQuestions, setAiQuestions] = useState<InterviewQuestionItem[]>([]);
  const [loadingAiQuestions, setLoadingAiQuestions] = useState(false);

  // Voice Mode strictly spoken-audio state (NO auto-generated questions)
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [finalTranscript, setFinalTranscript] = useState<string>("");
  const [interimTranscript, setInterimTranscript] = useState<string>("");
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const shouldListenRef = useRef<boolean>(false);

  // Feedback
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [showPractical, setShowPractical] = useState(false);
  const [practicalResult, setPracticalResult] = useState<
    PracticalTestDTO | undefined
  >(initialCandidate.practicalTest);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  // GSAP refs
  const progressCircleRef = useRef<SVGCircleElement | null>(null);
  const counterRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [gsapReady, setGsapReady] = useState(false);

  // Scoring: points awarded ONLY for Correct ("yes").
  // Incorrect and Skipped both award 0 points and advance.
  const answeredCount = answers.length;
  const correctCount = answers.filter((a) => a.answer === "yes").length;
  const noPointCount = answers.filter((a) => a.answer !== "yes").length;
  const correctPercent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  const questionSplit = splitQuestionCounts(selectedCategories, totalQuestions);
  const activeQuestionNumber = Math.min(answeredCount + 1, totalQuestions);
  const currentAiQuestion =
    mode === "ai" ? aiQuestions[activeQuestionNumber - 1] || null : null;
  const activeVoiceCategory = (() => {
    let cursor = 0;
    for (const part of questionSplit) {
      cursor += part.count;
      if (activeQuestionNumber <= cursor) return part.category;
    }
    return selectedCategories[0] || "General";
  })();
  const spokenQuestionText = `${finalTranscript} ${interimTranscript}`.trim();

  // Load GSAP dynamically (graceful CSS transition fallback if offline)
  useEffect(() => {
    if (getWindowGsap()) {
      setGsapReady(true);
      return;
    }

    const existing = document.getElementById(
      "gsap-cdn-script"
    ) as HTMLScriptElement | null;
    if (existing) {
      const handleLoad = () => setGsapReady(true);
      existing.addEventListener("load", handleLoad);
      return () => existing.removeEventListener("load", handleLoad);
    }

    const script = document.createElement("script");
    script.id = "gsap-cdn-script";
    script.src = GSAP_CDN_URL;
    script.async = true;
    script.onload = () => setGsapReady(true);
    document.head.appendChild(script);
  }, []);

  // Check Web Speech API support
  useEffect(() => {
    if (typeof window === "undefined") return;
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    setSpeechSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));

    return () => {
      shouldListenRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore unmount errors
        }
      }
    };
  }, []);

  // GSAP-driven circular progress animation — fills strictly by % of CORRECT answers
  useEffect(() => {
    const circleEl = progressCircleRef.current;
    if (!circleEl) return;

    const targetOffset = RING_CIRCUMFERENCE * (1 - correctPercent / 100);
    const gsap = getWindowGsap();

    if (gsap) {
      gsap.to(circleEl, {
        strokeDashoffset: targetOffset,
        duration: 0.9,
        ease: "power3.out",
      });
      if (counterRef.current && (answeredCount > 0 || phase === "completed")) {
        gsap.fromTo(
          counterRef.current,
          { scale: 0.88, opacity: 0.72 },
          { scale: 1, opacity: 1, duration: 0.45, ease: "back.out(1.7)" }
        );
      }
    } else {
      circleEl.style.transition =
        "stroke-dashoffset 0.75s cubic-bezier(0.22, 1, 0.36, 1)";
      circleEl.style.strokeDashoffset = String(targetOffset);
    }
  }, [correctPercent, answeredCount, phase, gsapReady]);

  // Smooth card transition per question
  useEffect(() => {
    if (phase === "setup" || !cardRef.current) return;
    const gsap = getWindowGsap();
    if (!gsap) return;
    gsap.fromTo(
      cardRef.current,
      { y: 14, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.4, ease: "power2.out" }
    );
  }, [phase, activeQuestionNumber, mode, gsapReady]);

  const stopListening = useCallback(() => {
    shouldListenRef.current = false;
    setIsListening(false);
    setInterimTranscript("");
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
    }
  }, []);

  const startListening = useCallback(() => {
    if (typeof window === "undefined") return;
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechSupported(false);
      setError(
        "Voice recognition is not supported in this browser. Please open in Chrome or Edge."
      );
      return;
    }

    setError(null);
    shouldListenRef.current = true;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
    }

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onresult = (event) => {
      let finalized = "";
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const piece = result[0]?.transcript || "";
        if (result.isFinal) {
          finalized += `${piece} `;
        } else {
          interim += piece;
        }
      }
      if (finalized.trim()) {
        setFinalTranscript((prev) => `${prev} ${finalized.trim()}`.trim());
      }
      setInterimTranscript(interim.trim());
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        shouldListenRef.current = false;
        setIsListening(false);
        setError(
          "Microphone access was blocked. Allow microphone permissions and try again."
        );
      }
    };

    recognition.onend = () => {
      if (shouldListenRef.current) {
        try {
          recognition.start();
        } catch {
          setIsListening(false);
        }
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setError("Could not start the microphone. Please check permissions.");
    }
  }, []);

  const fetchAiQuestionsForCategories = useCallback(
    async (categories: string[], totalCount: number) => {
      const splits = splitQuestionCounts(categories, totalCount);
      setLoadingAiQuestions(true);
      setError(null);
      try {
        const pools = await Promise.all(
          splits.map(async ({ category, count }) => {
            try {
              const res = await fetch("/api/interviews/questions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  techStack: category,
                  course: initialCandidate.course,
                  position: initialCandidate.position,
                  useAI: true,
                }),
              });
              const data = await res.json();
              const rawList: InterviewQuestionItem[] =
                res.ok && Array.isArray(data.questions)
                  ? data.questions
                  : getLocalCategorizedStack(category).questions;
              return buildAiQuestionPool(category, rawList, count)
                .slice(0, count)
                .map((item, idx) => ({
                  ...item,
                  id: `${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx + 1}-${item.id}`,
                  subTech: item.subTech ? `${category} • ${item.subTech}` : category,
                }));
            } catch {
              const fallback = getLocalCategorizedStack(category).questions;
              return buildAiQuestionPool(category, fallback, count)
                .slice(0, count)
                .map((item, idx) => ({
                  ...item,
                  id: `${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx + 1}-${item.id}`,
                  subTech: item.subTech ? `${category} • ${item.subTech}` : category,
                }));
            }
          })
        );
        setAiQuestions(pools.flat().slice(0, totalCount));
      } finally {
        setLoadingAiQuestions(false);
      }
    },
    [initialCandidate.course, initialCandidate.position]
  );

  async function handleModeSwitch(nextMode: EvaluationMode) {
    if (nextMode === mode) return;
    setMode(nextMode);
    setError(null);

    if (nextMode === "ai") {
      stopListening();
      if (phase === "active" && aiQuestions.length === 0) {
        await fetchAiQuestionsForCategories(selectedCategories, totalQuestions);
      }
    } else if (nextMode === "voice") {
      // Strictly clear any AI/foreign prompts from voice view
      setFinalTranscript("");
      setInterimTranscript("");
      if (phase === "active") {
        setTimeout(() => startListening(), 150);
      }
    }
  }

  async function handleCategoryToggle(category: string) {
    const trimmed = category.trim();
    if (!trimmed) return;
    setError(null);

    const exists = selectedCategories.some(
      (c) => c.toLowerCase() === trimmed.toLowerCase()
    );
    let nextCategories: string[];
    if (exists) {
      if (selectedCategories.length === 1) {
        // Always keep at least 1 category selected
        return;
      }
      nextCategories = selectedCategories.filter(
        (c) => c.toLowerCase() !== trimmed.toLowerCase()
      );
    } else {
      nextCategories = [...selectedCategories, trimmed];
    }

    setSelectedCategories(nextCategories);

    if (mode === "ai" && phase === "active") {
      await fetchAiQuestionsForCategories(nextCategories, totalQuestions);
    }
  }

  async function handleRemoveCategory(category: string) {
    if (selectedCategories.length <= 1) return;
    const nextCategories = selectedCategories.filter(
      (c) => c.toLowerCase() !== category.toLowerCase()
    );
    setSelectedCategories(nextCategories);
    if (mode === "ai" && phase === "active") {
      await fetchAiQuestionsForCategories(nextCategories, totalQuestions);
    }
  }

  async function handleStartQuiz() {
    if (totalQuestions < 1 || totalQuestions > 50) {
      setError("Please select between 1 and 50 questions.");
      return;
    }
    if (selectedCategories.length === 0) {
      setError("Please select at least one course category.");
      return;
    }
    setError(null);
    setAnswers([]);
    setFinalTranscript("");
    setInterimTranscript("");
    setPhase("active");

    if (mode === "ai") {
      await fetchAiQuestionsForCategories(selectedCategories, totalQuestions);
    } else {
      setTimeout(() => startListening(), 150);
    }
  }

  function handleClearVoiceQuestion() {
    setFinalTranscript("");
    setInterimTranscript("");
    setError(null);
  }

  async function handleRecordAnswer(answer: AnswerChoice) {
    if (savingAnswer) return;

    const qNumber = activeQuestionNumber;
    const isVoice = mode === "voice";
    const questionText = isVoice
      ? spokenQuestionText
      : currentAiQuestion?.question || "";
    const questionCategory = isVoice
      ? activeVoiceCategory
      : currentAiQuestion?.subTech || selectedCategory;

    if (isVoice && answer !== "skipped" && !questionText) {
      setError(
        "Speak your question into the microphone first, or click Skip to move on."
      );
      return;
    }

    if (!isVoice && !questionText) {
      setError("Question is still loading. Please wait a moment.");
      return;
    }

    const savedText =
      questionText ||
      `Question ${qNumber} (${selectedCategory} — Skipped)`;

    setError(null);
    setSavingAnswer(true);
    if (isVoice) {
      stopListening();
    }

    try {
      const res = await fetch(`/api/candidates/${initialCandidate._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: resolvedCompanyName,
          evaluationMode: mode,
          techStack: selectedCategory,
          subTechnologies: selectedCategories,
          questionResponse: {
            questionId: `${mode}-q-${qNumber}-${Date.now()}`,
            subTech: questionCategory,
            question: savedText,
            answer,
            accepted: answer === "yes",
            transcript: isVoice ? spokenQuestionText : "",
          },
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Failed to log answer. Please try again.");
        setSavingAnswer(false);
        return;
      }

      const nextAnswers: LoggedAnswer[] = [
        ...answers,
        {
          number: qNumber,
          category: questionCategory,
          question: savedText,
          answer,
        },
      ];
      setAnswers(nextAnswers);
      setFinalTranscript("");
      setInterimTranscript("");

      if (nextAnswers.length >= totalQuestions) {
        setPhase("completed");
      } else if (isVoice) {
        setTimeout(() => startListening(), 220);
      }
    } catch {
      setError("Network error while saving answer.");
    } finally {
      setSavingAnswer(false);
    }
  }

  async function handleSaveFinalEvaluation() {
    if (finalizing || finished) return;
    setError(null);
    setFinalizing(true);
    stopListening();

    const summaryFeedback = `${
      mode === "ai" ? "AI" : "Voice"
    }-mode interview (${selectedCategory}) completed for ${resolvedCompanyName}. Total Questions: ${totalQuestions} | Answered: ${answeredCount} | Correct: ${correctCount} | Incorrect/Skipped (0 pts): ${noPointCount} | Final Score: ${correctPercent}%.`;

    try {
      const res = await fetch(`/api/candidates/${initialCandidate._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: resolvedCompanyName,
          evaluationMode: mode,
          techStack: selectedCategory,
          subTechnologies: selectedCategories,
          marks: {
            technical: correctPercent,
            communication: correctPercent,
            problemSolving: correctPercent,
            feedback: summaryFeedback,
          },
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Failed to save final evaluation.");
        setFinalizing(false);
        return;
      }

      setFinished(true);
      exitTimerRef.current = setTimeout(() => {
        router.push("/interviewer/dashboard");
        router.refresh();
      }, 1600);
    } catch {
      setError("Network error while saving final evaluation.");
      setFinalizing(false);
    }
  }

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!bgRef.current) return;
    const rect = bgRef.current.getBoundingClientRect();
    setSpotPos({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  }

  const ringGradientId =
    correctPercent >= 70
      ? "url(#ringGradEmerald)"
      : correctPercent >= 40
        ? "url(#ringGradAmber)"
        : "url(#ringGradRose)";

  return (
    <div
      ref={bgRef}
      onMouseMove={handleMouseMove}
      className="relative min-h-screen overflow-hidden bg-[#050814] text-slate-100 flex flex-col"
    >
      {/* Interactive Dark Ambient Background */}
      <div
        className="pointer-events-none fixed inset-0 transition-opacity duration-500"
        style={{
          background: `radial-gradient(640px circle at ${spotPos.x}% ${spotPos.y}%, rgba(16, 185, 129, 0.14), rgba(6, 182, 212, 0.06) 40%, transparent 72%)`,
        }}
      />
      <div className="pointer-events-none fixed -top-32 -left-24 h-96 w-96 rounded-full bg-emerald-500/10 blur-[120px] animate-orb-a" />
      <div className="pointer-events-none fixed -bottom-36 -right-24 h-[28rem] w-[28rem] rounded-full bg-cyan-500/10 blur-[130px] animate-orb-b" />
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.13]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Card-Like Candidate Profile & IT Category Navbar */}
      <div className="relative z-10 px-4 sm:px-6 pt-4">
        <header className="max-w-5xl mx-auto rounded-3xl border border-white/10 bg-white/[0.045] backdrop-blur-xl shadow-2xl shadow-black/40 p-4 sm:p-5 space-y-4">
          {/* Top Row: Back + Candidate Details + Dual-Mode Animated Switch */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              <Link
                href="/interviewer/dashboard"
                onClick={stopListening}
                aria-label="Back to Interviewer Dashboard"
                className="h-10 w-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center text-slate-300 hover:text-emerald-300 transition shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold text-white truncate">
                    {initialCandidate.fullName}
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] border border-white/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                    <Building2 className="h-3 w-3 text-emerald-400" />
                    {resolvedCompanyName}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] sm:text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Mail className="h-3 w-3 text-slate-500" />
                    {initialCandidate.email}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3 w-3 text-slate-500" />
                    {initialCandidate.phone}
                  </span>
                  {initialCandidate.qualification && (
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <GraduationCap className="h-3 w-3 text-emerald-400" />
                      {initialCandidate.qualification}
                    </span>
                  )}
                  {initialCandidate.course && (
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <BookOpen className="h-3 w-3 text-cyan-400" />
                      {initialCandidate.course}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Dual Question Mode Animated Toggle Switch (AI ↔ Voice) */}
            <div className="self-start lg:self-center inline-flex items-center gap-2 rounded-2xl bg-black/40 border border-white/10 p-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleModeSwitch("ai")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                  mode === "ai"
                    ? "bg-white/15 text-cyan-200 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI Mode</span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={mode === "voice"}
                aria-label="Switch between AI Mode and Voice Mode"
                onClick={() => handleModeSwitch(mode === "ai" ? "voice" : "ai")}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-1 transition-all duration-300 ${
                  mode === "voice"
                    ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                    : "bg-gradient-to-r from-cyan-500 to-indigo-500"
                }`}
              >
                <span
                  className={`pointer-events-none flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-md transform transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                    mode === "voice" ? "translate-x-5" : "translate-x-0"
                  }`}
                >
                  {mode === "voice" ? (
                    <Mic className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Sparkles className="h-3 w-3 text-cyan-600" />
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleModeSwitch("voice")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                  mode === "voice"
                    ? "bg-white/15 text-emerald-200 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
                <span>Voice Mode</span>
              </button>
            </div>
          </div>

          {/* Bottom Row: Inline Selected Courses (Multi-Select, no scrollbar) */}
          <div className="pt-3 border-t border-white/[0.07] space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {/* Inline Selected Course Pills with Question Split Count */}
              {questionSplit.map(({ category, count }) => (
                <div
                  key={category}
                  className={`inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-full text-xs font-bold border shadow-sm shrink-0 ${
                    mode === "voice"
                      ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-200 shadow-emerald-500/20"
                      : "bg-cyan-500/20 border-cyan-400/60 text-cyan-200 shadow-cyan-500/20"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      mode === "voice" ? "bg-emerald-400" : "bg-cyan-400"
                    }`}
                  />
                  <span>{category}</span>
                  {selectedCategories.length > 1 && (
                    <span className="ml-0.5 rounded-full bg-black/30 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                      {count}Q
                    </span>
                  )}
                  {selectedCategories.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCategory(category)}
                      aria-label={`Remove ${category}`}
                      className="p-0.5 rounded-full hover:bg-white/15 text-current"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}

              {/* Search input */}
              <div className="relative w-full sm:w-60 shrink-0">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && trimmedCategorySearch) {
                      e.preventDefault();
                      void handleCategoryToggle(trimmedCategorySearch);
                      setCategorySearch("");
                    }
                  }}
                  placeholder="Add more courses (e.g. UI/UX)..."
                  aria-label="Search and add course categories"
                  className="w-full pl-9 pr-8 py-1.5 text-xs rounded-xl border border-white/10 bg-black/35 text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-500/15 outline-none transition"
                />
                {categorySearch && (
                  <button
                    type="button"
                    onClick={() => setCategorySearch("")}
                    aria-label="Clear category search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Toggle to expand all courses without any scrollbar */}
              <button
                type="button"
                onClick={() => setShowAllCategories((prev) => !prev)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold border border-white/10 bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 transition shrink-0"
              >
                {showAllCategories ? "Done" : "+ Add Courses"}
              </button>
            </div>

            {/* Wrapped Multi-Select Course Choices (only when searching or expanded — NO scrollbar) */}
            {(showAllCategories || trimmedCategorySearch.length > 0) && (
              <div className="space-y-2 pt-1">
                <p className="text-[11px] text-slate-400">
                  Select one or more categories — total questions ({totalQuestions}
                  ) split automatically across selected courses.
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {trimmedCategorySearch && !hasExactCategoryMatch && (
                    <button
                      type="button"
                      onClick={() => {
                        void handleCategoryToggle(trimmedCategorySearch);
                        setCategorySearch("");
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap border bg-teal-500/20 border-teal-400/60 text-teal-200 hover:bg-teal-500/30 transition"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add &ldquo;{trimmedCategorySearch}&rdquo;</span>
                    </button>
                  )}

                  {filteredCategories.map((category) => {
                    const active = selectedCategories.some(
                      (c) => c.toLowerCase() === category.toLowerCase()
                    );
                    return (
                      <button
                        key={category}
                        type="button"
                        onClick={() => {
                          void handleCategoryToggle(category);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap border transition-all duration-200 ${
                          active
                            ? mode === "voice"
                              ? "bg-emerald-500/25 border-emerald-400/70 text-emerald-200 shadow-sm shadow-emerald-500/20"
                              : "bg-cyan-500/25 border-cyan-400/70 text-cyan-200 shadow-sm shadow-cyan-500/20"
                            : "bg-white/[0.03] border-white/10 text-slate-400 hover:text-slate-200 hover:bg-white/[0.08]"
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                        <span>{category}</span>
                      </button>
                    );
                  })}

                  {filteredCategories.length === 0 && !trimmedCategorySearch && (
                    <span className="text-xs text-slate-500">
                      No matching categories.
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </header>
      </div>

      {/* Main Centered Quiz Stage */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div
          className={`w-full space-y-6 transition-all duration-300 ${
            showPractical ? "max-w-6xl" : "max-w-2xl"
          }`}
        >
          {error && (
            <div className="rounded-2xl bg-rose-500/10 border border-rose-400/30 px-4 py-3 text-xs sm:text-sm text-rose-200 flex items-center justify-between gap-2 backdrop-blur-md animate-fade-up">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-rose-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* STAGE 1: Pre-Configure Total Questions */}
          {phase === "setup" && (
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur-xl p-8 sm:p-10 shadow-2xl shadow-black/50 text-center space-y-7 animate-fade-up">
              <div className="space-y-2.5">
                <div
                  className={`mx-auto h-14 w-14 rounded-2xl flex items-center justify-center border shadow-lg ${
                    mode === "voice"
                      ? "bg-emerald-500/20 border-emerald-400/30 text-emerald-300 shadow-emerald-500/15"
                      : "bg-cyan-500/20 border-cyan-400/30 text-cyan-300 shadow-cyan-500/15"
                  }`}
                >
                  {mode === "voice" ? (
                    <Mic className="h-6 w-6" />
                  ) : (
                    <Sparkles className="h-6 w-6" />
                  )}
                </div>

                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {mode === "voice" ? "Voice Mode Ready" : "AI Mode Ready"}
                </h2>

                <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
                  {mode === "voice"
                    ? `Only your spoken audio creates questions (tagged under ${selectedCategory}). Zero auto-generated questions.`
                    : `Auto-generates ${selectedCategory} interview questions on screen. Points are awarded only for correct answers.`}
                </p>
              </div>

              {mode === "voice" && !speechSupported && (
                <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 px-4 py-3 text-xs text-amber-200">
                  Web Speech Recognition is not supported in this browser. Use
                  Google Chrome or Microsoft Edge for Voice Mode.
                </div>
              )}

              <div className="space-y-4">
                <div className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                  Total Questions
                </div>

                <div className="flex items-center justify-center gap-2.5 flex-wrap">
                  {PRESET_COUNTS.map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setTotalQuestions(count)}
                      className={`h-11 px-5 rounded-xl text-sm font-semibold border transition-all duration-200 ${
                        totalQuestions === count
                          ? "bg-emerald-500/20 border-emerald-400/70 text-emerald-200 shadow-lg shadow-emerald-500/15 scale-105"
                          : "bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]"
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center gap-3 rounded-2xl bg-black/35 border border-white/10 p-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setTotalQuestions((prev) => Math.max(1, prev - 1))
                    }
                    aria-label="Decrease question count"
                    className="h-9 w-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-slate-200 transition"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={totalQuestions}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        setTotalQuestions(
                          Math.max(1, Math.min(50, Math.round(val)))
                        );
                      }
                    }}
                    className="w-16 bg-transparent text-center text-xl font-bold text-white outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setTotalQuestions((prev) => Math.min(50, prev + 1))
                    }
                    aria-label="Increase question count"
                    className="h-9 w-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-slate-200 transition"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {/* Live Question Split Breakdown when Multiple Categories are Selected */}
                {selectedCategories.length > 1 && (
                  <div className="rounded-2xl bg-cyan-500/10 border border-cyan-400/25 p-3.5 space-y-2 max-w-md mx-auto">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-200">
                      Question Split Across {selectedCategories.length} Categories
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {questionSplit.map(({ category, count }) => (
                        <span
                          key={category}
                          className="inline-flex items-center gap-1.5 rounded-full bg-black/35 border border-cyan-400/35 px-3 py-1 text-xs font-semibold text-white"
                        >
                          <span>{category}:</span>
                          <span className="text-cyan-300 font-extrabold">
                            {count} Q{count === 1 ? "" : "s"}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleStartQuiz}
                className={`w-full sm:w-auto min-w-[240px] py-3.5 px-8 rounded-2xl text-slate-950 text-sm font-bold shadow-lg inline-flex items-center justify-center gap-2 transition-all hover:scale-[1.02] active:scale-[0.99] ${
                  mode === "voice"
                    ? "bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 shadow-emerald-500/25"
                    : "bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 shadow-cyan-500/25"
                }`}
              >
                {mode === "voice" ? (
                  <Mic className="h-4 w-4" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>
                  Start {mode === "voice" ? "Voice" : "AI"} Interview
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPhase("completed");
                  setShowPractical(true);
                }}
                className="w-full py-2.5 px-4 rounded-2xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/30 text-cyan-200 text-xs font-bold inline-flex items-center justify-center gap-2 transition"
              >
                <Code2 className="h-4 w-4" />
                <span>
                  Open Practical Coding Section (Optional)
                  {practicalResult?.completed
                    ? ` · Done (${practicalResult.score ?? 0}%)`
                    : ""}
                </span>
              </button>
            </div>
          )}

          {/* STAGE 2 & 3: GSAP Circular Score Animation + Active Question / Completion */}
          {phase !== "setup" && (
            <div className="space-y-6">
              {/* Centered GSAP-Driven Circular Progress Ring (hidden while coding lab is open) */}
              {!showPractical && (
              <div className="flex flex-col items-center justify-center">
                <div className="relative h-56 w-56 sm:h-60 sm:w-60 flex items-center justify-center">
                  <svg
                    className="h-full w-full -rotate-90 drop-shadow-[0_0_24px_rgba(16,185,129,0.22)]"
                    viewBox="0 0 240 240"
                  >
                    <defs>
                      <linearGradient
                        id="ringGradEmerald"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="100%"
                      >
                        <stop offset="0%" stopColor="#34d399" />
                        <stop offset="100%" stopColor="#22d3ee" />
                      </linearGradient>
                      <linearGradient
                        id="ringGradAmber"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="100%"
                      >
                        <stop offset="0%" stopColor="#fbbf24" />
                        <stop offset="100%" stopColor="#f97316" />
                      </linearGradient>
                      <linearGradient
                        id="ringGradRose"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="100%"
                      >
                        <stop offset="0%" stopColor="#fb7185" />
                        <stop offset="100%" stopColor="#ef4444" />
                      </linearGradient>
                    </defs>

                    <circle
                      cx="120"
                      cy="120"
                      r={RING_RADIUS}
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth="12"
                    />

                    <circle
                      ref={progressCircleRef}
                      cx="120"
                      cy="120"
                      r={RING_RADIUS}
                      fill="none"
                      stroke={ringGradientId}
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={RING_CIRCUMFERENCE}
                    />
                  </svg>

                  <div
                    ref={counterRef}
                    className="absolute inset-0 flex flex-col items-center justify-center text-center"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                      {phase === "completed" ? "Final Score" : "Correct Score"}
                    </span>
                    <span className="text-5xl font-extrabold tracking-tight text-white mt-0.5">
                      {correctPercent}%
                    </span>
                    <span className="text-xs text-emerald-300/90 mt-1 font-medium">
                      {correctCount} / {totalQuestions} Correct
                    </span>
                  </div>
                </div>
              </div>
              )}

              {/* Active Question Stage */}
              {phase === "active" && (
                <div
                  ref={cardRef}
                  className="rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur-xl p-6 sm:p-8 shadow-2xl shadow-black/50 space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] border border-white/10 px-3 py-1 text-xs font-semibold text-slate-200">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            mode === "voice" && isListening
                              ? "bg-emerald-400 animate-pulse"
                              : mode === "ai"
                                ? "bg-cyan-400"
                                : "bg-slate-500"
                          }`}
                        />
                        Question {activeQuestionNumber} of {totalQuestions}
                      </span>
                      <span className="rounded-full bg-white/[0.05] border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200">
                        {mode === "ai" && currentAiQuestion?.subTech
                          ? currentAiQuestion.subTech
                          : activeVoiceCategory}
                      </span>
                    </div>

                    {mode === "voice" && (
                      <div className="flex items-center gap-2">
                        {spokenQuestionText && (
                          <button
                            type="button"
                            onClick={handleClearVoiceQuestion}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] font-medium text-slate-300 transition"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reset</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={isListening ? stopListening : startListening}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                            isListening
                              ? "bg-emerald-500/20 border border-emerald-400/50 text-emerald-200"
                              : "bg-white/[0.08] border border-white/15 text-slate-200 hover:bg-white/[0.14]"
                          }`}
                        >
                          {isListening ? (
                            <>
                              <Mic className="h-3.5 w-3.5 animate-pulse" />
                              <span>Listening...</span>
                            </>
                          ) : (
                            <>
                              <MicOff className="h-3.5 w-3.5" />
                              <span>Start Mic</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Active Question Display */}
                  <div className="min-h-[125px] rounded-2xl bg-black/35 border border-white/[0.08] p-5 flex flex-col items-center justify-center text-center">
                    {mode === "ai" ? (
                      loadingAiQuestions ? (
                        <div className="flex flex-col items-center gap-2.5 text-cyan-200">
                          <Loader2 className="h-6 w-6 animate-spin" />
                          <span className="text-sm font-medium">
                            Generating {selectedCategory} questions...
                          </span>
                        </div>
                      ) : currentAiQuestion ? (
                        <div className="space-y-2.5">
                          <p className="text-lg sm:text-xl font-medium text-white leading-relaxed">
                            {currentAiQuestion.question}
                          </p>
                          {currentAiQuestion.expectedHint && (
                            <p className="text-xs text-slate-400">
                              <span className="font-semibold text-cyan-300/90">
                                Key point:
                              </span>{" "}
                              {currentAiQuestion.expectedHint}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-sm text-slate-400">
                          Select an IT category above to generate questions.
                        </p>
                      )
                    ) : spokenQuestionText ? (
                      <p className="text-lg sm:text-xl font-medium text-white leading-relaxed">
                        <span>{finalTranscript}</span>
                        {interimTranscript && (
                          <span className="text-emerald-300/75">
                            {finalTranscript ? " " : ""}
                            {interimTranscript}
                          </span>
                        )}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-end justify-center gap-1.5 h-7">
                          {[0, 1, 2, 3, 4].map((bar) => (
                            <span
                              key={bar}
                              className={`w-1.5 rounded-full bg-gradient-to-t from-emerald-500 to-cyan-300 transition-all ${
                                isListening
                                  ? "h-full animate-wave-bar"
                                  : "h-2 opacity-30"
                              }`}
                              style={{ animationDelay: `${bar * 140}ms` }}
                            />
                          ))}
                        </div>
                        <p className="text-sm text-slate-400">
                          {isListening
                            ? "Speak your question now..."
                            : "Tap 'Start Mic' and speak your question."}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Answer Buttons: Only Correct awards points; Incorrect & Skip award 0 pts & advance */}
                  <div className="grid grid-cols-3 gap-3">
                    <button
                      type="button"
                      disabled={
                        savingAnswer ||
                        (mode === "voice"
                          ? !spokenQuestionText
                          : loadingAiQuestions || !currentAiQuestion)
                      }
                      onClick={() => handleRecordAnswer("yes")}
                      className="py-3 px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <Check className="h-4 w-4" />
                      <span>Correct</span>
                    </button>

                    <button
                      type="button"
                      disabled={
                        savingAnswer ||
                        (mode === "voice"
                          ? !spokenQuestionText
                          : loadingAiQuestions || !currentAiQuestion)
                      }
                      onClick={() => handleRecordAnswer("no")}
                      className="py-3 px-4 rounded-2xl bg-rose-500/90 hover:bg-rose-400 disabled:opacity-40 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-rose-500/20 transition hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <X className="h-4 w-4" />
                      <span>Incorrect</span>
                    </button>

                    <button
                      type="button"
                      disabled={savingAnswer}
                      onClick={() => handleRecordAnswer("skipped")}
                      className="py-3 px-4 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 disabled:opacity-40 text-slate-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
                    >
                      <SkipForward className="h-4 w-4" />
                      <span>Skip</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Completed Stage */}
              {phase === "completed" && !showPractical && (
                <div
                  ref={cardRef}
                  className="rounded-3xl border border-emerald-400/25 bg-white/[0.04] backdrop-blur-xl p-8 shadow-2xl shadow-black/50 text-center space-y-6"
                >
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-3 py-1 text-xs font-semibold text-emerald-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Theory Interview Complete</span>
                    </div>
                    <h2 className="text-2xl font-bold text-white">
                      {correctCount} of {totalQuestions} Correct ({correctPercent}
                      %)
                    </h2>
                    <p className="text-sm text-slate-400">
                      {noPointCount} Incorrect / Skipped (0 points) · Categories:{" "}
                      {selectedCategory}
                    </p>
                    {selectedCategories.length > 1 && (
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                        {selectedCategories.map((cat) => {
                          const catAnswers = answers.filter(
                            (a) =>
                              a.category.toLowerCase() === cat.toLowerCase() ||
                              a.category
                                .toLowerCase()
                                .startsWith(`${cat.toLowerCase()} •`)
                          );
                          const catCorrect = catAnswers.filter(
                            (a) => a.answer === "yes"
                          ).length;
                          return (
                            <span
                              key={cat}
                              className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/10 px-3 py-1 text-xs font-semibold text-slate-200"
                            >
                              <span>{cat}:</span>
                              <span className="text-emerald-300 font-bold">
                                {catCorrect}/{catAnswers.length}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Optional Practical Coding Section Launch Card */}
                  <div className="rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.07] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white inline-flex items-center gap-1.5">
                          <Code2 className="h-4 w-4 text-cyan-300" />
                          <span>Practical Coding Section</span>
                        </span>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-cyan-200">
                          Optional
                        </span>
                        {practicalResult?.completed ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-300">
                            Done • {practicalResult.score ?? 0}%
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-500/20 border border-white/10 text-slate-300">
                            Not Done
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300">
                        VS Code-style editor with timer, AI coding question &amp;
                        automatic code grading (saved separately from theory
                        marks).
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowPractical(true)}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow-md transition shrink-0"
                    >
                      <Code2 className="h-4 w-4" />
                      <span>
                        {practicalResult?.completed
                          ? "View / Redo Practical"
                          : "Start Practical Test"}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={finalizing}
                    onClick={handleSaveFinalEvaluation}
                    className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 disabled:opacity-60 text-slate-950 text-sm font-bold shadow-lg shadow-emerald-500/25 inline-flex items-center justify-center gap-2 transition hover:scale-[1.01] active:scale-[0.99]"
                  >
                    {finalizing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Saving &amp; Redirecting...</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Save &amp; Final Evaluation</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Full VS Code-style Practical Coding Lab */}
              {phase === "completed" && showPractical && (
                <PracticalCodingSection
                  candidateId={initialCandidate._id}
                  candidateName={initialCandidate.fullName}
                  category={selectedCategory}
                  initialPractical={practicalResult}
                  onClose={() => setShowPractical(false)}
                  onVerified={(result) => setPracticalResult(result)}
                />
              )}
            </div>
          )}
        </div>
      </main>

      {/* Full-Screen Confirmation Overlay on Portal Finish */}
      {finished && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#050814]/90 backdrop-blur-lg p-6 animate-fade-up"
        >
          <div className="max-w-sm w-full rounded-3xl border border-emerald-400/35 bg-white/[0.06] backdrop-blur-xl p-8 text-center shadow-2xl shadow-emerald-950/50 space-y-4">
            <div className="mx-auto h-16 w-16 rounded-full bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center shadow-lg shadow-emerald-500/25">
              <CheckCircle2 className="h-9 w-9 text-emerald-300" />
            </div>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Successfully finished
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              All interview data for{" "}
              <span className="font-semibold text-white">
                {initialCandidate.fullName}
              </span>{" "}
              has been saved to MongoDB. Exiting portal...
            </p>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300 pt-1">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Redirecting to dashboard</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
