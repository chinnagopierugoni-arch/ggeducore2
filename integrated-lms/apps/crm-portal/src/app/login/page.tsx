"use client";
import { useState } from "react";

export default function CrmLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("http://localhost:4000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, password, portal: "CRM" })
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error || "Login failed");
    window.location.href = "/dashboard";
  }

  return (
    <div className="min-h-screen bg-[#FAF6EE] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#E8E0D2] bg-white p-8 shadow-sm">
        <span className="text-xs font-bold uppercase tracking-wider text-teal-600">GG Educore · CRM Portal</span>
        <h1 className="mt-1 text-2xl font-bold text-[#0F172A]">Employee CRM Sign In</h1>
        <p className="mt-1 text-xs text-slate-500">Authorized employees only. Provisioned via HRM.</p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <input type="email" placeholder="Company Email" value={email} onChange={(e) => setEmail(e.target.value)} required className="w-full rounded-xl border border-[#E8E0D2] bg-[#FFFDF8] px-4 py-2.5 text-sm" />
          <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required className="w-full rounded-xl border border-[#E8E0D2] bg-[#FFFDF8] px-4 py-2.5 text-sm" />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" className="w-full rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white hover:bg-teal-700">Sign In to CRM</button>
        </form>
      </div>
    </div>
  );
}
