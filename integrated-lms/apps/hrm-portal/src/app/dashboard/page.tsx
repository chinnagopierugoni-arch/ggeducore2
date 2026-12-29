"use client";
import { useState } from "react";

const modules = [
  "Overview",
  "Employee Management",
  "Departments",
  "Designations",
  "Attendance Management",
  "Leave Management",
  "Payroll Management",
  "Performance Management",
  "Recruitment",
  "Employee Documents",
  "Access Management"
];

export default function HrmDashboardPage() {
  const [active, setActive] = useState("Overview");

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#0F172A] flex flex-col md:flex-row">
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-[#E8E0D2] bg-[#FFFDF8] p-5">
        <div className="text-lg font-bold">GG Educore</div>
        <div className="text-xs font-semibold text-orange-600 mb-6">HRM Portal</div>
        <nav className="grid gap-1">
          {modules.map((m) => (
            <button
              key={m}
              onClick={() => setActive(m)}
              className={`text-left px-3.5 py-2 rounded-xl text-sm font-medium transition ${
                active === m ? "bg-orange-600 text-white" : "text-slate-700 hover:bg-[#FAF6EE]"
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
            <span className="text-xs font-bold uppercase tracking-wider text-orange-600">HR Workspace</span>
            <h1 className="text-2xl font-bold">{active}</h1>
          </div>
          <a href="/login" className="rounded-full border border-[#E8E0D2] bg-white px-4 py-2 text-sm font-semibold">
            Sign Out
          </a>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
          <div className="rounded-2xl border border-[#E8E0D2] bg-white p-5"><div className="text-xs text-slate-500">Total Employees</div><div className="mt-1 text-2xl font-bold text-orange-600">42</div></div>
          <div className="rounded-2xl border border-[#E8E0D2] bg-white p-5"><div className="text-xs text-slate-500">Present Today</div><div className="mt-1 text-2xl font-bold text-orange-600">39</div></div>
          <div className="rounded-2xl border border-[#E8E0D2] bg-white p-5"><div className="text-xs text-slate-500">Pending Leaves</div><div className="mt-1 text-2xl font-bold text-orange-600">3</div></div>
          <div className="rounded-2xl border border-[#E8E0D2] bg-white p-5"><div className="text-xs text-slate-500">Payroll Status</div><div className="mt-1 text-2xl font-bold text-orange-600">Ready</div></div>
        </div>

        <div className="rounded-2xl border border-[#E8E0D2] bg-white p-6">
          <h2 className="text-lg font-bold mb-2">{active}</h2>
          <p className="text-sm text-slate-600">
            Connected to `/api/v1/hrm/*` for employee provisioning, CRM/HRM portal access control,
            and instant session revocation on deactivation.
          </p>
        </div>
      </main>
    </div>
  );
}
