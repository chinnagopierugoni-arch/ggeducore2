"use client";

import { useCallback, useEffect, useState } from "react";
import { portalFetch } from "@/lib/api";

export default function HrmPortalViews({ activeTab }: { activeTab: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [kpis, setKpis] = useState<any>({});
  const [employees, setEmployees] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [payrolls, setPayrolls] = useState<any[]>([]);

  const [empForm, setEmpForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "Staff@123",
    departmentName: "Academics",
    designationTitle: "Senior Instructor",
    salaryMonthly: "45000",
    allowTeacher: true,
    allowCrm: false,
    allowHrm: false,
    qualification: "M.Tech Computer Science",
    experienceYears: "5",
    specialization: "Python Full Stack",
  });

  const [attForm, setAttForm] = useState({ employeeId: "", status: "PRESENT", notes: "" });
  const [leaveForm, setLeaveForm] = useState({
    employeeId: "",
    leaveType: "Casual Leave",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    reason: "",
  });
  const [payForm, setPayForm] = useState({
    employeeId: "",
    monthLabel: new Date().toISOString().slice(0, 7),
    allowances: "2000",
    deductions: "0",
    bonus: "0",
    markPaid: true,
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 5000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dash, empRes] = await Promise.all([
        portalFetch("hrm", "/hrm/dashboard"),
        portalFetch("hrm", "/hrm/employees"),
      ]);
      setKpis(dash.kpis || {});
      const list = empRes.employees || [];
      setEmployees(list);
      if (list.length > 0) {
        setAttForm((p) => ({ ...p, employeeId: p.employeeId || list[0].id }));
        setLeaveForm((p) => ({ ...p, employeeId: p.employeeId || list[0].id }));
        setPayForm((p) => ({ ...p, employeeId: p.employeeId || list[0].id }));
      }
      if (activeTab === "Attendance & Leave") {
        const [aRes, lRes] = await Promise.all([
          portalFetch("hrm", "/hrm/attendance"),
          portalFetch("hrm", "/hrm/leaves"),
        ]);
        setAttendance(aRes.records || []);
        setLeaves(lRes.leaves || []);
      }
      if (activeTab === "Payroll & Payslips") {
        const pRes = await portalFetch("hrm", "/hrm/payroll");
        setPayrolls(pRes.payrolls || []);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load HRM data");
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const res = await portalFetch("hrm", "/hrm/employees", {
        method: "POST",
        body: JSON.stringify({
          ...empForm,
          salaryMonthly: Number(empForm.salaryMonthly) || 30000,
          experienceYears: Number(empForm.experienceYears) || 2,
        }),
      });
      showToast(res.message || `Registered ${empForm.fullName}`);
      setEmpForm((p) => ({ ...p, fullName: "", email: "", phone: "" }));
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to register employee");
    }
  };

  const handleDeactivate = async (id: string) => {
    try {
      await portalFetch("hrm", `/hrm/employees/${id}/deactivate`, { method: "PATCH" });
      showToast("Employee deactivated & sessions revoked.");
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Deactivation failed");
    }
  };

  const handleRecordAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attForm.employeeId) return;
    try {
      await portalFetch("hrm", "/hrm/attendance", {
        method: "POST",
        body: JSON.stringify(attForm),
      });
      showToast("Staff attendance recorded.");
      setAttForm((p) => ({ ...p, notes: "" }));
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to record attendance");
    }
  };

  const handleCreateLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveForm.employeeId) return;
    try {
      await portalFetch("hrm", "/hrm/leaves", {
        method: "POST",
        body: JSON.stringify(leaveForm),
      });
      showToast("Leave request submitted.");
      setLeaveForm((p) => ({ ...p, reason: "" }));
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to submit leave request");
    }
  };

  const handleReviewLeave = async (leaveId: string, status: "APPROVED" | "REJECTED") => {
    try {
      await portalFetch("hrm", `/hrm/leaves/${leaveId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      showToast(`Leave ${status.toLowerCase()} & attendance synced.`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Leave review failed");
    }
  };

  const handleGeneratePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payForm.employeeId) return;
    try {
      await portalFetch("hrm", "/hrm/payroll/generate", {
        method: "POST",
        body: JSON.stringify({
          employeeId: payForm.employeeId,
          monthLabel: payForm.monthLabel,
          allowances: Number(payForm.allowances) || 0,
          deductions: Number(payForm.deductions) || 0,
          bonus: Number(payForm.bonus) || 0,
          markPaid: payForm.markPaid,
        }),
      });
      showToast(`Payroll processed for ${payForm.monthLabel}`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Payroll generation failed");
    }
  };

  if (loading && employees.length === 0) {
    return (
      <div className="rounded-2xl border border-white/15 bg-[#24150F] p-8 text-sm text-[#B8AAA0]">
        Loading HRM Portal...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-[#FF553B]/50 bg-[#FF553B]/15 px-4 py-3 text-sm text-[#FFB4A8]">
          {error}
        </div>
      )}

      {/* OVERVIEW */}
      {activeTab === "Overview" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Total Employees", kpis.totalEmployees],
            ["Active Staff", kpis.activeEmployees],
            ["Registered Teachers", kpis.totalTeachers],
            ["Present Today", kpis.presentToday],
            ["Absent Today", kpis.absentToday],
            ["On Approved Leave", kpis.onLeave],
            ["Pending Leave Approvals", kpis.pendingLeaves],
            ["Pending Payrolls", kpis.payrollPending],
          ].map(([label, val]) => (
            <div
              key={String(label)}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-5"
            >
              <div className="text-xs uppercase tracking-wider text-[#B8AAA0]">{label}</div>
              <div className="mt-2 text-2xl font-bold text-[#F5F0E6]">{val ?? 0}</div>
            </div>
          ))}
        </div>
      )}

      {/* EMPLOYEES & TEACHERS */}
      {activeTab === "Employees & Teachers" && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateEmployee}
            className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4"
          >
            <div>
              <h3 className="text-lg font-bold text-[#F5F0E6]">
                Register Employee / Faculty Teacher
              </h3>
              <p className="text-xs text-[#B8AAA0]">
                When Teacher role is checked, HRM creates the TeacherProfile awaiting Admin course/batch approval before publishing assignments.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                required
                placeholder="Full Name"
                value={empForm.fullName}
                onChange={(e) => setEmpForm((p) => ({ ...p, fullName: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                required
                type="email"
                placeholder="Work Email"
                value={empForm.email}
                onChange={(e) => setEmpForm((p) => ({ ...p, email: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Phone"
                value={empForm.phone}
                onChange={(e) => setEmpForm((p) => ({ ...p, phone: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                required
                placeholder="Initial Password"
                value={empForm.password}
                onChange={(e) => setEmpForm((p) => ({ ...p, password: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Department"
                value={empForm.departmentName}
                onChange={(e) => setEmpForm((p) => ({ ...p, departmentName: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Designation"
                value={empForm.designationTitle}
                onChange={(e) => setEmpForm((p) => ({ ...p, designationTitle: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                type="number"
                placeholder="Monthly Salary (INR)"
                value={empForm.salaryMonthly}
                onChange={(e) => setEmpForm((p) => ({ ...p, salaryMonthly: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Specialization (if Teacher)"
                value={empForm.specialization}
                onChange={(e) => setEmpForm((p) => ({ ...p, specialization: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs text-[#F5F0E6]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={empForm.allowTeacher}
                  onChange={(e) => setEmpForm((p) => ({ ...p, allowTeacher: e.target.checked }))}
                />
                Faculty Teacher Portal
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={empForm.allowCrm}
                  onChange={(e) => setEmpForm((p) => ({ ...p, allowCrm: e.target.checked }))}
                />
                CRM Portal Access
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={empForm.allowHrm}
                  onChange={(e) => setEmpForm((p) => ({ ...p, allowHrm: e.target.checked }))}
                />
                HRM Portal Access
              </label>
              <button
                type="submit"
                className="ml-auto rounded-xl bg-[#FF553B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
              >
                Register Employee
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              Employee &amp; Faculty Directory ({employees.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                  <tr>
                    <th className="py-2 pr-3">Code</th>
                    <th className="py-2 pr-3">Employee</th>
                    <th className="py-2 pr-3">Department &amp; Role</th>
                    <th className="py-2 pr-3">Salary</th>
                    <th className="py-2 pr-3">Teacher Approval</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {employees.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 pr-3 font-mono text-[#FF553B]">{e.employeeCode}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#F5F0E6]">{e.user?.fullName}</div>
                        <div className="text-[#B8AAA0]">{e.user?.email}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[#B8AAA0]">
                        {e.department?.name} · {e.designation?.title}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#F5F0E6]">
                        ₹{Number(e.salaryMonthly || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-3">
                        {e.teacherProfile ? (
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              e.teacherProfile.approvedByAdmin
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-amber-500/20 text-amber-300"
                            }`}
                          >
                            {e.teacherProfile.approvedByAdmin
                              ? "Admin Approved"
                              : "Pending Admin Batch"}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-2.5">
                        {e.user?.status === "ACTIVE" ? (
                          <button
                            onClick={() => handleDeactivate(e.id)}
                            className="rounded-lg bg-red-500/20 px-2.5 py-1 text-red-300"
                          >
                            Deactivate
                          </button>
                        ) : (
                          <span className="text-[#B8AAA0]">{e.user?.status}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ATTENDANCE & LEAVE */}
      {activeTab === "Attendance & Leave" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleRecordAttendance}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-lg font-bold text-[#F5F0E6]">Mark Staff Attendance</h3>
              <select
                value={attForm.employeeId}
                onChange={(e) => setAttForm((p) => ({ ...p, employeeId: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.user?.fullName} ({e.employeeCode})
                  </option>
                ))}
              </select>
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={attForm.status}
                  onChange={(e) => setAttForm((p) => ({ ...p, status: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                >
                  {["PRESENT", "ABSENT", "LATE", "HALF_DAY", "WFH", "ON_LEAVE"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Check-in notes"
                  value={attForm.notes}
                  onChange={(e) => setAttForm((p) => ({ ...p, notes: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white"
              >
                Record Attendance
              </button>
            </form>

            <form
              onSubmit={handleCreateLeave}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-lg font-bold text-[#F5F0E6]">Log Employee Leave Request</h3>
              <select
                value={leaveForm.employeeId}
                onChange={(e) => setLeaveForm((p) => ({ ...p, employeeId: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.user?.fullName} ({e.employeeCode})
                  </option>
                ))}
              </select>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  value={leaveForm.leaveType}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, leaveType: e.target.value }))}
                  placeholder="Leave Type"
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  type="date"
                  value={leaveForm.startDate}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, startDate: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  type="date"
                  value={leaveForm.endDate}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, endDate: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
              </div>
              <input
                required
                placeholder="Reason for leave"
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm((p) => ({ ...p, reason: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white"
              >
                Submit Leave Request
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              Leave Requests ({leaves.length}) &amp; Attendance ({attendance.length})
            </h3>
            <div className="space-y-2">
              {leaves.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#160F0C] px-4 py-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#F5F0E6]">
                      {l.employee?.user?.fullName}
                    </span>{" "}
                    — {l.leaveType} ({new Date(l.startDate).toLocaleDateString()}) · {l.reason}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#FF553B]">{l.status}</span>
                    {l.status === "PENDING" && (
                      <>
                        <button
                          onClick={() => handleReviewLeave(l.id, "APPROVED")}
                          className="rounded-lg bg-emerald-600/30 px-2.5 py-1 text-emerald-200"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleReviewLeave(l.id, "REJECTED")}
                          className="rounded-lg bg-red-600/30 px-2.5 py-1 text-red-200"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PAYROLL & PAYSLIPS */}
      {activeTab === "Payroll & Payslips" && (
        <div className="space-y-6">
          <form
            onSubmit={handleGeneratePayroll}
            className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#F5F0E6]">Process Monthly Payroll</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <select
                value={payForm.employeeId}
                onChange={(e) => setPayForm((p) => ({ ...p, employeeId: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.user?.fullName} (₹{e.salaryMonthly})
                  </option>
                ))}
              </select>
              <input
                value={payForm.monthLabel}
                onChange={(e) => setPayForm((p) => ({ ...p, monthLabel: e.target.value }))}
                placeholder="YYYY-MM"
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                type="number"
                value={payForm.allowances}
                onChange={(e) => setPayForm((p) => ({ ...p, allowances: e.target.value }))}
                placeholder="Allowances"
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                type="number"
                value={payForm.bonus}
                onChange={(e) => setPayForm((p) => ({ ...p, bonus: e.target.value }))}
                placeholder="Bonus"
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
              >
                Generate &amp; Pay
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              Payroll Ledger ({payrolls.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                  <tr>
                    <th className="py-2 pr-3">Month</th>
                    <th className="py-2 pr-3">Employee</th>
                    <th className="py-2 pr-3">Basic + Extras</th>
                    <th className="py-2 pr-3">Net Pay</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {payrolls.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-mono text-[#FF553B]">{p.monthLabel}</td>
                      <td className="py-2.5 pr-3 font-semibold text-[#F5F0E6]">
                        {p.employee?.user?.fullName}
                      </td>
                      <td className="py-2.5 pr-3 text-[#B8AAA0]">
                        ₹{p.basicSalary} + ₹{p.allowances + p.bonus} - ₹{p.deductions}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-[#F5F0E6]">
                        ₹{Number(p.netPay || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5">
                        <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-semibold text-emerald-300">
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
