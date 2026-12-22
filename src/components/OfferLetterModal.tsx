"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Mail,
  MessageCircle,
  Send,
  X,
} from "lucide-react";
import type { CandidateDTO } from "@/types/candidate";

export interface OfferResultState {
  pdfUrl?: string;
  whatsappUrl?: string | null;
  emailSent?: boolean;
  recipientEmail?: string;
  emailWarning?: string;
  uploadWarning?: string;
}

interface OfferLetterModalProps {
  candidate: CandidateDTO | null;
  companyName: string;
  onClose: () => void;
  onOfferSuccess: (updatedCandidate: CandidateDTO) => void;
}

export function OfferLetterModal({
  candidate,
  companyName,
  onClose,
  onOfferSuccess,
}: OfferLetterModalProps) {
  const [position, setPosition] = useState("");
  const [salary, setSalary] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [sendWhatsApp, setSendWhatsApp] = useState(true);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<OfferResultState | null>(null);

  useEffect(() => {
    if (!candidate) return;
    const defaultPosition =
      candidate.position || candidate.techStack || candidate.course || "";
    setPosition(defaultPosition);
    setSalary(candidate.offerLetter?.salary || "");
    setJoiningDate(candidate.offerLetter?.joiningDate || "");
    setRecipientEmail(candidate.email || "");
    setEmailSubject(
      `Offer of Employment: ${defaultPosition || "Position"} at ${companyName || "Our Company"}`
    );
    setEmailMessage("");
    setSendEmail(true);
    setSendWhatsApp(true);
    setFormError(null);
    setResult(null);
  }, [candidate, companyName]);

  if (!candidate) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!candidate) return;

    const trimmedPosition = position.trim();
    const trimmedSalary = salary.trim();
    const trimmedJoining = joiningDate.trim();
    const trimmedEmail = recipientEmail.trim().toLowerCase();

    if (!trimmedSalary || !trimmedJoining) {
      setFormError("Please enter both salary package and joining date.");
      return;
    }

    if (sendEmail && !/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      setFormError("Please enter a valid candidate email address.");
      return;
    }

    setSending(true);
    setFormError(null);
    setResult(null);

    try {
      const res = await fetch(`/api/candidates/${candidate._id}/send-offer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          position: trimmedPosition,
          salary: trimmedSalary,
          joiningDate: trimmedJoining,
          email: trimmedEmail,
          emailSubject: emailSubject.trim(),
          emailMessage: emailMessage.trim(),
          sendEmail,
          sendWhatsApp,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Failed to generate or send offer letter.");
        return;
      }

      setResult({
        pdfUrl: data.pdfUrl,
        whatsappUrl: data.whatsappUrl,
        emailSent: data.emailSent,
        recipientEmail: data.recipientEmail || trimmedEmail,
        emailWarning: data.emailWarning,
        uploadWarning: data.uploadWarning,
      });

      if (data.candidate) {
        onOfferSuccess(data.candidate as CandidateDTO);
      }
    } catch {
      setFormError("Network error while sending offer letter. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 my-6 max-h-[92vh] overflow-y-auto animate-fade-up">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Send Offer Letter
            </h3>
            <p className="text-xs text-slate-500">
              {candidate.fullName} • {companyName || "Company"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close offer letter modal"
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {formError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        {result ? (
          <div className="space-y-3 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900">
            <div className="font-bold flex items-center gap-1.5 text-sm">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>Offer Letter Ready &amp; Marked Offered!</span>
            </div>

            {result.emailSent && (
              <p className="text-emerald-800">
                Email sent to{" "}
                <span className="font-semibold">
                  {result.recipientEmail || candidate.email}
                </span>
                .
              </p>
            )}

            {result.emailWarning && (
              <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                Email warning: {result.emailWarning}
              </p>
            )}

            {result.uploadWarning && (
              <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                {result.uploadWarning}
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {result.pdfUrl && (
                <a
                  href={result.pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-100 transition"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Open Offer PDF</span>
                </a>
              )}

              {result.whatsappUrl && (
                <a
                  href={result.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Send on WhatsApp</span>
                </a>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 mt-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Role / Position
                </label>
                <input
                  type="text"
                  required
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="e.g. Full Stack Developer"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/15 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Annual Compensation / Salary
                  </label>
                  <input
                    type="text"
                    required
                    value={salary}
                    onChange={(e) => setSalary(e.target.value)}
                    placeholder="e.g. INR 6,00,000 LPA"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/15 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Proposed Joining Date
                  </label>
                  <input
                    type="date"
                    required
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/15 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Email Section */}
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                  <Mail className="h-4 w-4 text-indigo-600" />
                  <span>Offer Letter Email</span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={(e) => setSendEmail(e.target.checked)}
                    className="rounded border-indigo-300 text-indigo-600"
                  />
                  <span>Send via Email</span>
                </label>
              </div>

              {sendEmail && (
                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="offerRecipientEmail"
                      className="block text-[11px] font-semibold text-slate-700 mb-1"
                    >
                      Recipient Email Address
                    </label>
                    <input
                      id="offerRecipientEmail"
                      type="email"
                      required={sendEmail}
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      placeholder="candidate@email.com"
                      className="w-full px-3 py-2 text-sm rounded-xl border border-indigo-200 bg-white focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/15 outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="offerEmailSubject"
                      className="block text-[11px] font-semibold text-slate-700 mb-1"
                    >
                      Email Subject
                    </label>
                    <input
                      id="offerEmailSubject"
                      type="text"
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      placeholder="Offer of Employment"
                      className="w-full px-3 py-2 text-sm rounded-xl border border-indigo-200 bg-white focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/15 outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="offerEmailMessage"
                      className="block text-[11px] font-semibold text-slate-700 mb-1"
                    >
                      Personal Message{" "}
                      <span className="font-normal text-slate-400">
                        (optional)
                      </span>
                    </label>
                    <textarea
                      id="offerEmailMessage"
                      rows={2}
                      value={emailMessage}
                      onChange={(e) => setEmailMessage(e.target.value)}
                      placeholder="Add a welcome note or instructions for the candidate..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-indigo-200 bg-white focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/15 outline-none resize-none"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendWhatsApp}
                  onChange={(e) => setSendWhatsApp(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                <span>Also generate WhatsApp Link</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                {sending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Generate &amp; Send Offer</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
