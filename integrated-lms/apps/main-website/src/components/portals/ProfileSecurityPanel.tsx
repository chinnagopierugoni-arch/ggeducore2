"use client";

import { useState } from "react";
import { KeyRound, ShieldCheck, UserCog } from "lucide-react";
import { portalFetch } from "@/lib/api";

export default function ProfileSecurityPanel({
  portal,
  userProfile,
  onProfileUpdated,
  forcePasswordChange = false,
}: {
  portal: string;
  userProfile: any;
  onProfileUpdated: () => Promise<void>;
  forcePasswordChange?: boolean;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPass, setSavingPass] = useState(false);

  const [fullName, setFullName] = useState(userProfile?.fullName || "");
  const [mobile, setMobile] = useState(
    userProfile?.student?.mobile || userProfile?.phone || ""
  );
  const [qualification, setQualification] = useState(
    userProfile?.student?.qualification || ""
  );
  const [college, setCollege] = useState(userProfile?.student?.college || "");
  const [savingProfile, setSavingProfile] = useState(false);

  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  const mustChange = Boolean(userProfile?.mustChangePassword || forcePasswordChange);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setToast("");
    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    setSavingPass(true);
    try {
      await portalFetch(portal, "/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          ...(mustChange ? {} : { currentPassword }),
          newPassword,
        }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setToast("Password updated cleanly.");
      await onProfileUpdated();
    } catch (err: any) {
      setError(err?.message || "Failed to update password");
    } finally {
      setSavingPass(false);
    }
  };

  const handleStudentProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setToast("");
    setSavingProfile(true);
    try {
      await portalFetch("student", "/student/profile", {
        method: "PATCH",
        body: JSON.stringify({
          fullName: fullName.trim() || undefined,
          mobile: mobile.trim() || undefined,
          qualification: qualification.trim() || undefined,
          college: college.trim() || undefined,
        }),
      });
      setToast("Personal profile details updated cleanly.");
      await onProfileUpdated();
    } catch (err: any) {
      setError(err?.message || "Failed to update profile");
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-6">
      {mustChange && (
        <div className="rounded-2xl border border-amber-500/50 bg-amber-500/15 p-5 text-sm text-amber-100">
          <div className="flex items-center gap-2 font-bold text-amber-300">
            <KeyRound className="h-4 w-4" /> First-Login Security Action Required
          </div>
          <p className="mt-1 text-xs">
            Your account was provisioned with a temporary password. Set your personal password below to complete first-login security activation.
          </p>
        </div>
      )}

      {toast && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-[#FF553B]/50 bg-[#FF553B]/15 px-4 py-3 text-sm text-[#FFB4A8]">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#FF553B] text-xs font-bold uppercase">
            <ShieldCheck className="h-4 w-4" /> Verified Account Identity
          </div>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between rounded-xl border border-white/10 bg-[#160F0C] px-4 py-2.5">
              <span className="text-[#B8AAA0]">Login Account ID</span>
              <span className="font-mono font-bold text-[#FF553B]">
                {userProfile?.accountCode ||
                  userProfile?.student?.studentCode ||
                  userProfile?.teacherProfile?.teacherCode ||
                  userProfile?.employee?.employeeCode ||
                  "SUPER-ADMIN"}
              </span>
            </div>
            <div className="flex justify-between rounded-xl border border-white/10 bg-[#160F0C] px-4 py-2.5">
              <span className="text-[#B8AAA0]">Full Name</span>
              <span className="font-semibold text-[#F5F0E6]">
                {userProfile?.fullName || "—"}
              </span>
            </div>
            <div className="flex justify-between rounded-xl border border-white/10 bg-[#160F0C] px-4 py-2.5">
              <span className="text-[#B8AAA0]">Email</span>
              <span className="text-[#F5F0E6]">{userProfile?.email || "—"}</span>
            </div>
            <div className="flex justify-between rounded-xl border border-white/10 bg-[#160F0C] px-4 py-2.5">
              <span className="text-[#B8AAA0]">Assigned Roles</span>
              <span className="font-semibold text-emerald-300">
                {(userProfile?.roles || []).join(", ") || portal.toUpperCase()}
              </span>
            </div>
            <div className="flex justify-between rounded-xl border border-white/10 bg-[#160F0C] px-4 py-2.5">
              <span className="text-[#B8AAA0]">Last Login</span>
              <span className="text-xs text-[#F5F0E6]">
                {userProfile?.lastLoginAt
                  ? new Date(userProfile.lastLoginAt).toLocaleString()
                  : "Current session"}
              </span>
            </div>
          </div>
        </div>

        <form
          onSubmit={handlePasswordChange}
          className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-[#FF553B] text-xs font-bold uppercase">
            <KeyRound className="h-4 w-4" /> Change Portal Password
          </div>
          {!mustChange && (
            <div>
              <label className="text-xs text-[#B8AAA0]">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
            </div>
          )}
          <div>
            <label className="text-xs text-[#B8AAA0]">
              New Secure Password (min 6 chars)
            </label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
            />
          </div>
          <div>
            <label className="text-xs text-[#B8AAA0]">Confirm New Password</label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
            />
          </div>
          <button
            type="submit"
            disabled={savingPass}
            className="rounded-xl bg-[#FF553B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#F46A4B] disabled:opacity-50"
          >
            {savingPass ? "Updating..." : "Save New Password"}
          </button>
        </form>
      </div>

      {portal === "student" && (
        <form
          onSubmit={handleStudentProfileUpdate}
          className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-[#FF553B] text-xs font-bold uppercase">
            <UserCog className="h-4 w-4" /> Update Permitted Student Profile Details
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
            />
            <input
              placeholder="Mobile Number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
            />
            <input
              placeholder="Qualification"
              value={qualification}
              onChange={(e) => setQualification(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
            />
            <input
              placeholder="College / Institution"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-xl border border-[#FF553B] px-5 py-2 text-xs font-semibold text-[#FF553B] hover:bg-[#FF553B]/10"
          >
            {savingProfile ? "Saving..." : "Update Personal Profile"}
          </button>
        </form>
      )}
    </div>
  );
}
