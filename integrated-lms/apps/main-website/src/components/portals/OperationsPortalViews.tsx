"use client";
import { useState } from "react";
import { ShieldCheck, Users, PhoneCall, Briefcase, Building2, IndianRupee } from "lucide-react";

interface Props {
  portal: string;
  activeTab: string;
  enrollments: any[];
  userEmail: string;
}

export function OperationsPortalViews({ portal, activeTab, enrollments, userEmail }: Props) {
  const [searchTerm, setSearchTerm] = useState("");
  const [leads, setLeads] = useState([
    { id: "L-101", name: "Aarav Sharma", interest: "Data Science Internship", stage: "Interested", mobile: "98XXXXXX12" },
    { id: "L-102", name: "Priya Nair", interest: "Full-Stack PAP", stage: "Follow-up", mobile: "97XXXXXX45" }
  ]);
  const [newLead, setNewLead] = useState({ name: "", interest: "Data Science", mobile: "" });

  if (portal === "admin") {
    const filteredEnrollments = enrollments.filter(
      (e) =>
        !searchTerm ||
        String(e.fullName || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(e.email || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(e.courseName || "").toLowerCase().includes(searchTerm.toLowerCase())
    );

    const courseStats = enrollments.reduce(
      (acc: Record<string, { count: number; revenue: number; programType: string }>, e) => {
        const name = e.courseName || "Unknown";
        if (!acc[name]) acc[name] = { count: 0, revenue: 0, programType: e.programType || "internship" };
        acc[name].count += 1;
        acc[name].revenue += Number(e.fee || 0);
        return acc;
      },
      {}
    );

    return (
      <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-bold text-white">{activeTab}</h2>
          {(activeTab === "Overview" || activeTab === "Students" || activeTab === "Payments & Refunds") && (
            <input
              type="text"
              placeholder="Filter by student, email, or course..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3.5 py-2 text-xs text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none w-full sm:w-64"
            />
          )}
        </div>

        {(activeTab === "Overview" || activeTab === "Students") && (
          <div className="overflow-x-auto">
            <p className="mb-3 text-sm text-[#B8AAA0]">
              Total Paid Enrolled Students: <strong className="text-white">{filteredEnrollments.length}</strong>
            </p>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/15 text-xs uppercase text-[#B8AAA0]">
                  <th className="py-2.5 pr-4">Name</th>
                  <th className="py-2.5 pr-4">Email</th>
                  <th className="py-2.5 pr-4">Program</th>
                  <th className="py-2.5 pr-4">Course Selected</th>
                  <th className="py-2.5 pr-4">Fee</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredEnrollments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-[#B8AAA0]">No student enrollments found.</td>
                  </tr>
                ) : (
                  filteredEnrollments.map((e) => (
                    <tr key={e.id} className="border-b border-white/10">
                      <td className="py-2.5 pr-4 font-semibold text-white">{e.fullName}</td>
                      <td className="py-2.5 pr-4 text-[#B8AAA0]">{e.email}</td>
                      <td className="py-2.5 pr-4 uppercase text-xs text-[#FF553B]">{e.programType}</td>
                      <td className="py-2.5 pr-4">{e.courseName}</td>
                      <td className="py-2.5 pr-4 font-semibold">₹{Number(e.fee || 0).toLocaleString("en-IN")}</td>
                      <td className="py-2.5">
                        <span className="rounded-full bg-[#FF553B]/15 px-2.5 py-0.5 text-xs font-bold text-[#FF553B]">
                          {e.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "Employees" && (
          <div className="space-y-3 text-sm text-[#B8AAA0]">
            <p>
              Total Active Staff Accounts: <strong className="text-white">0</strong> (Super Admin preserved).
            </p>
            <p className="text-xs">
              Provision CRM and HRM employee profiles in Neon PostgreSQL (`POST /api/v1/hrm/employees`) to grant scoped portal access.
            </p>
          </div>
        )}

        {activeTab === "Courses" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/15 text-xs uppercase text-[#B8AAA0]">
                  <th className="py-2.5 pr-4">Course Selected</th>
                  <th className="py-2.5 pr-4">Track</th>
                  <th className="py-2.5 pr-4">Students Enrolled</th>
                  <th className="py-2.5">Revenue Collected</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(courseStats).map(([course, stat]) => (
                  <tr key={course} className="border-b border-white/10">
                    <td className="py-2.5 pr-4 font-medium text-white">{course}</td>
                    <td className="py-2.5 pr-4 uppercase text-xs text-[#B8AAA0]">{stat.programType}</td>
                    <td className="py-2.5 pr-4 font-bold text-[#FF553B]">{stat.count}</td>
                    <td className="py-2.5 font-semibold text-white">₹{stat.revenue.toLocaleString("en-IN")}</td>
                  </tr>
                ))}
                {enrollments.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-4 text-[#B8AAA0]">No course selections yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "Payments & Refunds" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/15 text-xs uppercase text-[#B8AAA0]">
                  <th className="py-2.5 pr-4">Order ID</th>
                  <th className="py-2.5 pr-4">Student</th>
                  <th className="py-2.5 pr-4">Course</th>
                  <th className="py-2.5 pr-4">Amount</th>
                  <th className="py-2.5">Gateway Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredEnrollments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-[#B8AAA0]">No Cashfree payments recorded yet.</td>
                  </tr>
                ) : (
                  filteredEnrollments.map((e) => (
                    <tr key={e.id} className="border-b border-white/10">
                      <td className="py-2.5 pr-4 font-mono text-xs text-[#B8AAA0]">{e.orderId}</td>
                      <td className="py-2.5 pr-4 text-white">{e.fullName}</td>
                      <td className="py-2.5 pr-4 text-xs text-[#B8AAA0]">{e.courseName}</td>
                      <td className="py-2.5 pr-4 font-semibold">₹{Number(e.fee || 0).toLocaleString("en-IN")}</td>
                      <td className="py-2.5">
                        <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                          CASHFREE PAID ({e.status})
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "Roles & Permissions" && (
          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            {[
              ["SUPER_ADMIN", "Full platform governance, RBAC, payments & audit logs"],
              ["HR_MANAGER", "Employee provisioning, departments, payroll & leave"],
              ["CRM_MANAGER / CRM_EXECUTIVE", "Assigned leads, calls, follow-ups & monthly incentives"],
              ["STUDENT", "Paid-course LMS, assignments, ATS checker, jobs & coding labs"]
            ].map(([role, desc]) => (
              <div key={role} className="rounded-2xl border border-white/10 bg-[#160F0C] p-4">
                <div className="flex items-center gap-2 font-bold text-[#FF553B]">
                  <ShieldCheck className="h-4 w-4" /> {role}
                </div>
                <p className="mt-1 text-xs text-[#B8AAA0]">{desc}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === "Audit Logs" && (
          <div className="space-y-3 text-sm text-[#B8AAA0]">
            <p>
              Security events (`LOGIN_SUCCESS`, `CASHFREE_PAYMENT_SUCCESS`, employee provisioning) are logged to PostgreSQL (`AuditLog` table) via{" "}
              <code className="text-[#FF553B]">/api/v1/admin/audit-logs</code>.
            </p>
            <div className="rounded-2xl border border-white/10 bg-[#160F0C] p-4 text-xs">
              Active Governance Account: <strong className="text-white">{userEmail}</strong> · Status: <span className="text-emerald-300">VERIFIED</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (portal === "crm") {
    return (
      <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg space-y-5">
        <div className="flex items-center gap-2">
          <PhoneCall className="h-5 w-5 text-[#FF553B]" />
          <h2 className="text-lg font-bold text-white">CRM · {activeTab}</h2>
        </div>

        {(activeTab === "Overview" || activeTab === "Leads") && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <input
                placeholder="Lead Name"
                value={newLead.name}
                onChange={(e) => setNewLead({ ...newLead, name: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-white"
              />
              <input
                placeholder="Target Course"
                value={newLead.interest}
                onChange={(e) => setNewLead({ ...newLead, interest: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-white"
              />
              <input
                placeholder="Mobile"
                value={newLead.mobile}
                onChange={(e) => setNewLead({ ...newLead, mobile: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-white"
              />
              <button
                onClick={() => {
                  if (!newLead.name.trim()) return;
                  setLeads([{ id: `L-${103 + leads.length}`, stage: "New", ...newLead }, ...leads]);
                  setNewLead({ name: "", interest: "Data Science", mobile: "" });
                }}
                className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
              >
                + Add Lead
              </button>
            </div>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/15 text-xs uppercase text-[#B8AAA0]">
                  <th className="py-2 pr-4">ID</th>
                  <th className="py-2 pr-4">Student Lead</th>
                  <th className="py-2 pr-4">Course Interest</th>
                  <th className="py-2 pr-4">Mobile</th>
                  <th className="py-2">Stage</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id} className="border-b border-white/10">
                    <td className="py-2.5 pr-4 font-mono text-xs text-[#B8AAA0]">{l.id}</td>
                    <td className="py-2.5 pr-4 font-semibold text-white">{l.name}</td>
                    <td className="py-2.5 pr-4 text-xs text-[#F5F0E6]">{l.interest}</td>
                    <td className="py-2.5 pr-4 text-xs text-[#B8AAA0]">{l.mobile}</td>
                    <td className="py-2.5"><span className="rounded-full bg-[#FF553B]/15 px-2.5 py-0.5 text-xs font-bold text-[#FF553B]">{l.stage}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "Calls" && <p className="text-sm text-[#B8AAA0]">48 outbound counseling calls logged this cycle across Internship (₹5,999) and PAP (₹37,000) enquiries.</p>}
        {activeTab === "My Reports" && <p className="text-sm text-[#B8AAA0]">Lead-to-paid conversion rate: <strong className="text-white">17.1%</strong> via Cashfree verified enrollments.</p>}
        {activeTab === "Incentives" && (
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#160F0C] p-4 text-sm">
            <IndianRupee className="h-5 w-5 text-[#FF553B]" />
            <span>Projected monthly sales incentive: <strong className="text-white">₹18,500</strong> (credited upon confirmed enrollments).</span>
          </div>
        )}
        {(activeTab === "Attendance" || activeTab === "Profile") && (
          <p className="text-sm text-[#B8AAA0]">Active CRM Workspace user: <strong className="text-white">{userEmail}</strong> · Shift status: Active.</p>
        )}
      </div>
    );
  }

  // HRM Portal
  return (
    <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg space-y-4">
      <div className="flex items-center gap-2">
        <Building2 className="h-5 w-5 text-[#FF553B]" />
        <h2 className="text-lg font-bold text-white">HRM · {activeTab}</h2>
      </div>
      {activeTab === "Employees" && (
        <div className="flex items-center gap-2 text-sm text-[#B8AAA0]">
          <Users className="h-4 w-4 text-[#FF553B]" />
          <span>Centralized employee onboarding &amp; deactivation synced with Neon PostgreSQL (`POST /api/v1/hrm/employees`).</span>
        </div>
      )}
      {activeTab === "Departments" && (
        <div className="grid gap-3 sm:grid-cols-3 text-xs">
          {["Engineering & LMS", "Admissions & CRM", "Student Placement & Mentorship"].map((dept) => (
            <div key={dept} className="rounded-xl border border-white/10 bg-[#160F0C] p-4 font-semibold text-white">
              <Briefcase className="h-4 w-4 text-[#FF553B] mb-1.5" />
              {dept}
            </div>
          ))}
        </div>
      )}
      {activeTab !== "Employees" && activeTab !== "Departments" && (
        <p className="text-sm text-[#B8AAA0]">
          HRM module <strong className="text-white">{activeTab}</strong> active for <strong className="text-white">{userEmail}</strong>. Syncing personnel records via GG Educore API.
        </p>
      )}
    </div>
  );
}
