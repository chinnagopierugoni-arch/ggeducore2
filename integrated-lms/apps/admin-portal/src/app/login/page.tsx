"use client";
import { useState } from "react";

export default function AdminLoginPage() {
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
      body: JSON.stringify({ email, password, portal: "ADMIN" })
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error || "Login failed");
    window.location.href = "/dashboard";
  }

  return (
    <div className="min-h-screen bg-[#FAF6EE] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#E8E0D2] bg-white p-8 shadow-sm">
        <span className="text-xs font-bold uppercase tracking-wider text-purple-700">GG Educore · Super Admin</span>
        <h1 className="mt-1 text-2xl font-bold text-[#0F172A]">Super Admin Sign In</h1>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <input type="email" placeholder="Admin Email" value={email} onChange={(e) => setEmail(e.target.value)} required className="w-full rounded-xl border border-[#E8E0D2] bg-[#FFFDF8] px-4 py-2.5 text-sm" />
          <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required className="w-full rounded-xl border border-[#E8E0D2] bg-[#FFFDF8] px-4 py-2.5 text-sm" />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" className="w-full rounded-xl bg-purple-700 py-2.5 text-sm font-semibold text-white hover:bg-purple-800">Sign In to Super Admin</button>
        </form>
      </div>
    </div>
  );
}
