"use client";
import { useState } from "react";
import Link from "next/link";

const config: Record<string, { title: string; accent: string; btn: string; modules: string[]; kpis: [string, string][] }> = {
  student: {
    title: "Student Portal",
    accent: "text-royal",
    btn: "bg-royal text-white",
    modules: ["Overview", "My Courses", "Weekly Assignments", "ATS Resume Checker", "Attendance", "Certifications", "Job Listings", "Coding Editor", "Projects"],
    kpis: [["Course Completion", "78%"], ["Attendance", "94%"], ["ATS Score", "84 / 100"], ["Certificates", "1 Verified"]]
  },
  crm: {
    title: "CRM Portal",
    accent: "text-teal-600",
    btn: "bg-teal-600 text-white",
    modules: ["Overview", "Leads", "Calls", "My Reports", "Incentives", "Attendance", "Profile"],
    kpis: [["Assigned Leads", "64"], ["Converted", "11"], ["Calls Completed", "48"], ["Incentive", "₹18,500"]]
  },
  hrm: {
    title: "HRM Portal",
    accent: "text-orange-600",
    btn: "bg-orange-600 text-white",
    modules: ["Overview", "Employees", "Departments", "Attendance", "Leave", "Payroll", "Recruitment", "Access Management"],
    kpis: [["Total Employees", "42"], ["Present Today", "39"], ["Pending Leaves", "3"], ["Payroll", "Ready"]]
  },
  admin: {
    title: "Super Admin Portal",
    accent: "text-purple-700",
    btn: "bg-purple-700 text-white",
    modules: ["Overview", "Students", "Employees", "Courses", "Payments & Refunds", "Roles & Permissions", "Audit Logs"],
    kpis: [["Total Students", "1,540"], ["Employees", "42"], ["Active Enrollments", "1,290"], ["Security", "Protected"]]
  }
};

export function PortalDashboardClient({ portal }: { portal: string }) {
  const c = config[portal] || config.student;
  const [active, setActive] = useState(c.modules[0]);

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-7xl flex-col gap-6 px-4 py-8 md:flex-row sm:px-6">
      <aside className="w-full rounded-2xl border border-warmborder bg-white p-4 md:w-64">
        <div className={`text-xs font-bold uppercase tracking-wider ${c.accent}`}>{c.title}</div>
        <nav className="mt-4 grid gap-1">
          {c.modules.map((m) => (
            <button
              key={m}
              onClick={() => setActive(m)}
              className={`rounded-xl px-3 py-2 text-left text-sm font-medium transition ${
                active === m ? c.btn : "text-slate-700 hover:bg-cream"
              }`}
            >
              {m}
            </button>
          ))}
        </nav>
        <Link href="/login" className="mt-6 block rounded-xl border border-warmborder py-2 text-center text-xs font-semibold text-navy hover:bg-cream">
          Switch Portal / Sign Out
        </Link>
      </aside>

      <div className="flex-1">
        <h1 className="text-2xl font-bold text-navy">{active}</h1>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {c.kpis.map(([label, val]) => (
            <div key={label} className="rounded-2xl border border-warmborder bg-white p-5">
              <div className="text-xs text-slate-500">{label}</div>
              <div className={`mt-1 text-2xl font-bold ${c.accent}`}>{val}</div>
            </div>
          ))}
        </div>
        <div className="mt-6 rounded-2xl border border-warmborder bg-white p-6">
          <h2 className="text-lg font-bold text-navy">{active}</h2>
          <p className="mt-2 text-sm text-slate-600">
            Active module in <strong>{c.title}</strong> — connected to GG Educore centralized APIs.
          </p>
        </div>
      </div>
    </div>
  );
}
