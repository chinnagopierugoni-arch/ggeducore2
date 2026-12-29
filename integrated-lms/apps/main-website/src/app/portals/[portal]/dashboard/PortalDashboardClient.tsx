"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { Bell, LogOut, UserCircle2, TrendingUp } from "lucide-react";
import { db } from "@/lib/firebase";

const config: Record<string, { title: string; modules: string[]; kpis: [string, string][] }> = {
  student: {
    title: "Student Portal",
    modules: ["Overview", "My Courses", "Weekly Assignments", "ATS Resume Checker", "Attendance", "Certifications", "Job Listings", "Coding Editor", "Projects"],
    kpis: [["Course Completion", "78%"], ["Attendance", "94%"], ["ATS Score", "84 / 100"], ["Certificates", "1 Verified"]]
  },
  crm: {
    title: "CRM Portal",
    modules: ["Overview", "Leads", "Calls", "My Reports", "Incentives", "Attendance", "Profile"],
    kpis: [["Assigned Leads", "64"], ["Converted", "11"], ["Calls Completed", "48"], ["Incentive", "₹18,500"]]
  },
  hrm: {
    title: "HRM Portal",
    modules: ["Overview", "Employees", "Departments", "Attendance", "Leave", "Payroll", "Recruitment", "Access Management"],
    kpis: [["Total Employees", "42"], ["Present Today", "39"], ["Pending Leaves", "3"], ["Payroll", "Ready"]]
  },
  admin: {
    title: "Super Admin Portal",
    modules: ["Overview", "Students", "Employees", "Courses", "Payments & Refunds", "Roles & Permissions", "Audit Logs"],
    kpis: [["Total Paid Students", "0"], ["Internship Paid", "0"], ["Total Revenue", "₹0"], ["Security", "Protected"]]
  }
};

export function PortalDashboardClient({ portal }: { portal: string }) {
  const c = config[portal] || config.student;
  const [active, setActive] = useState(c.modules[0]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [userEmail, setUserEmail] = useState("Member");

  useEffect(() => {
    const saved = localStorage.getItem("gg_educore_user");
    if (saved) setUserEmail(saved);
    if (portal === "admin" || portal === "student") {
      getDocs(query(collection(db, "enrollments"), orderBy("createdAt", "desc")))
        .then((snap) => {
          const all = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as any[];
          if (portal === "admin") {
            setEnrollments(all.filter((e) => e.status === "ACTIVE" || e.paid === true));
          } else if (saved) {
            setEnrollments(all.filter((e) => e.email === saved && (e.status === "ACTIVE" || e.paid === true)));
          }
        })
        .catch(() => {});
    }
  }, [portal]);

  return (
    <div className="min-h-screen bg-[#160F0C] text-[#F5F0E6] flex flex-col md:flex-row">
      {/* Dark Espresso Sidebar */}
      <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-white/15 bg-[#110B09] p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3 border-b border-white/15 pb-4">
            <img src="/logo.jpg" alt="GG Educore" className="h-9 w-9 rounded-xl border border-white/20 object-cover" />
            <div>
              <div className="text-sm font-bold text-white">GG Educore</div>
              <div className="text-[11px] font-semibold text-[#FF553B]">{c.title}</div>
            </div>
          </div>

          <nav className="mt-5 grid gap-1.5">
            {c.modules.map((m) => (
              <button
                key={m}
                onClick={() => setActive(m)}
                className={`rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  active === m
                    ? "bg-[#FF553B] text-white shadow"
                    : "text-[#B8AAA0] hover:bg-[#24150F] hover:text-white"
                }`}
              >
                {m}
              </button>
            ))}
          </nav>
        </div>

        <Link
          href="/login"
          className="mt-6 flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#24150F] py-2.5 text-xs font-semibold text-[#F5F0E6] hover:border-[#FF553B]"
        >
          <LogOut className="h-3.5 w-3.5" /> Switch Portal / Sign Out
        </Link>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        {/* Top Dashboard Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 bg-[#1C120E] px-6 py-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF553B]">{c.title}</span>
            <h1 className="text-xl font-extrabold text-white sm:text-2xl">{active}</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-[#24150F] text-[#B8AAA0]">
              <Bell className="h-4 w-4" />
            </span>
            <div className="flex items-center gap-2 rounded-full border border-white/15 bg-[#24150F] px-3.5 py-1.5 text-xs font-semibold text-[#F5F0E6]">
              <UserCircle2 className="h-4 w-4 text-[#FF553B]" />
              <span className="truncate max-w-[160px]">{userEmail}</span>
            </div>
          </div>
        </header>

        <div className="p-6 space-y-6">
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {c.kpis.map(([label, val]) => {
              const totalRev = enrollments.reduce((s, e) => s + Number(e.fee || 0), 0);
              const internshipCount = enrollments.filter((e) => e.programType === "internship").length;
              const liveVal =
                portal === "admin" && label === "Total Paid Students"
                  ? String(enrollments.length)
                  : portal === "admin" && label === "Internship Paid"
                  ? String(internshipCount)
                  : portal === "admin" && label === "Total Revenue"
                  ? `₹${totalRev.toLocaleString("en-IN")}`
                  : val;
              return (
                <div key={label} className="card-hover rounded-2xl border border-white/15 bg-[#24150F] p-5">
                  <div className="flex items-center justify-between text-xs text-[#B8AAA0]">
                    <span>{label}</span>
                    <TrendingUp className="h-3.5 w-3.5 text-[#FF553B]" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-white">{liveVal}</div>
                </div>
              );
            })}
          </div>

          {/* Primary Workspace Panel */}
          <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg">
            <h2 className="text-lg font-bold text-white">{active}</h2>
            {portal !== "admin" ? (
              <div className="mt-4 grid gap-6 md:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-[#160F0C] p-5">
                  <div className="text-xs font-bold uppercase text-[#FF553B]">Module Progress</div>
                  <p className="mt-2 text-sm text-[#B8AAA0]">
                    Connected to GG Educore centralized APIs (`{c.title}` · {active}).
                  </p>
                  <div className="mt-4 h-2.5 w-full rounded-full bg-[#321B12]">
                    <div className="h-2.5 rounded-full bg-[#FF553B]" style={{ width: "78%" }} />
                  </div>
                </div>
                <div className="rounded-2xl border border-[#FF553B]/30 bg-[#321B12] p-5 text-[#F5F0E6]">
                  <div className="text-xs font-bold uppercase text-[#FF553B]">My Paid Enrollments</div>
                  {portal === "student" && enrollments.length > 0 ? (
                    <ul className="mt-2 space-y-1 text-sm text-[#F5F0E6]/90">
                      {enrollments.map((e) => (
                        <li key={e.id}>
                          <strong>{e.courseName}</strong> ({e.programType?.toUpperCase()}) · ₹{e.fee} · <span className="text-[#FF553B]">PAID</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-[#F5F0E6]/90">
                      Your {active} workspace is active and synchronized across GG Educore.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                {(active === "Overview" || active === "Students") && (
                  <>
                    <p className="mb-3 text-sm text-[#B8AAA0]">
                      Total Enrolled Students: <strong className="text-white">{enrollments.length}</strong>
                    </p>
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-white/15 text-xs uppercase text-[#B8AAA0]">
                          <th className="py-2.5 pr-4">Name</th>
                          <th className="py-2.5 pr-4">Email</th>
                          <th className="py-2.5 pr-4">Program</th>
                          <th className="py-2.5 pr-4">Course</th>
                          <th className="py-2.5 pr-4">Fee</th>
                          <th className="py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {enrollments.length === 0 ? (
                          <tr><td colSpan={6} className="py-4 text-[#B8AAA0]">No student enrollments yet.</td></tr>
                        ) : (
                          enrollments.map((e) => (
                            <tr key={e.id} className="border-b border-white/10">
                              <td className="py-2.5 pr-4 font-semibold text-white">{e.fullName}</td>
                              <td className="py-2.5 pr-4 text-[#B8AAA0]">{e.email}</td>
                              <td className="py-2.5 pr-4 uppercase text-xs text-[#FF553B]">{e.programType}</td>
                              <td className="py-2.5 pr-4">{e.courseName}</td>
                              <td className="py-2.5 pr-4 font-semibold">₹{e.fee}</td>
                              <td className="py-2.5"><span className="rounded-full bg-[#FF553B]/15 px-2.5 py-0.5 text-xs font-bold text-[#FF553B]">{e.status}</span></td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </>
                )}

                {active === "Employees" && (
                  <p className="text-sm text-[#B8AAA0]">
                    Total Employees: <strong className="text-white">0</strong>. Create employees in the HRM Portal to grant CRM/HRM access.
                  </p>
                )}

                {active === "Courses" && (
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/15 text-xs uppercase text-[#B8AAA0]">
                        <th className="py-2.5 pr-4">Course Selected</th>
                        <th className="py-2.5">Students Enrolled</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(
                        enrollments.reduce((acc: Record<string, number>, e) => {
                          acc[e.courseName || "Unknown"] = (acc[e.courseName || "Unknown"] || 0) + 1;
                          return acc;
                        }, {})
                      ).map(([course, count]) => (
                        <tr key={course} className="border-b border-white/10">
                          <td className="py-2.5 pr-4 font-medium text-white">{course}</td>
                          <td className="py-2.5 font-bold text-[#FF553B]">{count}</td>
                        </tr>
                      ))}
                      {enrollments.length === 0 && (
                        <tr><td colSpan={2} className="py-4 text-[#B8AAA0]">No course selections yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                )}

                {active === "Payments & Refunds" && (
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/15 text-xs uppercase text-[#B8AAA0]">
                        <th className="py-2.5 pr-4">Order ID</th>
                        <th className="py-2.5 pr-4">Student</th>
                        <th className="py-2.5 pr-4">Amount</th>
                        <th className="py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {enrollments.length === 0 ? (
                        <tr><td colSpan={4} className="py-4 text-[#B8AAA0]">No Cashfree payments recorded yet.</td></tr>
                      ) : (
                        enrollments.map((e) => (
                          <tr key={e.id} className="border-b border-white/10">
                            <td className="py-2.5 pr-4 font-mono text-xs text-[#B8AAA0]">{e.orderId}</td>
                            <td className="py-2.5 pr-4 text-white">{e.fullName}</td>
                            <td className="py-2.5 pr-4 font-semibold">₹{e.fee}</td>
                            <td className="py-2.5"><span className="rounded-full bg-[#FF553B]/15 px-2.5 py-0.5 text-xs font-bold text-[#FF553B]">{e.status}</span></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {active === "Roles & Permissions" && (
                  <ul className="space-y-2.5 text-sm text-[#F5F0E6]">
                    <li><strong className="text-[#FF553B]">SUPER_ADMIN</strong> — Full access across all portals &amp; audit logs</li>
                    <li><strong className="text-[#FF553B]">HR_MANAGER</strong> — Employee provisioning, payroll &amp; leave</li>
                    <li><strong className="text-[#FF553B]">CRM_MANAGER / CRM_EXECUTIVE</strong> — Assigned leads, calls &amp; incentives</li>
                    <li><strong className="text-[#FF553B]">STUDENT</strong> — Enrolled courses, labs, ATS &amp; certificates</li>
                  </ul>
                )}

                {active === "Audit Logs" && (
                  <p className="text-sm text-[#B8AAA0]">
                    Immutable security &amp; login audit logs are recorded in PostgreSQL (`AuditLog` table).
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
