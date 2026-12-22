"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Check,
  Copy,
  FileBadge2,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import {
  ActiveInterviewerPortalsCard,
  buildInterviewerWhatsAppUrl,
  CreateInterviewerPortalPanel,
  type CreatedPortalInfo,
  type InterviewerAccountDTO,
} from "@/components/CreateInterviewerPortalPanel";
import { HrInterviewsPanel } from "@/components/HrInterviewsPanel";

interface HrDashboardClientProps {
  hrName: string;
  hrPhone: string;
  companyName: string;
  companyLogo: string;
  registrationNumber: string;
  companyLocationAddress: string;
}

export function HrDashboardClient({
  hrName,
  hrPhone: initialHrPhone,
  companyName,
  companyLogo,
  registrationNumber,
  companyLocationAddress,
}: HrDashboardClientProps) {
  const [showInterviewerPortal, setShowInterviewerPortal] = useState(false);
  const [interviewers, setInterviewers] = useState<InterviewerAccountDTO[]>([]);
  const [loadingPortals, setLoadingPortals] = useState(true);
  const [createdBanner, setCreatedBanner] = useState<CreatedPortalInfo | null>(
    null
  );
  const [copiedLink, setCopiedLink] = useState(false);

  // Linked HR WhatsApp number state
  const [hrPhone, setHrPhone] = useState(initialHrPhone);
  const [editingHrPhone, setEditingHrPhone] = useState(false);
  const [hrPhoneDraft, setHrPhoneDraft] = useState(initialHrPhone);
  const [savingHrPhone, setSavingHrPhone] = useState(false);
  const [hrPhoneError, setHrPhoneError] = useState<string | null>(null);
  const [hrPhoneSaved, setHrPhoneSaved] = useState(false);

  const loadInterviewers = useCallback(async () => {
    setLoadingPortals(true);
    try {
      const res = await fetch("/api/hr/interviewers");
      if (res.ok) {
        const data = await res.json();
        setInterviewers(data.interviewers || []);
        if (typeof data.hrPhone === "string" && data.hrPhone) {
          setHrPhone(data.hrPhone);
        }
      }
    } finally {
      setLoadingPortals(false);
    }
  }, []);

  async function handleSaveHrPhone(e: React.FormEvent) {
    e.preventDefault();
    setHrPhoneError(null);
    setHrPhoneSaved(false);
    const trimmed = hrPhoneDraft.trim();
    if (trimmed.replace(/\D/g, "").length < 8) {
      setHrPhoneError("Enter a valid WhatsApp number (with country code).");
      return;
    }

    setSavingHrPhone(true);
    try {
      const res = await fetch("/api/hr/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setHrPhoneError(data.error || "Could not save WhatsApp number.");
        return;
      }
      setHrPhone(data.phone || trimmed);
      setHrPhoneDraft(data.phone || trimmed);
      setEditingHrPhone(false);
      setHrPhoneSaved(true);
      setTimeout(() => setHrPhoneSaved(false), 2500);
    } catch {
      setHrPhoneError("Network error while saving number.");
    } finally {
      setSavingHrPhone(false);
    }
  }

  useEffect(() => {
    if (!showInterviewerPortal) {
      loadInterviewers();
    }
  }, [showInterviewerPortal, loadInterviewers]);

  function handlePortalCreated(portal: CreatedPortalInfo) {
    setCreatedBanner(portal);
    setCopiedLink(false);
    setShowInterviewerPortal(false);
  }

  async function handleCopyLoginLink(path: string) {
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Animated Company Welcome Banner + Right-Side Interviewer Portal Switch */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 animate-gradient-shift text-white p-6 sm:p-8 shadow-lg animate-fade-up">
        {/* Decorative floating orbs */}
        <div className="pointer-events-none absolute -top-14 -right-14 h-48 w-48 rounded-full bg-blue-500/20 blur-2xl animate-float-slow" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-indigo-400/20 blur-2xl animate-float-slow" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          {/* Left: Company Logo, Welcome Tag & Company Metadata */}
          <div className="flex items-start sm:items-center gap-4 sm:gap-5">
            <div className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-2xl p-[2px] bg-gradient-to-br from-sky-400 via-indigo-400 to-cyan-300 shadow-lg shadow-blue-950/40 shrink-0">
              <div className="relative h-full w-full rounded-[14px] bg-white/10 backdrop-blur-md flex items-center justify-center overflow-hidden">
                {companyLogo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={companyLogo}
                    alt={companyName || "Company logo"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Building2 className="h-9 w-9 text-blue-100" />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-shimmer-sweep"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-semibold text-blue-100 backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>Welcome, {hrName}</span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight">
                <span className="bg-gradient-to-r from-white via-cyan-100 to-indigo-200 bg-clip-text text-transparent animate-text-gradient drop-shadow-sm">
                  {companyName || "HR Manager Dashboard"}
                </span>
              </h1>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-blue-100/85">
                {registrationNumber && (
                  <span className="inline-flex items-center gap-1">
                    <FileBadge2 className="h-3.5 w-3.5 text-blue-300" />
                    Reg: {registrationNumber}
                  </span>
                )}
                {companyLocationAddress && (
                  <span className="inline-flex items-center gap-1 max-w-md truncate">
                    <MapPin className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                    <span className="truncate">{companyLocationAddress}</span>
                  </span>
                )}
                {!editingHrPhone ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-2.5 py-0.5 text-emerald-100">
                    <Phone className="h-3 w-3 text-emerald-300 shrink-0" />
                    <span>
                      {hrPhone
                        ? `HR WhatsApp: ${hrPhone}`
                        : "Link HR WhatsApp number"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setHrPhoneDraft(hrPhone);
                        setHrPhoneError(null);
                        setEditingHrPhone(true);
                      }}
                      title={
                        hrPhone
                          ? "Edit HR WhatsApp number"
                          : "Add HR WhatsApp number"
                      }
                      className="inline-flex items-center gap-0.5 text-cyan-200 hover:text-white font-semibold ml-0.5"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>{hrPhone ? "Edit" : "Add"}</span>
                    </button>
                    {hrPhoneSaved && (
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                    )}
                  </span>
                ) : (
                  <form
                    onSubmit={handleSaveHrPhone}
                    className="inline-flex flex-wrap items-center gap-1.5 bg-slate-950/60 border border-white/20 rounded-xl px-2 py-1"
                  >
                    <Phone className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                    <input
                      type="tel"
                      value={hrPhoneDraft}
                      onChange={(e) => setHrPhoneDraft(e.target.value)}
                      placeholder="+919876543210"
                      className="bg-transparent text-xs text-white placeholder:text-blue-200/50 outline-none w-36"
                      autoFocus
                    />
                    <button
                      type="submit"
                      disabled={savingHrPhone}
                      className="px-2 py-0.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1 disabled:opacity-60"
                    >
                      {savingHrPhone ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Check className="h-3 w-3" />
                      )}
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingHrPhone(false);
                        setHrPhoneError(null);
                      }}
                      className="p-0.5 text-blue-200 hover:text-white"
                      aria-label="Cancel editing WhatsApp number"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                )}
              </div>
              {hrPhoneError && (
                <p className="text-[11px] text-rose-200 font-medium">
                  {hrPhoneError}
                </p>
              )}
            </div>
          </div>

          {/* Right Side: Switch to Create Interviewer Portal */}
          <div className="flex flex-wrap items-center gap-3 lg:justify-end">
            <div className="flex items-center gap-3 rounded-2xl bg-white/10 border border-white/20 backdrop-blur-md px-4 py-2.5">
              <div className="text-left">
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5 text-blue-300" />
                  <span>Create Interviewer Portal</span>
                </div>
                <div className="text-[11px] text-blue-200/80">
                  {showInterviewerPortal
                    ? "Viewing interviewer portal setup"
                    : "Switch right to create portal"}
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={showInterviewerPortal}
                aria-label="Switch to create interviewer portal"
                onClick={() => setShowInterviewerPortal((prev) => !prev)}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-white/60 ${
                  showInterviewerPortal ? "bg-emerald-500" : "bg-slate-600/80"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform duration-300 ${
                    showInterviewerPortal ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </section>

      {showInterviewerPortal ? (
        <CreateInterviewerPortalPanel
          defaultCompanyName={companyName}
          hrPhone={hrPhone}
          hrName={hrName}
          onPortalCreated={handlePortalCreated}
        />
      ) : (
        <div className="space-y-4 animate-fade-up">
          {createdBanner && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-5 py-4 text-sm text-emerald-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-sm">
              <div className="space-y-0.5">
                <div className="font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  <span>Interviewer Portal Created!</span>
                </div>
                <p className="text-xs text-emerald-800">
                  Account{" "}
                  <span className="font-semibold">{createdBanner.email}</span>{" "}
                  {createdBanner.phone && (
                    <>
                      (<span className="font-semibold">{createdBanner.phone}</span>){" "}
                    </>
                  )}
                  for{" "}
                  <span className="font-semibold">
                    {createdBanner.companyName}
                  </span>{" "}
                  {createdBanner.portalCode && (
                    <>
                      with portal code{" "}
                      <code className="bg-white/80 px-1.5 py-0.5 rounded border border-emerald-200 font-mono font-semibold">
                        {createdBanner.portalCode}
                      </code>{" "}
                    </>
                  )}
                  is ready at{" "}
                  <code className="bg-white/80 px-1.5 py-0.5 rounded border border-emerald-200">
                    {createdBanner.loginPath}
                  </code>
                  .
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(() => {
                  const activeHrPhone = createdBanner.hrPhone || hrPhone;
                  const whatsappUrl = buildInterviewerWhatsAppUrl({
                    ...createdBanner,
                    hrPhone: activeHrPhone,
                    hrName,
                  });
                  const hrWhatsappUrl = activeHrPhone
                    ? buildInterviewerWhatsAppUrl({
                        ...createdBanner,
                        hrPhone: activeHrPhone,
                        hrName,
                        recipientPhone: activeHrPhone,
                      })
                    : null;
                  return (
                    <>
                      {whatsappUrl && (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Send on WhatsApp</span>
                        </a>
                      )}
                      {hrWhatsappUrl && (
                        <a
                          href={hrWhatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>Send to HR WhatsApp</span>
                        </a>
                      )}
                    </>
                  );
                })()}
                <button
                  type="button"
                  onClick={() =>
                    handleCopyLoginLink(
                      createdBanner.portalCode
                        ? `${createdBanner.loginPath}?code=${encodeURIComponent(createdBanner.portalCode)}`
                        : createdBanner.loginPath
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied Link</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Login Link</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setCreatedBanner(null)}
                  aria-label="Dismiss notification"
                  className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 transition"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          <ActiveInterviewerPortalsCard
            interviewers={interviewers}
            loading={loadingPortals}
            hrPhone={hrPhone}
            hrName={hrName}
            onPortalDeleted={(deletedId) =>
              setInterviewers((prev) =>
                prev.filter((item) => item._id !== deletedId)
              )
            }
          />

          <HrInterviewsPanel companyName={companyName} />
        </div>
      )}
    </main>
  );
}
