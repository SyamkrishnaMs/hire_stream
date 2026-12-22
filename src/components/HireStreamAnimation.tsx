"use client";

import React from "react";
import {
  Award,
  CheckCircle2,
  FileText,
  Globe,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Video,
  Zap,
} from "lucide-react";
import type { UserRole } from "@/lib/roles";

interface HireStreamAnimationProps {
  role: UserRole;
}

const STREAM_STREAKS = [
  { top: "12%", delay: "0s", duration: "5.5s", width: "w-32" },
  { top: "29%", delay: "1.6s", duration: "6.8s", width: "w-44" },
  { top: "52%", delay: "0.8s", duration: "6.1s", width: "w-36" },
  { top: "74%", delay: "2.4s", duration: "7.2s", width: "w-48" },
  { top: "90%", delay: "1.1s", duration: "5.9s", width: "w-28" },
];

const WAVE_BARS = [
  { delay: "0s", height: "h-3.5" },
  { delay: "0.15s", height: "h-6" },
  { delay: "0.3s", height: "h-4" },
  { delay: "0.45s", height: "h-7" },
  { delay: "0.6s", height: "h-3.5" },
  { delay: "0.25s", height: "h-5" },
];

/**
 * Animated HireStream website hero panel featuring branding, headline,
 * interactive-style browser preview of the hiring pipeline, and feature chips.
 */
export function HireStreamAnimation({ role }: HireStreamAnimationProps) {
  const isHr = role === "hr";

  const orbPrimary = isHr ? "bg-blue-500/30" : "bg-emerald-500/30";
  const orbSecondary = isHr ? "bg-indigo-400/25" : "bg-teal-400/25";
  const orbAccent = isHr ? "bg-cyan-400/20" : "bg-cyan-300/20";
  const streakGradient = isHr
    ? "from-transparent via-sky-300/40 to-transparent"
    : "from-transparent via-emerald-300/40 to-transparent";
  const packetGradient = isHr
    ? "from-blue-400/0 via-cyan-300 to-indigo-400/0"
    : "from-emerald-400/0 via-teal-200 to-emerald-400/0";
  const nodeBorder = isHr
    ? "border-blue-300/40 bg-blue-500/20 text-blue-100"
    : "border-emerald-300/40 bg-emerald-500/20 text-emerald-100";
  const nodeBeatClass = isHr ? "animate-node-beat" : "animate-node-beat-emerald";
  const barFill = isHr
    ? "from-blue-400 via-indigo-400 to-cyan-300"
    : "from-emerald-400 via-teal-400 to-cyan-300";
  const headingGradient = isHr
    ? "from-sky-300 via-cyan-200 to-indigo-300"
    : "from-emerald-300 via-teal-200 to-cyan-300";
  const accentText = isHr ? "text-cyan-300" : "text-emerald-300";
  const accentSoftBg = isHr
    ? "bg-cyan-400/15 border-cyan-300/30 text-cyan-200"
    : "bg-emerald-400/15 border-emerald-300/30 text-emerald-200";
  const ringBorder = isHr ? "border-blue-400/20" : "border-emerald-400/20";
  const ringBorderInner = isHr ? "border-cyan-300/20" : "border-teal-300/20";
  const logoBg = isHr
    ? "from-blue-500 via-indigo-500 to-cyan-400 shadow-blue-500/40"
    : "from-emerald-500 via-teal-500 to-cyan-400 shadow-emerald-500/40";
  const frameGlow = isHr
    ? "animate-border-glow"
    : "animate-border-glow-emerald";
  const dotColor = isHr ? "bg-cyan-300" : "bg-emerald-300";

  const stages = [
    { icon: FileText, label: "Resume", delay: "0s" },
    { icon: Video, label: "Interview", delay: "0.95s" },
    { icon: Award, label: "Evaluate", delay: "1.9s" },
    { icon: Send, label: "Offer", delay: "2.85s" },
  ];

  const features = isHr
    ? [
        { icon: Zap, label: "Automated Pipelines" },
        { icon: ShieldCheck, label: "Verified Interviews" },
        { icon: Sparkles, label: "Instant Offer Letters" },
      ]
    : [
        { icon: ShieldCheck, label: "Live Photo Verified" },
        { icon: Award, label: "Structured Scoring" },
        { icon: CheckCircle2, label: "Real-Time Sync" },
      ];

  const stats = isHr
    ? [
        { value: "4-Stage", label: "Hiring Flow" },
        { value: "Real-Time", label: "Live Scoring" },
        { value: "100%", label: "Role Secured" },
      ]
    : [
        { value: "Verified", label: "Company Portal" },
        { value: "Instant", label: "Feedback Sync" },
        { value: "Encrypted", label: "Session Data" },
      ];

  return (
    <div className="relative flex-1 w-full min-h-[380px] lg:min-h-full flex flex-col justify-between p-6 sm:p-7 lg:py-6 lg:px-7 xl:p-10 gap-4 xl:gap-5">
      {/* Decorative Background Layers */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* Ambient Animated Gradient Mesh Orbs */}
        <div
          className={`absolute -top-24 -left-16 h-72 w-72 rounded-full blur-3xl animate-orb-a ${orbPrimary}`}
        />
        <div
          className={`absolute top-1/3 -right-24 h-80 w-80 rounded-full blur-3xl animate-orb-b ${orbSecondary}`}
        />
        <div
          className={`absolute -bottom-24 left-1/4 h-64 w-64 rounded-full blur-3xl animate-float-slow ${orbAccent}`}
        />

        {/* Subtle Dotted Grid Backdrop */}
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)",
            backgroundSize: "26px 26px",
          }}
        />

        {/* Rotating Concentric Orbit Halo */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className={`absolute h-[420px] w-[420px] rounded-full border border-dashed ${ringBorder} animate-ring-spin`}
          >
            <span
              className={`absolute -top-1.5 left-1/2 -translate-x-1/2 h-2.5 w-2.5 rounded-full ${dotColor} shadow-[0_0_14px_rgba(255,255,255,0.8)]`}
            />
          </div>
          <div
            className={`absolute h-[300px] w-[300px] rounded-full border ${ringBorderInner} animate-ring-spin-reverse`}
          />
        </div>

        {/* Horizontal Flowing Stream Streaks */}
        {STREAM_STREAKS.map((streak, idx) => (
          <div
            key={idx}
            className={`absolute -left-24 h-px bg-gradient-to-r ${streak.width} ${streakGradient} animate-stream-streak-x`}
            style={{
              top: streak.top,
              animationDelay: streak.delay,
              animationDuration: streak.duration,
            }}
          />
        ))}
      </div>

      {/* Top HireStream Brand Header */}
      <div className="relative z-10 flex items-center justify-between gap-3 animate-fade-up">
        <div className="flex items-center gap-3">
          <div
            className={`relative h-10 w-10 rounded-xl bg-gradient-to-br ${logoBg} shadow-lg flex items-center justify-center overflow-hidden shrink-0`}
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-shimmer-sweep"
            />
            <Sparkles className="relative h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 leading-none">
              <span className="text-lg font-bold tracking-tight text-white">
                Hire
                <span
                  className={`bg-gradient-to-r ${headingGradient} bg-clip-text text-transparent animate-text-gradient`}
                >
                  Stream
                </span>
              </span>
            </div>
            <p className="text-[11px] font-medium text-white/60 tracking-wide mt-0.5">
              Smart Hiring &amp; Interview Platform
            </p>
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md shrink-0 animate-badge-float ${accentSoftBg}`}
        >
          <span className="relative flex h-2 w-2">
            <span
              className={`absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping ${dotColor}`}
            />
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${dotColor}`}
            />
          </span>
          <span>{isHr ? "Live Website" : "Verified Portal"}</span>
        </div>
      </div>

      {/* Hero Headline & Animated Website Preview */}
      <div className="relative z-10 flex flex-col gap-4 xl:gap-5 my-auto">
        {/* Hero Text */}
        <div
          className="space-y-2 animate-fade-up"
          style={{ animationDelay: "0.08s" }}
        >
          <h1 className="text-2xl sm:text-[1.75rem] xl:text-[2.1rem] font-bold tracking-tight leading-[1.15] text-white">
            {isHr ? (
              <>
                Streamline every hire{" "}
                <span
                  className={`bg-gradient-to-r ${headingGradient} bg-clip-text text-transparent animate-text-gradient`}
                >
                  from resume to offer.
                </span>
              </>
            ) : (
              <>
                Evaluate top talent{" "}
                <span
                  className={`bg-gradient-to-r ${headingGradient} bg-clip-text text-transparent animate-text-gradient`}
                >
                  with clarity &amp; speed.
                </span>
              </>
            )}
          </h1>
          <p className="text-sm text-slate-300/90 leading-relaxed max-w-md">
            {isHr
              ? "Run structured mock interviews, coordinate expert interviewers, and send verified offer letters from one connected HireStream workspace."
              : "Access your company’s HireStream portal to conduct live interviews, score candidates accurately, and sync evaluations in real time."}
          </p>
        </div>

        {/* Animated HireStream Website Preview Browser Frame */}
        <div
          className={`relative rounded-2xl bg-slate-950/55 backdrop-blur-xl border border-white/15 overflow-hidden animate-fade-up ${frameGlow}`}
          style={{ animationDelay: "0.18s" }}
        >
          {/* Browser Chrome Header */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10 bg-white/[0.04]">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
            </div>

            <div className="flex-1 max-w-[220px] flex items-center justify-center gap-1.5 rounded-full bg-white/[0.07] border border-white/10 px-2.5 py-1 text-[10px] font-medium text-white/75 overflow-hidden">
              <Lock className={`h-2.5 w-2.5 shrink-0 ${accentText}`} />
              <span className="truncate">
                {isHr ? "hirestream.app/workspace" : "hirestream.app/portal"}
              </span>
            </div>

            <div className="flex items-center gap-1 text-[10px] font-semibold text-white/60 shrink-0">
              <Globe className={`h-3 w-3 ${accentText}`} />
              <span className="hidden sm:inline">Live</span>
            </div>
          </div>

          {/* Inside Website Preview Content */}
          <div className="p-3.5 xl:p-4 space-y-3">
            {/* Pipeline Flow Bar */}
            <div className="relative pt-1">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
                  HireStream Pipeline
                </span>
                <span className={`text-[10px] font-semibold ${accentText}`}>
                  Active Flow
                </span>
              </div>

              <div className="relative grid grid-cols-4 gap-2">
                {/* Connecting Track Behind Icons */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-5 left-[12.5%] right-[12.5%] h-[2px] rounded-full bg-white/15 overflow-hidden"
                >
                  <div
                    className={`h-full w-1/3 bg-gradient-to-r ${packetGradient} animate-pipeline-packet-x`}
                  />
                </div>

                {stages.map((stage, idx) => {
                  const Icon = stage.icon;
                  return (
                    <div
                      key={stage.label}
                      className="relative z-10 flex flex-col items-center gap-1.5"
                    >
                      <div
                        className={`h-10 w-10 rounded-xl border backdrop-blur-md flex items-center justify-center shadow-md ${nodeBorder} ${nodeBeatClass}`}
                        style={{ animationDelay: stage.delay }}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-[10px] font-medium text-white/80">
                        {stage.label}
                      </span>
                      <span
                        className="sr-only"
                      >
                        Stage {idx + 1}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Activity Sub-Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Waveform Card */}
              <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3 flex flex-col gap-2 animate-card-float-a">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-medium text-white/70">
                    Live Round
                  </span>
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                </div>
                <div className="flex items-end justify-between gap-1 h-7">
                  {WAVE_BARS.map((bar, barIdx) => (
                    <span
                      key={barIdx}
                      className={`flex-1 rounded-full bg-gradient-to-t ${barFill} ${bar.height} animate-wave-bar`}
                      style={{ animationDelay: bar.delay }}
                    />
                  ))}
                </div>
              </div>

              {/* Match Score Card */}
              <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3 flex flex-col justify-between gap-2 animate-card-float-b">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-medium text-white/70">
                    Fit Score
                  </span>
                  <ShieldCheck className={`h-3.5 w-3.5 ${accentText}`} />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-amber-300" />
                    <span className="h-2 w-2 rounded-full bg-amber-300/85" />
                    <span className="h-2 w-2 rounded-full bg-amber-300/70" />
                    <span className="h-2 w-2 rounded-full bg-amber-300/55" />
                    <span className="ml-auto text-[10px] font-bold text-white/90">
                      92%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div
                      className={`h-full w-full rounded-full bg-gradient-to-r ${barFill} animate-progress-fill`}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Candidate Status Strip */}
            <div className="relative rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2.5 flex items-center gap-2.5 overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.07] to-transparent animate-shimmer-sweep"
              />
              <div className="relative h-7 w-7 rounded-lg bg-emerald-400/20 border border-emerald-300/35 flex items-center justify-center shrink-0">
                <UserCheck className="h-3.5 w-3.5 text-emerald-300" />
              </div>
              <div className="relative min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-white truncate">
                  {isHr ? "Offer Letter Ready" : "Evaluation Synced"}
                </div>
                <div className="text-[10px] text-white/55 truncate">
                  {isHr
                    ? "Verified PDF prepared for dispatch"
                    : "Sent directly to HR dashboard"}
                </div>
              </div>
              <CheckCircle2 className="relative h-4 w-4 text-emerald-300 shrink-0" />
            </div>
          </div>
        </div>

        {/* Animated Feature Pills */}
        <div
          className="flex flex-wrap gap-2 animate-fade-up"
          style={{ animationDelay: "0.28s" }}
        >
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.label}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] border border-white/15 backdrop-blur-md px-3 py-1.5 text-[11px] font-medium text-white/90 transition-transform duration-300 hover:-translate-y-0.5 hover:bg-white/[0.14]"
              >
                <Icon className={`h-3.5 w-3.5 ${accentText}`} />
                <span>{feature.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Stats Strip */}
      <div
        className="relative z-10 grid grid-cols-3 gap-3 pt-3 border-t border-white/10 animate-fade-up"
        style={{ animationDelay: "0.36s" }}
      >
        {stats.map((stat) => (
          <div key={stat.label} className="space-y-0.5">
            <div className="text-sm sm:text-base font-bold text-white tracking-tight">
              {stat.value}
            </div>
            <div className="text-[10px] sm:text-[11px] text-white/55">
              {stat.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
