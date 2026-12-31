"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { collection, getDocs, query, where } from "firebase/firestore";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { ScrollReveal } from "@/components/ScrollReveal";
import { db } from "@/lib/firebase";

const meta: Record<string, { title: string; subtitle: string }> = {
  student: { title: "Student Portal", subtitle: "Access your enrolled courses, batch assignments, ATS resume score & certificates." },
  teacher: { title: "Teacher Portal", subtitle: "Publish assignments to assigned batches, evaluate individual student submissions & track attendance." },
  crm: { title: "CRM Portal", subtitle: "Manage student enquiries, lead pipeline, follow-ups & admissions conversion." },
  hrm: { title: "HRM Portal", subtitle: "Manage staff & teacher onboarding, attendance, leaves & payroll." },
  admin: { title: "Super Admin Portal", subtitle: "Centralized governance across courses, batches, users, assignments, fees & audit logs." }
};

export function PortalLoginClient({ portal }: { portal: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const m = meta[portal] || meta.student;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const normalizedEmail = email.trim().toLowerCase();

    try {
      const res = await fetch("https://ggeducore2.onrender.com/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: normalizedEmail, password, portal: portal.toUpperCase() })
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Invalid credentials or payment not completed.");
        return;
      }
      const loginData = await res.json();
      const authedEmail = String(loginData?.user?.email || normalizedEmail).toLowerCase();

      // For Student Portal: verify active enrollment exists in Neon PostgreSQL OR Firebase Firestore
      if (portal === "student") {
        const hasNeonEnrollment = Boolean(
          loginData?.user?.student?.enrollments?.some((e: any) => e.status === "ACTIVE") ||
            loginData?.user?.roles?.includes("SUPER_ADMIN")
        );
        if (!hasNeonEnrollment) {
          const snap = await getDocs(
            query(
              collection(db, "enrollments"),
              where("email", "==", authedEmail),
              where("status", "==", "ACTIVE")
            )
          );
          if (snap.empty) {
            setError("No active paid or approved enrollment found for this account.");
            return;
          }
        }
      }

      // Scope session + JWT strictly per portal so one portal's identity never leaks into another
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
              Only verified accounts with active enrollment / authorization can sign in.
            </div>
          </div>

          <div className="bg-[#160F0C] p-8 sm:p-10">
            <h2 className="text-xl font-bold text-white">Sign In to {m.title}</h2>
            <p className="mt-1 text-xs text-[#B8AAA0]">Enter your authorized credentials below.</p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#B8AAA0]" />
                <input
                  type="email"
                  placeholder="Email Address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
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

              {error && <p className="rounded-lg bg-red-500/15 px-3 py-2 text-xs font-medium text-red-400">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#FF553B] py-3 text-sm font-semibold text-white transition hover:bg-[#F46A4B]"
              >
                {loading ? "Verifying..." : `Sign In to ${m.title}`}
              </button>
            </form>

            <div className="mt-6 flex items-center justify-between text-xs text-[#B8AAA0]">
              <Link href="/login" className="hover:text-[#FF553B]">← All Portals</Link>
              <Link href="/contact" className="hover:text-[#FF553B]">Forgot Password? Contact Support</Link>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}
