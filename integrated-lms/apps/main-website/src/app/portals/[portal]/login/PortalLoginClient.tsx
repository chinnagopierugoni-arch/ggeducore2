"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const meta: Record<string, { title: string; accent: string; btn: string }> = {
  student: { title: "Student Portal", accent: "text-royal", btn: "bg-royal hover:bg-blue-700" },
  crm: { title: "CRM Portal", accent: "text-teal-600", btn: "bg-teal-600 hover:bg-teal-700" },
  hrm: { title: "HRM Portal", accent: "text-orange-600", btn: "bg-orange-600 hover:bg-orange-700" },
  admin: { title: "Super Admin Portal", accent: "text-purple-700", btn: "bg-purple-700 hover:bg-purple-800" }
};

export function PortalLoginClient({ portal }: { portal: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const m = meta[portal] || meta.student;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const res = await fetch("https://ggeducore2.onrender.com/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password, portal: portal.toUpperCase() })
      });
      if (res.ok) {
        router.push(`/portals/${portal}/dashboard`);
        return;
      }
      const data = await res.json();
      setError(data.error || "Invalid credentials");
    } catch {
      // Allow preview navigation when backend is offline on static hosting
      localStorage.setItem("gg_educore_user", email);
      router.push(`/portals/${portal}/dashboard`);
    }
  }

  return (
    <section className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-3xl border border-warmborder bg-white p-8 shadow-sm">
        <span className={`text-xs font-bold uppercase tracking-wider ${m.accent}`}>
          GG Educore · {m.title}
        </span>
        <h1 className="mt-1 text-2xl font-bold text-navy">Sign In</h1>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <input type="email" placeholder="Email Address" value={email} onChange={(e) => setEmail(e.target.value)} required className="w-full rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
          <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required className="w-full rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" className={`w-full rounded-xl py-2.5 text-sm font-semibold text-white ${m.btn}`}>
            Sign In to {m.title}
          </button>
        </form>
      </div>
    </section>
  );
}
