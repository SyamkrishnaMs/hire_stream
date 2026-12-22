"use client";

import React from "react";
import Link from "next/link";
import { Building2, LogOut, ShieldCheck, Sparkles } from "lucide-react";
import {
  getDashboardPathForRole,
  getLoginPathForRole,
  type UserRole,
} from "@/lib/roles";

interface DashboardHeaderProps {
  userName: string;
  userEmail: string;
  role: UserRole;
  companyName?: string;
  companyLogo?: string;
}

export function DashboardHeader({
  userName,
  userEmail,
  role,
  companyName,
  companyLogo,
}: DashboardHeaderProps) {
  const isHr = role === "hr";
  const displayCompany = companyName?.trim() || "HireStream";
  const dashboardHref = getDashboardPathForRole(role);

  async function handleLogout() {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    window.location.assign(getLoginPathForRole(role));
  }

  return (
    <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-slate-200/80 shadow-[0_6px_28px_-14px_rgba(15,23,42,0.18)] animate-slide-down">
      {/* Animated Top Gradient Accent Bar */}
      <div
        aria-hidden="true"
        className={`relative h-[3px] w-full overflow-hidden bg-gradient-to-r ${
          isHr
            ? "from-slate-900 via-indigo-600 to-cyan-500"
            : "from-slate-900 via-emerald-600 to-teal-400"
        } animate-gradient-shift`}
      >
        <div className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/75 to-transparent animate-nav-beam" />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4">
        {/* Left: Animated Company Identity */}
        <Link
          href={dashboardHref}
          className="group flex items-center gap-3.5 min-w-0"
        >
          <div
            className={`relative h-11 w-11 rounded-2xl p-[2px] bg-gradient-to-br shrink-0 shadow-md transition-transform duration-300 group-hover:scale-105 group-hover:rotate-1 ${
              isHr
                ? "from-indigo-600 via-blue-500 to-cyan-400 shadow-indigo-500/25"
                : "from-emerald-600 via-teal-500 to-cyan-400 shadow-emerald-500/25"
            }`}
          >
            <div className="relative h-full w-full rounded-[14px] overflow-hidden bg-white flex items-center justify-center">
              {companyLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={companyLogo}
                  alt={displayCompany}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  className={`h-full w-full flex items-center justify-center text-white bg-gradient-to-br ${
                    isHr
                      ? "from-indigo-600 to-blue-600"
                      : "from-emerald-600 to-teal-600"
                  }`}
                >
                  {companyName ? (
                    <Building2 className="h-5 w-5" />
                  ) : (
                    <ShieldCheck className="h-5 w-5" />
                  )}
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-shimmer-sweep"
              />
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-lg sm:text-xl font-extrabold tracking-tight leading-none bg-gradient-to-r bg-clip-text text-transparent animate-text-gradient truncate max-w-[200px] sm:max-w-[320px] ${
                  isHr
                    ? "from-slate-900 via-indigo-700 to-blue-600"
                    : "from-slate-900 via-emerald-700 to-teal-600"
                }`}
              >
                {displayCompany}
              </span>

              <span
                className={`hidden sm:inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border shadow-sm ${
                  isHr
                    ? "bg-indigo-50/90 border-indigo-200/80 text-indigo-700"
                    : "bg-emerald-50/90 border-emerald-200/80 text-emerald-700"
                }`}
              >
                <span className="relative flex h-1.5 w-1.5">
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping ${
                      isHr ? "bg-indigo-500" : "bg-emerald-500"
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
                      isHr ? "bg-indigo-600" : "bg-emerald-600"
                    }`}
                  />
                </span>
                <span>{isHr ? "HR Workspace" : "Interviewer Portal"}</span>
              </span>
            </div>

            <p className="text-[11px] font-medium text-slate-500 hidden sm:flex items-center gap-1.5 mt-1">
              <Sparkles
                className={`h-3 w-3 ${
                  isHr ? "text-indigo-500" : "text-emerald-500"
                }`}
              />
              <span>HireStream</span>
              <span className="text-slate-300">•</span>
              <span>Mock Interview &amp; Offer Management</span>
            </p>
          </div>
        </Link>

        {/* Right: User Pill & Sign Out */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-2.5 rounded-2xl bg-slate-50/90 border border-slate-200/80 px-3.5 py-1.5 transition hover:bg-slate-100/80">
            <div
              className={`h-8 w-8 rounded-xl flex items-center justify-center text-xs font-extrabold text-white shadow-sm ${
                isHr
                  ? "bg-gradient-to-br from-slate-800 to-indigo-700"
                  : "bg-gradient-to-br from-slate-800 to-emerald-700"
              }`}
            >
              {(userName || "U").trim().slice(0, 1).toUpperCase()}
            </div>
            <div className="text-left leading-tight">
              <div className="text-xs font-bold text-slate-900">{userName}</div>
              <div className="text-[11px] text-slate-500 max-w-[160px] truncate">
                {userEmail}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-900 hover:border-slate-900 text-xs sm:text-sm font-semibold text-slate-700 hover:text-white shadow-sm transition-all duration-200 active:scale-95"
          >
            <LogOut className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
