"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";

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
    kpis: [["Total Students", "0"], ["Employees", "0"], ["Active Enrollments", "0"], ["Security", "Protected"]]
  }
};

export function PortalDashboardClient({ portal }: { portal: string }) {
  const c = config[portal] || config.student;
  const [active, setActive] = useState(c.modules[0]);
  const [enrollments, setEnrollments] = useState<any[]>([]);

  useEffect(() => {
    if (portal === "admin") {
      getDocs(query(collection(db, "enrollments"), orderBy("createdAt", "desc")))
        .then((snap) => setEnrollments(snap.docs.map((d) => ({ id: d.id, ...d.data() }))))
        .catch(() => {});
    }
  }, [portal]);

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
          {c.kpis.map(([label, val]) => {
            const liveVal =
              portal === "admin" && label === "Total Students"
                ? String(enrollments.length)
                : portal === "admin" && label === "Active Enrollments"
                ? String(enrollments.filter((e) => e.status === "ACTIVE").length)
                : val;
            return (
              <div key={label} className="rounded-2xl border border-warmborder bg-white p-5">
                <div className="text-xs text-slate-500">{label}</div>
                <div className={`mt-1 text-2xl font-bold ${c.accent}`}>{liveVal}</div>
              </div>
            );
          })}
        </div>
        <div className="mt-6 rounded-2xl border border-warmborder bg-white p-6">
          <h2 className="text-lg font-bold text-navy">{active}</h2>
          {portal !== "admin" ? (
            <p className="mt-2 text-sm text-slate-600">
              Active module in <strong>{c.title}</strong> — connected to GG Educore centralized APIs.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              {(active === "Overview" || active === "Students") && (
                <>
                  <p className="mb-3 text-sm text-slate-600">
                    Total Enrolled Students: <strong>{enrollments.length}</strong>
                  </p>
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-warmborder text-xs uppercase text-slate-500">
                        <th className="py-2 pr-4">Name</th>
                        <th className="py-2 pr-4">Email</th>
                        <th className="py-2 pr-4">Program</th>
                        <th className="py-2 pr-4">Course</th>
                        <th className="py-2 pr-4">Fee</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {enrollments.length === 0 ? (
                        <tr><td colSpan={6} className="py-3 text-slate-500">No student enrollments yet.</td></tr>
                      ) : (
                        enrollments.map((e) => (
                          <tr key={e.id} className="border-b border-warmborder">
                            <td className="py-2 pr-4 font-medium">{e.fullName}</td>
                            <td className="py-2 pr-4">{e.email}</td>
                            <td className="py-2 pr-4 uppercase text-xs">{e.programType}</td>
                            <td className="py-2 pr-4">{e.courseName}</td>
                            <td className="py-2 pr-4">₹{e.fee}</td>
                            <td className="py-2">{e.status}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </>
              )}

              {active === "Employees" && (
                <p className="text-sm text-slate-600">
                  Total Employees: <strong>0</strong>. Create employees in the HRM Portal to grant CRM/HRM access.
                </p>
              )}

              {active === "Courses" && (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-warmborder text-xs uppercase text-slate-500">
                      <th className="py-2 pr-4">Course Selected</th>
                      <th className="py-2">Students Enrolled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(
                      enrollments.reduce((acc: Record<string, number>, e) => {
                        acc[e.courseName || "Unknown"] = (acc[e.courseName || "Unknown"] || 0) + 1;
                        return acc;
                      }, {})
                    ).map(([course, count]) => (
                      <tr key={course} className="border-b border-warmborder">
                        <td className="py-2 pr-4 font-medium">{course}</td>
                        <td className="py-2 font-bold text-purple-700">{count}</td>
                      </tr>
                    ))}
                    {enrollments.length === 0 && (
                      <tr><td colSpan={2} className="py-3 text-slate-500">No course selections yet.</td></tr>
                    )}
                  </tbody>
                </table>
              )}

              {active === "Payments & Refunds" && (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-warmborder text-xs uppercase text-slate-500">
                      <th className="py-2 pr-4">Order ID</th>
                      <th className="py-2 pr-4">Student</th>
                      <th className="py-2 pr-4">Amount</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enrollments.length === 0 ? (
                      <tr><td colSpan={4} className="py-3 text-slate-500">No Cashfree payments recorded yet.</td></tr>
                    ) : (
                      enrollments.map((e) => (
                        <tr key={e.id} className="border-b border-warmborder">
                          <td className="py-2 pr-4 font-mono text-xs">{e.orderId}</td>
                          <td className="py-2 pr-4">{e.fullName}</td>
                          <td className="py-2 pr-4">₹{e.fee}</td>
                          <td className="py-2">{e.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {active === "Roles & Permissions" && (
                <ul className="space-y-2 text-sm text-slate-700">
                  <li><strong>SUPER_ADMIN</strong> — Full access across all portals &amp; audit logs</li>
                  <li><strong>HR_MANAGER</strong> — Employee provisioning, payroll &amp; leave</li>
                  <li><strong>CRM_MANAGER / CRM_EXECUTIVE</strong> — Assigned leads, calls &amp; incentives</li>
                  <li><strong>STUDENT</strong> — Enrolled courses, labs, ATS &amp; certificates</li>
                </ul>
              )}

              {active === "Audit Logs" && (
                <p className="text-sm text-slate-600">
                  Immutable security &amp; login audit logs are recorded in PostgreSQL (`AuditLog` table).
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
