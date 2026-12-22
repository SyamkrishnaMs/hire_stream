"use client";

import React, { useEffect, useState } from "react";
import {
  Briefcase,
  Building2,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileBadge2,
  ImagePlus,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldOff,
  User as UserIcon,
} from "lucide-react";
import { getDashboardPathForRole, type UserRole } from "@/lib/roles";
import {
  CompanyMapPicker,
  type MapLocationValue,
} from "@/components/CompanyMapPicker";
import { HireStreamAnimation } from "@/components/HireStreamAnimation";
import { LivePhotoCapture } from "@/components/LivePhotoCapture";

type AuthMode = "login" | "register";

interface RoleAuthConfig {
  roleLabel: string;
  departmentPlaceholder: string;
  gradientClass: string;
  allowSelfRegister: boolean;
}

const ROLE_CONFIG: Record<UserRole, RoleAuthConfig> = {
  hr: {
    roleLabel: "HR Manager",
    departmentPlaceholder: "Talent Acquisition",
    gradientClass: "from-slate-900 via-blue-950 to-indigo-950",
    allowSelfRegister: true,
  },
  interviewer: {
    roleLabel: "Interviewer",
    departmentPlaceholder: "Engineering",
    gradientClass: "from-slate-900 via-slate-900 to-emerald-950",
    allowSelfRegister: false,
  },
};

interface RoleAuthPageProps {
  role: UserRole;
  redirectPath?: string;
  initialPortalCode?: string;
  portalAvailable?: boolean;
  portalCheckReason?: "none_exist" | "invalid_code" | "expired";
  portalCompanyName?: string;
}

function getSafeRedirectTarget(
  role: UserRole,
  redirectPath: string | undefined,
  apiRedirectTo: string | undefined
): string {
  const allowedPrefix = role === "hr" ? "/hr/" : "/interviewer/";
  if (
    redirectPath &&
    redirectPath.startsWith(allowedPrefix) &&
    !redirectPath.startsWith("//") &&
    !redirectPath.startsWith("/interviewer/login")
  ) {
    return redirectPath;
  }
  return apiRedirectTo || getDashboardPathForRole(role);
}

/**
 * Single-role authentication page supporting HR Sign In / Company Sign Up (/login)
 * and Interviewer Sign In (/interviewer/login).
 */
export function RoleAuthPage({
  role,
  redirectPath,
  initialPortalCode,
  portalAvailable = true,
  portalCheckReason,
  portalCompanyName,
}: RoleAuthPageProps) {
  const config = ROLE_CONFIG[role];
  const RoleIcon = role === "hr" ? Briefcase : ClipboardCheck;

  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [portalCode, setPortalCode] = useState(
    (initialPortalCode || "").trim().toUpperCase()
  );
  const [livePhoto, setLivePhoto] = useState("");
  const [department, setDepartment] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [companyLogoFile, setCompanyLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string>("");
  const [companyLocation, setCompanyLocation] = useState<MapLocationValue>({
    address: "New Delhi, India",
    lat: 28.6139,
    lng: 77.209,
  });

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!companyLogoFile) {
      setLogoPreviewUrl("");
      return;
    }
    const objectUrl = URL.createObjectURL(companyLogoFile);
    setLogoPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [companyLogoFile]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPortalCode = portalCode
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "-");
    const trimmedName = name.trim();

    if (role === "interviewer") {
      if (trimmedName.length < 2) {
        setError("Please enter your full name (at least 2 characters).");
        return;
      }
      if (!/^[A-Z0-9-]{4,20}$/.test(normalizedPortalCode)) {
        setError(
          "Please enter a valid portal code (4–20 letters, numbers, or hyphens)."
        );
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
        setError("Please enter a valid interviewer email address.");
        return;
      }
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
      if (!livePhoto) {
        setError(
          "Please capture your live verification photo before signing in."
        );
        return;
      }
    }

    setLoading(true);

    try {
      let res: Response;

      if (mode === "login" || !config.allowSelfRegister) {
        res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            role === "interviewer"
              ? {
                  email: normalizedEmail,
                  password,
                  role,
                  portalCode: normalizedPortalCode,
                  name: trimmedName,
                  livePhoto,
                }
              : { email: normalizedEmail, password, role }
          ),
        });
      } else {
        const formData = new FormData();
        formData.append("name", trimmedName);
        formData.append("email", normalizedEmail);
        formData.append("phone", phone.trim());
        formData.append("password", password);
        formData.append("role", role);
        formData.append("department", department);
        formData.append("companyName", companyName);
        formData.append("registrationNumber", registrationNumber);
        formData.append("locationAddress", companyLocation.address);
        formData.append("locationLat", String(companyLocation.lat));
        formData.append("locationLng", String(companyLocation.lng));
        if (companyLogoFile) {
          formData.append("companyLogo", companyLogoFile);
        }

        res = await fetch("/api/auth/register", {
          method: "POST",
          body: formData,
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed. Please try again.");
        setLoading(false);
        return;
      }

      if (data.user?.role && data.user.role !== role) {
        setError("Account role mismatch. Please use the correct login page.");
        setLoading(false);
        return;
      }

      const target = getSafeRedirectTarget(role, redirectPath, data.redirectTo);
      window.location.assign(target);
    } catch {
      setError("Network error. Please check your connection and try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Animated HireStream Website Hero Panel */}
      <div
        className={`lg:w-5/12 lg:sticky lg:top-0 lg:h-screen bg-gradient-to-br ${config.gradientClass} animate-gradient-shift text-white flex flex-col relative overflow-x-hidden lg:overflow-y-auto`}
      >
        <HireStreamAnimation role={role} />
      </div>

      {/* Right Single-Role Auth Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 overflow-y-auto">
        <div
          className={`w-full ${
            mode === "register" && config.allowSelfRegister
              ? "max-w-xl"
              : "max-w-md"
          } bg-white rounded-2xl shadow-sm border border-slate-200 p-7 sm:p-8 transition-all`}
        >
          {role === "interviewer" && !portalAvailable ? (
            <div className="py-4 text-center space-y-4">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                <ShieldOff className="h-7 w-7" />
              </div>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-700">
                  <span>
                    {portalCheckReason === "expired"
                      ? "Portal Expired"
                      : "Portal Unavailable"}
                  </span>
                </div>
                <h2 className="text-2xl font-bold text-slate-900">
                  {portalCheckReason === "expired"
                    ? "This Portal Has Expired"
                    : portalCheckReason === "invalid_code"
                      ? "Invalid Portal Code"
                      : "No Interviewer Portal Available"}
                </h2>
                <p className="text-sm text-slate-500 leading-relaxed">
                  {portalCheckReason === "expired" ? (
                    <>
                      This interviewer portal
                      {portalCompanyName ? (
                        <>
                          {" "}
                          for{" "}
                          <span className="font-semibold text-slate-700">
                            {portalCompanyName}
                          </span>
                        </>
                      ) : null}{" "}
                      {initialPortalCode ? (
                        <>
                          (code{" "}
                          <code className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-xs font-semibold text-slate-700">
                            {initialPortalCode}
                          </code>
                          ){" "}
                        </>
                      ) : null}
                      has been finished and permanently expired. All evaluation
                      data has been saved securely for the company. Please ask
                      your HR Manager to generate a new portal if another
                      session is needed.
                    </>
                  ) : portalCheckReason === "invalid_code" ? (
                    <>
                      No active interviewer portal was found for code{" "}
                      <code className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-xs font-semibold text-slate-700">
                        {initialPortalCode}
                      </code>
                      . Please check the link or ask your HR Manager for a valid
                      portal code.
                    </>
                  ) : (
                    "No interviewer portal has been created yet. Sign in is disabled until your HR Manager creates an active portal and shares the link."
                  )}
                </p>
              </div>
              {portalCheckReason === "expired" && (
                <div className="pt-2">
                  <a
                    href="/interviewer/login"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-5 py-2.5 shadow-sm transition"
                  >
                    Open New Interviewer Login
                  </a>
                </div>
              )}
            </div>
          ) : (
            <>
          {/* Mode Tabs (HR supports Sign In + Company Registration; Interviewer is Sign In only) */}
          {config.allowSelfRegister && (
            <div className="flex rounded-xl bg-slate-100 p-1 mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                  mode === "login"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                  mode === "register"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          <div className="mb-6">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 mb-3">
              <RoleIcon className="h-3.5 w-3.5 text-blue-600" />
              <span>{config.roleLabel}</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-900">
              {mode === "login" || !config.allowSelfRegister
                ? `${config.roleLabel} Sign In`
                : "Register HR & Company Profile"}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {mode === "login" || !config.allowSelfRegister
                ? `Enter your ${config.roleLabel} credentials to continue.`
                : "Add your HR credentials, company logo, registration number, and map location."}
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && config.allowSelfRegister && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="name"
                      className="block text-sm font-medium text-slate-700 mb-1"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <UserIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Priya Sharma"
                        className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="department"
                      className="block text-sm font-medium text-slate-700 mb-1"
                    >
                      Department{" "}
                      <span className="text-slate-400 font-normal">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="department"
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder={config.departmentPlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="hrPhone"
                    className="block text-sm font-medium text-slate-700 mb-1"
                  >
                    HR WhatsApp Number
                  </label>
                  <div className="relative">
                    <Phone className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="hrPhone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. +919876543210"
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Linked WhatsApp number used when sending interviewer portal
                    links and offer letters.
                  </p>
                </div>

                {/* Company Details Section */}
                <div className="pt-2 border-t border-slate-100 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="companyName"
                        className="block text-sm font-medium text-slate-700 mb-1"
                      >
                        Company Name
                      </label>
                      <div className="relative">
                        <Building2 className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="companyName"
                          type="text"
                          required
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="e.g. TalentBridge Pvt Ltd"
                          className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="registrationNumber"
                        className="block text-sm font-medium text-slate-700 mb-1"
                      >
                        Registration Number
                      </label>
                      <div className="relative">
                        <FileBadge2 className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="registrationNumber"
                          type="text"
                          required
                          value={registrationNumber}
                          onChange={(e) => setRegistrationNumber(e.target.value)}
                          placeholder="e.g. CIN-U72900DL2024"
                          className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Company Logo Upload */}
                  <div>
                    <label
                      htmlFor="companyLogo"
                      className="block text-sm font-medium text-slate-700 mb-1"
                    >
                      Company Logo
                    </label>
                    <div className="flex items-center gap-4">
                      <div className="h-14 w-14 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                        {logoPreviewUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={logoPreviewUrl}
                            alt="Company logo preview"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ImagePlus className="h-5 w-5 text-slate-400" />
                        )}
                      </div>
                      <div className="flex-1">
                        <input
                          id="companyLogo"
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={(e) =>
                            setCompanyLogoFile(e.target.files?.[0] ?? null)
                          }
                          className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                        />
                        <p className="text-[11px] text-slate-400 mt-1">
                          PNG, JPG, WEBP, or SVG (max 2 MB)
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Company Map Location Picker */}
                  <CompanyMapPicker
                    value={companyLocation}
                    onChange={setCompanyLocation}
                  />
                </div>
              </>
            )}

            {role === "interviewer" && (
              <>
                <div>
                  <label
                    htmlFor="interviewerName"
                    className="block text-sm font-medium text-slate-700 mb-1"
                  >
                    Interviewer Name
                  </label>
                  <div className="relative">
                    <UserIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="interviewerName"
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="portalCode"
                    className="block text-sm font-medium text-slate-700 mb-1"
                  >
                    Portal Code
                  </label>
                  <div className="relative">
                    <KeyRound className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="portalCode"
                      type="text"
                      required
                      value={portalCode}
                      onChange={(e) =>
                        setPortalCode(e.target.value.toUpperCase())
                      }
                      placeholder="e.g. INT-8F3K2A"
                      className="w-full pl-10 pr-4 py-2.5 text-sm font-mono uppercase tracking-wider rounded-xl border border-slate-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Work Email
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none"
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

            {role === "interviewer" && (
              <LivePhotoCapture value={livePhoto} onChange={setLivePhoto} />
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold shadow-sm transition flex items-center justify-center gap-2"
            >
              {loading
                ? "Please wait..."
                : mode === "login" || !config.allowSelfRegister
                  ? `Sign In as ${config.roleLabel}`
                  : "Create HR & Company Account"}
            </button>
          </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
