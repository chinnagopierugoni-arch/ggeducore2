"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Lock, Mail, KeyRound } from "lucide-react";
import { ScrollReveal } from "@/components/ScrollReveal";
import { API_BASE } from "@/lib/api";

const meta: Record<string, { title: string; subtitle: string; createdBy: string }> = {
  student: {
    title: "Student Portal",
    subtitle: "Access your enrolled courses, monthly batch timetable, study materials, assignments & results.",
    createdBy: "Account credentials are generated automatically after admission approval or Cashfree enrolment."
  },
  teacher: {
    title: "Teacher Portal",
    subtitle: "Publish assignments to Admin-allocated batches, upload study materials, mark attendance & grade submissions.",
    createdBy: "Teacher accounts are created by HRM; courses & monthly batches are allocated by Academic Admin."
  },
  crm: {
    title: "CRM Portal",
    subtitle: "Manage student enquiries, lead pipeline, follow-ups, counselling & admission submissions.",
    createdBy: "CRM staff credentials are created exclusively by Super Admin."
  },
  hrm: {
    title: "HRM Portal",
    subtitle: "Register teachers & staff, manage profiles, attendance, leave requests & confidential payroll.",
    createdBy: "HRM credentials are created exclusively by Super Admin."
  },
  admin: {
    title: "Super Admin Portal",
    subtitle: "Platform governance across HRM/CRM/Admin accounts, monthly 5th intakes, teacher allocations & audit logs.",
    createdBy: "Restricted leadership & Academic Admin portal."
  }
};

export function PortalLoginClient({ portal }: { portal: string }) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [mode, setMode] = useState<"login" | "activate">("login");
  const [activationToken, setActivationToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const m = meta[portal] || meta.student;

  // Pre-warm Render backend and prefetch dashboard route while user types credentials
  useEffect(() => {
    const rootApi = API_BASE.replace(/\/api\/v1$/, "");
    fetch(`${rootApi}/health`, { mode: "cors", keepalive: true }).catch(() => {});
    router.prefetch(`/portals/${portal}/dashboard`);
  }, [portal, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    const cleaned = identifier.trim();

    try {
      if (mode === "activate") {
        const res = await fetch(`${API_BASE}/auth/activate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: activationToken.trim(), newPassword })
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Invalid or expired activation token.");
          return;
        }
        setSuccess(`Account (${data.email}) activated! You can now sign in with your new password.`);
        setIdentifier(data.email || "");
        setMode("login");
        return;
      }

      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ identifier: cleaned, password, portal: portal.toUpperCase() })
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Invalid credentials or unauthorized portal.");
        return;
      }
      const loginData = await res.json();
      const authedEmail = String(loginData?.user?.email || cleaned).toLowerCase();

      // Lazy-load Firebase Firestore only when needed as fallback for Cashfree Student enrollment check
      if (portal === "student") {
        const hasNeonEnrollment = Boolean(
          loginData?.user?.student?.enrollments?.some((e: any) => e.status === "ACTIVE") ||
            loginData?.user?.roles?.includes("SUPER_ADMIN") ||
            loginData?.user?.roles?.includes("INSTITUTION_ADMIN")
        );
        if (!hasNeonEnrollment) {
          const [{ collection, getDocs, query, where }, { db }] = await Promise.all([
            import("firebase/firestore"),
            import("@/lib/firebase")
          ]);
          const snap = await getDocs(
            query(
              collection(db, "enrollments"),
              where("email", "==", authedEmail),
              where("status", "==", "ACTIVE")
            )
          );
          if (snap.empty) {
            setError("No active approved enrollment found for this student account.");
            return;
          }
        }
      }

      localStorage.removeItem("gg_educore_user");
      localStorage.setItem(`gg_educore_user_${portal}`, authedEmail);
      if (loginData?.accessToken) {
        localStorage.setItem(`gg_educore_token_${portal}`, String(loginData.accessToken));
      }
      localStorage.setItem(`gg_educore_meta_${portal}`, JSON.stringify(loginData?.user || {}));
      if (loginData?.user?.fullName) {
        localStorage.setItem(`gg_educore_name_${portal}`, String(loginData.user.fullName));
      }
      router.push(`/portals/${portal}/dashboard`);
    } catch {
      setError("Authentication failed. Please check your credentials and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
      <ScrollReveal direction="up">
        <div className="grid overflow-hidden rounded-3xl border border-white/15 bg-[#24150F] shadow-2xl md:grid-cols-2">
          <div className="flex flex-col justify-between bg-gradient-to-br from-[#321B12] via-[#24150F] to-[#160F0C] p-8 sm:p-10 border-b md:border-b-0 md:border-r border-white/15">
            <div>
              <div className="flex items-center gap-3">
                <img src="/logo.jpg" alt="GG Educore" className="h-10 w-10 rounded-xl border border-white/20 object-cover" />
                <span className="text-lg font-bold text-white">GG Educore</span>
              </div>
              <span className="mt-8 inline-block rounded-full bg-[#FF553B]/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#FF553B]">
                {m.title}
              </span>
              <h1 className="mt-3 text-3xl font-extrabold text-white">Welcome Back</h1>
              <p className="mt-3 text-sm leading-relaxed text-[#B8AAA0]">{m.subtitle}</p>
            </div>

            <div className="mt-8 rounded-2xl border border-white/10 bg-[#160F0C]/70 p-4 text-xs text-[#B8AAA0]">
              {m.createdBy}
            </div>
          </div>

          <div className="bg-[#160F0C] p-8 sm:p-10">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-white">
                {mode === "login" ? `Sign In to ${m.title}` : "Activate Account"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "login" ? "activate" : "login");
                  setError("");
                  setSuccess("");
                }}
                className="text-xs font-semibold text-[#FF553B] hover:underline"
              >
                {mode === "login" ? "Have Activation Token?" : "Back to Sign In"}
              </button>
            </div>
            <p className="mt-1 text-xs text-[#B8AAA0]">
              {mode === "login"
                ? "Sign in with your authorized Email OR Login ID (e.g., HRM- / CRM- / TCH- / STU-)."
                : "Paste the activation token sent to your email and choose your password."}
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === "login" ? (
                <>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#B8AAA0]" />
                    <input
                      type="text"
                      placeholder="Email Address or Login ID"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      required
                      className="w-full rounded-xl border border-white/15 bg-[#24150F] py-2.5 pl-10 pr-4 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
                    />
                  </div>

                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#B8AAA0]" />
                    <input
                      type={showPass ? "text" : "password"}
                      placeholder="Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="w-full rounded-xl border border-white/15 bg-[#24150F] py-2.5 pl-10 pr-10 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-3 top-2.5 text-[#B8AAA0] hover:text-white"
                      aria-label="Toggle password visibility"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="relative">
                    <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-[#B8AAA0]" />
                    <input
                      type="text"
                      placeholder="Activation Token"
                      value={activationToken}
                      onChange={(e) => setActivationToken(e.target.value)}
                      required
                      className="w-full rounded-xl border border-white/15 bg-[#24150F] py-2.5 pl-10 pr-4 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#B8AAA0]" />
                    <input
                      type="password"
                      placeholder="Set New Password (min 6 chars)"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      className="w-full rounded-xl border border-white/15 bg-[#24150F] py-2.5 pl-10 pr-4 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
                    />
                  </div>
                </>
              )}

              {success && <p className="rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-300">{success}</p>}
              {error && <p className="rounded-lg bg-red-500/15 px-3 py-2 text-xs font-medium text-red-400">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#FF553B] py-3 text-sm font-semibold text-white transition hover:bg-[#F46A4B]"
              >
                {loading
                  ? "Signing in..."
                  : mode === "login"
                  ? `Sign In to ${m.title}`
                  : "Activate Account"}
              </button>
            </form>

            <div className="mt-6 flex items-center justify-between text-xs text-[#B8AAA0]">
              <Link href="/login" className="hover:text-[#FF553B]">← All Portals</Link>
              <Link href="/contact" className="hover:text-[#FF553B]">Need Help? Support</Link>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}
