"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Check,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Sparkles,
  Trash2,
  User as UserIcon,
  UserPlus,
} from "lucide-react";

const CLIENT_PORTAL_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateClientPortalCode(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += CLIENT_PORTAL_CODE_CHARS[bytes[i] % CLIENT_PORTAL_CODE_CHARS.length];
  }
  return `INT-${suffix}`;
}

export interface InterviewerAccountDTO {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  companyName: string;
  portalCode?: string;
  portalActivated?: boolean;
  portalExpired?: boolean;
  portalFinishedAt?: string;
  activatedAt?: string;
  lastLoginAt?: string;
  livePhoto?: string;
  createdAt: string;
}

export function buildInterviewerWhatsAppUrl(params: {
  phone: string;
  email: string;
  companyName: string;
  loginPath: string;
  portalCode?: string;
  hrPhone?: string;
  hrName?: string;
  recipientPhone?: string;
}): string | null {
  const targetPhone = params.recipientPhone || params.phone;
  const digits = targetPhone.replace(/\D/g, "");
  if (digits.length < 8) return null;

  const pathWithCode = params.portalCode
    ? `${params.loginPath}?code=${encodeURIComponent(params.portalCode)}`
    : params.loginPath;

  const fullUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${pathWithCode}`
      : pathWithCode;

  const codeLine = params.portalCode
    ? `\nPortal Code: ${params.portalCode}`
    : "";
  const hrLine = params.hrPhone
    ? `\nHR WhatsApp: ${params.hrPhone}${params.hrName ? ` (${params.hrName})` : ""}`
    : "";

  const text = encodeURIComponent(
    `Hello! Your Interviewer Portal for ${params.companyName} is ready.\n\nLogin Link: ${fullUrl}${codeLine}\nEmail: ${params.email}${hrLine}\n\nPlease enter your name, portal code, and the password provided by HR to activate your portal.`
  );
  return `https://wa.me/${digits}?text=${text}`;
}

interface ActiveInterviewerPortalsCardProps {
  interviewers: InterviewerAccountDTO[];
  loading: boolean;
  hrPhone?: string;
  hrName?: string;
  onPortalDeleted?: (deletedId: string) => void;
  className?: string;
}

export function ActiveInterviewerPortalsCard({
  interviewers,
  loading,
  hrPhone = "",
  hrName = "",
  onPortalDeleted,
  className = "",
}: ActiveInterviewerPortalsCardProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);

  async function handleDeletePortal(id: string) {
    setDeletingId(id);
    setDeleteError(null);
    setDeleteSuccess(null);
    try {
      const res = await fetch(`/api/hr/interviewers/${id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(data.error || "Failed to delete interviewer portal.");
        return;
      }
      setConfirmDeleteId(null);
      setDeleteSuccess(
        data.message ||
          "Portal deleted. The interviewer email can now be reused."
      );
      if (onPortalDeleted) {
        onPortalDeleted(id);
      }
    } catch {
      setDeleteError("Network error while deleting portal.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCopyCode(id: string, code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div
      className={`bg-white/95 backdrop-blur rounded-2xl border border-slate-200 shadow-sm p-6 ${className}`}
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Active Interviewer Portals
            </h3>
            <p className="text-xs text-slate-500">
              Interviewers sign in at{" "}
              <span className="font-semibold text-slate-700">
                /interviewer/login
              </span>
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
          {interviewers.length} Portal{interviewers.length === 1 ? "" : "s"}
        </span>
      </div>

      {deleteError && (
        <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-xs text-red-700">
          {deleteError}
        </div>
      )}

      {deleteSuccess && (
        <div className="mb-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs text-emerald-800">
          {deleteSuccess}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500 py-8 text-center">
          Loading interviewer portals...
        </p>
      ) : interviewers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-10 px-4 text-center text-sm text-slate-500">
          No active interviewer portals yet. Toggle &ldquo;Create Interviewer
          Portal&rdquo; above to create one for your company.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {interviewers.map((item) => {
            const isExpired = Boolean(item.portalExpired);
            const isActivated = Boolean(item.portalActivated);
            const whatsappUrl =
              !isExpired && item.phone
                ? buildInterviewerWhatsAppUrl({
                    phone: item.phone,
                    email: item.email,
                    companyName: item.companyName,
                    loginPath: "/interviewer/login",
                    portalCode: item.portalCode,
                    hrPhone,
                    hrName,
                  })
                : null;
            const hrWhatsappUrl =
              !isExpired && hrPhone
                ? buildInterviewerWhatsAppUrl({
                    phone: item.phone || hrPhone,
                    email: item.email,
                    companyName: item.companyName,
                    loginPath: "/interviewer/login",
                    portalCode: item.portalCode,
                    hrPhone,
                    hrName,
                    recipientPhone: hrPhone,
                  })
                : null;

            return (
              <div
                key={item._id}
                className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  {item.livePhoto ? (
                    <a
                      href={item.livePhoto}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="View captured live photo"
                      className="h-11 w-11 rounded-xl overflow-hidden border border-emerald-200 shadow-sm shrink-0 hover:opacity-90 transition"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.livePhoto}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    </a>
                  ) : (
                    <div className="h-11 w-11 rounded-xl bg-slate-100 border border-slate-200 text-slate-400 flex items-center justify-center shrink-0">
                      <UserIcon className="h-5 w-5" />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <div className="text-sm font-bold text-slate-900">
                      {isActivated
                        ? item.name
                        : `${item.name} (Awaiting login)`}
                    </div>
                    <div className="text-xs font-medium text-slate-700">
                      {item.email}
                    </div>
                    <div>
                      {item.portalCode ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyCode(item._id, item.portalCode!)
                          }
                          title="Click to copy portal code"
                          className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 hover:bg-indigo-100 tracking-wide transition"
                        >
                          <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
                          <span className="font-sans font-medium text-indigo-600">
                            Portal Code:
                          </span>
                          <span>{item.portalCode}</span>
                          {copiedId === item._id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 text-indigo-500" />
                          )}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-500">
                          No portal code
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{item.companyName}</span>
                      {item.phone && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3 text-slate-400" />
                            {item.phone}
                          </span>
                        </>
                      )}
                      <span>•</span>
                      <span>
                        Created {new Date(item.createdAt).toLocaleDateString()}
                      </span>
                      {isActivated && item.activatedAt && (
                        <>
                          <span>•</span>
                          <span className="text-emerald-700 font-medium">
                            Activated{" "}
                            {new Date(item.activatedAt).toLocaleString()}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Send Link</span>
                    </a>
                  )}
                  {hrWhatsappUrl && (
                    <a
                      href={hrWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Send portal link to linked HR WhatsApp (${hrPhone})`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 hover:bg-teal-100 text-teal-800 text-xs font-semibold transition"
                    >
                      <Phone className="h-3 w-3" />
                      <span>To HR</span>
                    </a>
                  )}
                  {isExpired ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-red-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                      Expired
                    </span>
                  ) : isActivated ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Activated
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      Pending Login
                    </span>
                  )}

                  {confirmDeleteId === item._id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingId === item._id}
                        onClick={() => handleDeletePortal(item._id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold transition"
                      >
                        {deletingId === item._id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                        <span>Confirm</span>
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === item._id}
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold transition"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setConfirmDeleteId(item._id);
                      }}
                      title="Delete interviewer portal"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-red-200 bg-red-50/70 hover:bg-red-600 text-red-700 hover:text-white text-xs font-semibold transition"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface CreatedPortalInfo {
  email: string;
  phone: string;
  companyName: string;
  loginPath: string;
  portalCode: string;
  hrPhone?: string;
}

interface CreateInterviewerPortalPanelProps {
  defaultCompanyName: string;
  hrPhone?: string;
  hrName?: string;
  onPortalCreated?: (portal: CreatedPortalInfo) => void;
}

/**
 * HR-only panel for provisioning Interviewer portal accounts using
 * email, WhatsApp number, password, company name, and portal code.
 */
export function CreateInterviewerPortalPanel({
  defaultCompanyName,
  hrPhone: propHrPhone = "",
  hrName: propHrName = "",
  onPortalCreated,
}: CreateInterviewerPortalPanelProps) {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [portalCode, setPortalCode] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState(defaultCompanyName);
  const [linkedHrPhone, setLinkedHrPhone] = useState(propHrPhone);
  const [linkedHrName, setLinkedHrName] = useState(propHrName);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdBanner, setCreatedBanner] = useState<CreatedPortalInfo | null>(
    null
  );

  const [interviewers, setInterviewers] = useState<InterviewerAccountDTO[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (propHrPhone) setLinkedHrPhone(propHrPhone);
  }, [propHrPhone]);

  useEffect(() => {
    if (propHrName) setLinkedHrName(propHrName);
  }, [propHrName]);

  const loadInterviewers = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await fetch("/api/hr/interviewers");
      if (res.ok) {
        const data = await res.json();
        setInterviewers(data.interviewers || []);
        if (typeof data.hrPhone === "string" && data.hrPhone) {
          setLinkedHrPhone(data.hrPhone);
        }
        if (typeof data.hrName === "string" && data.hrName) {
          setLinkedHrName(data.hrName);
        }
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadInterviewers();
    setPortalCode((prev) => prev || generateClientPortalCode());
  }, [loadInterviewers]);

  async function handleCreatePortal(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatedBanner(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/hr/interviewers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          phone,
          password,
          companyName,
          portalCode: portalCode.trim().toUpperCase(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to create interviewer portal.");
        return;
      }

      const createdPortal: CreatedPortalInfo = {
        email: data.interviewer.email,
        phone: data.interviewer.phone || phone,
        companyName: data.interviewer.companyName,
        loginPath: data.loginPath || "/interviewer/login",
        portalCode: data.interviewer.portalCode || "",
        hrPhone: data.hrPhone || linkedHrPhone,
      };
      setCreatedBanner(createdPortal);
      setEmail("");
      setPhone("");
      setPortalCode(generateClientPortalCode());
      setPassword("");
      if (onPortalCreated) {
        onPortalCreated(createdPortal);
        return;
      }
      await loadInterviewers();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyLoginLink(path: string) {
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-slide-in-right">
      {/* Create Interviewer Portal Form */}
      <div className="lg:col-span-5 bg-white/95 backdrop-blur rounded-2xl border border-indigo-100 shadow-sm p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-sm">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Create Interviewer Portal
            </h2>
            <p className="text-xs text-slate-500">
              Email, WhatsApp Number, Password &amp; Company Name
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        {createdBanner && (
          <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900 space-y-2">
            <div className="font-semibold flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-emerald-600" />
              Interviewer Portal Created!
            </div>
            <p>
              Account <span className="font-semibold">{createdBanner.email}</span>{" "}
              for <span className="font-semibold">{createdBanner.companyName}</span>{" "}
              {createdBanner.portalCode && (
                <>
                  with portal code{" "}
                  <code className="bg-white/80 px-1.5 py-0.5 rounded border border-emerald-200 font-mono font-semibold">
                    {createdBanner.portalCode}
                  </code>{" "}
                </>
              )}
              can sign in at{" "}
              <code className="bg-white/80 px-1.5 py-0.5 rounded border border-emerald-200">
                {createdBanner.loginPath}
              </code>
              .
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {(() => {
                const activeHrPhone = createdBanner.hrPhone || linkedHrPhone;
                const whatsappUrl = buildInterviewerWhatsAppUrl({
                  ...createdBanner,
                  hrPhone: activeHrPhone,
                  hrName: linkedHrName,
                });
                const hrWhatsappUrl = activeHrPhone
                  ? buildInterviewerWhatsAppUrl({
                      ...createdBanner,
                      hrPhone: activeHrPhone,
                      hrName: linkedHrName,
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
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Send via WhatsApp</span>
                      </a>
                    )}
                    {hrWhatsappUrl && (
                      <a
                        href={hrWhatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold transition"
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
                onClick={() => handleCopyLoginLink(createdBanner.loginPath)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 font-semibold transition"
              >
                {copied ? (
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
            </div>
          </div>
        )}

        <form onSubmit={handleCreatePortal} className="space-y-4">
          {linkedHrPhone ? (
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-3.5 py-2 text-xs text-emerald-900 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                <span>Linked HR WhatsApp:</span>
              </span>
              <span className="font-mono font-bold text-emerald-800">
                {linkedHrPhone}
              </span>
            </div>
          ) : (
            <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3.5 py-2 text-xs text-amber-800">
              Add your HR WhatsApp number from the dashboard banner to link it
              with sent portal links.
            </div>
          )}
          <div>
            <label
              htmlFor="interviewerEmail"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Interviewer Email
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="interviewerEmail"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="interviewer@company.com"
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="interviewerPhone"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              WhatsApp Number (with country code)
            </label>
            <div className="relative">
              <Phone className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="interviewerPhone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +919876543210"
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none"
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Used to send the interviewer login link on WhatsApp.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="interviewerPortalCode"
                className="block text-xs font-semibold text-slate-700"
              >
                Portal Code
              </label>
              <button
                type="button"
                onClick={() => setPortalCode(generateClientPortalCode())}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Generate New</span>
              </button>
            </div>
            <div className="relative">
              <KeyRound className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="interviewerPortalCode"
                type="text"
                value={portalCode}
                onChange={(e) => setPortalCode(e.target.value.toUpperCase())}
                placeholder="INT-8F3K2A"
                className="w-full pl-10 pr-4 py-2.5 text-sm font-mono uppercase tracking-wider rounded-xl border border-indigo-200 bg-indigo-50/40 focus:bg-white focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none"
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Interviewer must enter this code when signing in to activate their
              portal.
            </p>
          </div>

          <div>
            <label
              htmlFor="interviewerPassword"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="interviewerPassword"
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="interviewerCompany"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Company Name
            </label>
            <div className="relative">
              <Building2 className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="interviewerCompany"
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Your company name"
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition flex items-center justify-center gap-2"
          >
            <KeyRound className="h-4 w-4" />
            <span>
              {submitting ? "Creating Portal..." : "Create Interviewer Portal"}
            </span>
          </button>
        </form>
      </div>

      {/* Created Interviewer Portals List */}
      <ActiveInterviewerPortalsCard
        interviewers={interviewers}
        loading={loadingList}
        hrPhone={linkedHrPhone}
        hrName={linkedHrName}
        onPortalDeleted={(deletedId) =>
          setInterviewers((prev) =>
            prev.filter((item) => item._id !== deletedId)
          )
        }
        className="lg:col-span-7"
      />
    </div>
  );
}
