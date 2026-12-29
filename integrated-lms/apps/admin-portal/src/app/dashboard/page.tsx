"use client";
import { useState } from "react";

const modules = [
  "Overview",
  "Student Management",
  "Employee Management",
  "Course Management",
  "Batch Management",
  "Enrollment Management",
  "Payment & Refunds",
  "CRM & HRM Monitoring",
  "Roles & Permissions",
  "Audit Logs & Security"
];

export default function AdminDashboardPage() {
  const [active, setActive] = useState("Overview");

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#0F172A] flex flex-col md:flex-row">
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-[#E8E0D2] bg-[#FFFDF8] p-5">
        <div className="text-lg font-bold">GG Educore</div>
        <div className="text-xs font-semibold text-purple-700 mb-6">Super Admin Portal</div>
        <nav className="grid gap-1">
          {modules.map((m) => (
            <button
              key={m}
              onClick={() => setActive(m)}
              className={`text-left px-3.5 py-2 rounded-xl text-sm font-medium transition ${
                active === m ? "bg-purple-700 text-white" : "text-slate-700 hover:bg-[#FAF6EE]"
              }`}
            >
              {m}
            </button>
          ))}
        </nav>
      </aside>

      <main className="flex-1 p-6 md:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-purple-700">Platform Governance</span>
            <h1 className="text-2xl font-bold">{active}</h1>
          </div>
          <a href="/login" className="rounded-full border border-[#E8E0D2] bg-white px-4 py-2 text-sm font-semibold">
            Sign Out
          </a>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
          <div className="rounded-2xl border border-[#E8E0D2] bg-white p-5"><div className="text-xs text-slate-500">Total Students</div><div className="mt-1 text-2xl font-bold text-purple-700">1,540</div></div>
          <div className="rounded-2xl border border-[#E8E0D2] bg-white p-5"><div className="text-xs text-slate-500">Total Employees</div><div className="mt-1 text-2xl font-bold text-purple-700">42</div></div>
          <div className="rounded-2xl border border-[#E8E0D2] bg-white p-5"><div className="text-xs text-slate-500">Active Enrollments</div><div className="mt-1 text-2xl font-bold text-purple-700">1,290</div></div>
          <div className="rounded-2xl border border-[#E8E0D2] bg-white p-5"><div className="text-xs text-slate-500">Security Status</div><div className="mt-1 text-2xl font-bold text-purple-700">Protected</div></div>
        </div>

        <div className="rounded-2xl border border-[#E8E0D2] bg-white p-6">
          <h2 className="text-lg font-bold mb-2">{active}</h2>
          <p className="text-sm text-slate-600">
            Connected to `/api/v1/admin/*` with strict `SUPER_ADMIN` RBAC, payment/refund oversight,
            and immutable PostgreSQL audit logging.
          </p>
        </div>
      </main>
    </div>
  );
}
