"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { portalFetch } from "@/lib/api";
import { broadcastLocalSync, useRealtimeSync } from "@/lib/realtime";

export default function HrmPortalViews({
  activeTab,
  userProfile,
}: {
  activeTab: string;
  userProfile?: any;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [kpis, setKpis] = useState<any>({});
  const [employees, setEmployees] = useState<any[]>([]);
  const [teachersHistory, setTeachersHistory] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [payrolls, setPayrolls] = useState<any[]>([]);

  const isSuperAdmin = Boolean(
    userProfile?.roles?.some((r: string) =>
      ["SUPER_ADMIN", "INSTITUTION_ADMIN"].includes(r)
    )
  );

  const [empForm, setEmpForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "Staff@123",
    departmentName: "Academics",
    designationTitle: "Instructor",
    employmentType: "FULL_TIME",
    joiningDate: new Date().toISOString().slice(0, 10),
    salaryMonthly: "45000",
    address: "",
    photoUrl: "",
    bankAccountMasked: "",
    ifscCode: "",
    documentsNote: "",
    allowTeacher: true,
    allowCrm: false,
    allowHrm: false,
    qualification: "M.Tech Computer Science",
    experienceYears: "5",
    specialization: "Python Full Stack",
  });

  const [editEmp, setEditEmp] = useState<any>(null);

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
    setTimeout(() => setToast(""), 5500);
  };

  const loadedKeysRef = useRef<Set<string>>(new Set());

  const loadAll = useCallback(async (force = false) => {
    const cache = loadedKeysRef.current;
    if (force) cache.clear();
    if (!force && cache.has("core") && cache.has(activeTab)) {
      setLoading(false);
      return;
    }

    if (!cache.has("core")) setLoading(true);
    setError("");
    try {
      if (force || !cache.has("core")) {
        const [dash, empRes, tchRes] = await Promise.all([
          portalFetch("hrm", "/hrm/dashboard"),
          portalFetch("hrm", "/hrm/employees"),
          portalFetch("hrm", "/hrm/teachers"),
        ]);
        setKpis(dash.kpis || {});
        const list = empRes.employees || [];
        setEmployees(list);
        setTeachersHistory(tchRes.teachers || []);
        if (list.length > 0) {
          setAttForm((p) => ({ ...p, employeeId: p.employeeId || list[0].id }));
          setLeaveForm((p) => ({ ...p, employeeId: p.employeeId || list[0].id }));
          setPayForm((p) => ({ ...p, employeeId: p.employeeId || list[0].id }));
        }
        cache.add("core");
      }
      if (activeTab === "Attendance & Leave" && (force || !cache.has("Attendance & Leave"))) {
        const [aRes, lRes] = await Promise.all([
          portalFetch("hrm", "/hrm/attendance"),
          portalFetch("hrm", "/hrm/leaves"),
        ]);
        setAttendance(aRes.records || []);
        setLeaves(lRes.leaves || []);
        cache.add("Attendance & Leave");
      }
      if (activeTab === "Payroll & Payslips" && (force || !cache.has("Payroll & Payslips"))) {
        const pRes = await portalFetch("hrm", "/hrm/payroll");
        setPayrolls(pRes.payrolls || []);
        cache.add("Payroll & Payslips");
      }
      cache.add(activeTab);
    } catch (err: any) {
      setError(err?.message || "Failed to load HRM data");
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  useRealtimeSync("hrm", ["teacher", "user"], () => {
    void loadAll(true);
  });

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
          allowCrm: isSuperAdmin ? empForm.allowCrm : false,
          allowHrm: isSuperAdmin ? empForm.allowHrm : false,
        }),
      });
      showToast(
        res.message ||
          `Registered ${empForm.fullName} (Code: ${res.teacherProfile?.teacherCode || res.employee?.employeeCode})`
      );
      setEmpForm((p) => ({
        ...p,
        fullName: "",
        email: "",
        phone: "",
        address: "",
        bankAccountMasked: "",
        ifscCode: "",
        documentsNote: "",
      }));
      broadcastLocalSync("teacher");
      broadcastLocalSync("user");
      await loadAll(true);
    } catch (err: any) {
      setError(err?.message || "Failed to register employee");
    }
  };

  const handleSaveEditEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editEmp) return;
    try {
      await portalFetch("hrm", `/hrm/employees/${editEmp.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          fullName: editEmp.fullName,
          phone: editEmp.phone,
          address: editEmp.address,
          salaryMonthly: Number(editEmp.salaryMonthly) || 0,
          qualification: editEmp.qualification,
          specialization: editEmp.specialization,
          documentsNote: editEmp.documentsNote,
        }),
      });
      showToast(`Updated profile for ${editEmp.fullName}`);
      setEditEmp(null);
      broadcastLocalSync("teacher");
      await loadAll(true);
    } catch (err: any) {
      setError(err?.message || "Profile update failed");
    }
  };

  const handleDeactivate = async (id: string) => {
    try {
      await portalFetch("hrm", `/hrm/employees/${id}/deactivate`, { method: "PATCH" });
      showToast("Employee deactivated & sessions revoked.");
      broadcastLocalSync("teacher");
      broadcastLocalSync("user");
      await loadAll(true);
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
      await loadAll(true);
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
      await loadAll(true);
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
      await loadAll(true);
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
      await loadAll(true);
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
                Add Teacher / Register Employee (HRM Lifecycle)
              </h3>
              <p className="text-xs text-[#B8AAA0]">
                Account Hierarchy: Super Admin creates HRM &amp; CRM accounts. HRM registers Teachers (`TCH-...`) and staff (`EMP-...`), emails activation tokens, and requires Academic Admin to allocate monthly batches before teaching access begins.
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
                placeholder="Mobile Number"
                value={empForm.phone}
                onChange={(e) => setEmpForm((p) => ({ ...p, phone: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                required
                placeholder="Temporary Password"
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
                placeholder="Qualification (e.g., M.Tech)"
                value={empForm.qualification}
                onChange={(e) => setEmpForm((p) => ({ ...p, qualification: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Subject Expertise (Specialization)"
                value={empForm.specialization}
                onChange={(e) => setEmpForm((p) => ({ ...p, specialization: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                type="number"
                placeholder="Years of Experience"
                value={empForm.experienceYears}
                onChange={(e) => setEmpForm((p) => ({ ...p, experienceYears: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                type="date"
                title="Joining Date"
                value={empForm.joiningDate}
                onChange={(e) => setEmpForm((p) => ({ ...p, joiningDate: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <select
                value={empForm.employmentType}
                onChange={(e) => setEmpForm((p) => ({ ...p, employmentType: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="FULL_TIME">Full-Time</option>
                <option value="PART_TIME">Part-Time</option>
                <option value="CONTRACT">Contract Faculty</option>
              </select>
              <input
                type="number"
                placeholder="Monthly Salary (INR)"
                value={empForm.salaryMonthly}
                onChange={(e) => setEmpForm((p) => ({ ...p, salaryMonthly: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Bank Account (Masked e.g., XXXX-4589)"
                value={empForm.bankAccountMasked}
                onChange={(e) => setEmpForm((p) => ({ ...p, bankAccountMasked: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="IFSC Code"
                value={empForm.ifscCode}
                onChange={(e) => setEmpForm((p) => ({ ...p, ifscCode: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Address"
                value={empForm.address}
                onChange={(e) => setEmpForm((p) => ({ ...p, address: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Supporting Docs Note / Photo URL"
                value={empForm.documentsNote}
                onChange={(e) => setEmpForm((p) => ({ ...p, documentsNote: e.target.value }))}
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
                Create Faculty Teacher Profile (Teacher ID + Login)
              </label>
              {isSuperAdmin && (
                <>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={empForm.allowCrm}
                      onChange={(e) => setEmpForm((p) => ({ ...p, allowCrm: e.target.checked }))}
                    />
                    CRM Access (Super Admin Only)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={empForm.allowHrm}
                      onChange={(e) => setEmpForm((p) => ({ ...p, allowHrm: e.target.checked }))}
                    />
                    HRM Access (Super Admin Only)
                  </label>
                </>
              )}
              <button
                type="submit"
                className="ml-auto rounded-xl bg-[#FF553B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
              >
                Register &amp; Send Activation
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              Teacher Account History &amp; Read-Only Batch Allocations ({teachersHistory.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                  <tr>
                    <th className="py-2 pr-3">Teacher ID</th>
                    <th className="py-2 pr-3">Teacher Details</th>
                    <th className="py-2 pr-3">Qualification &amp; Expertise</th>
                    <th className="py-2 pr-3">Assigned Batches (Read-Only)</th>
                    <th className="py-2">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {teachersHistory.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-3 font-mono text-[#FF553B]">{t.teacherCode}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#F5F0E6]">{t.user?.fullName}</div>
                        <div className="text-[#B8AAA0]">{t.user?.email}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[#B8AAA0]">
                        {t.qualification} · {t.specialization} ({t.experienceYears} yrs)
                      </td>
                      <td className="py-2.5 pr-3 text-[#F5F0E6]">
                        {t.allocations?.length > 0
                          ? t.allocations
                              .map((a: any) => `${a.course?.title} (${a.batch?.name})`)
                              .join(", ")
                          : "Awaiting Admin Allocation"}
                      </td>
                      <td className="py-2.5 text-[#B8AAA0]">
                        {new Date(t.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              Employee Directory ({employees.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                  <tr>
                    <th className="py-2 pr-3">Code</th>
                    <th className="py-2 pr-3">Employee</th>
                    <th className="py-2 pr-3">Department &amp; Type</th>
                    <th className="py-2 pr-3">Salary / Bank</th>
                    <th className="py-2 pr-3">Teacher Approval</th>
                    <th className="py-2">Actions</th>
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
                        {e.department?.name} · {e.designation?.title} ({e.employmentType})
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#F5F0E6]">
                        ₹{Number(e.salaryMonthly || 0).toLocaleString("en-IN")}
                        {e.bankAccountMasked && (
                          <div className="text-[10px] font-normal text-[#B8AAA0]">
                            Bank: {e.bankAccountMasked} {e.ifscCode ? `(${e.ifscCode})` : ""}
                          </div>
                        )}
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
                      <td className="py-2.5 flex gap-2">
                        <button
                          onClick={() =>
                            setEditEmp({
                              id: e.id,
                              fullName: e.user?.fullName || "",
                              phone: e.user?.phone || "",
                              address: e.address || "",
                              salaryMonthly: String(e.salaryMonthly || 0),
                              qualification: e.teacherProfile?.qualification || "",
                              specialization: e.teacherProfile?.specialization || "",
                              documentsNote: e.documentsNote || "",
                            })
                          }
                          className="rounded-lg border border-white/15 px-2.5 py-1 text-[#F5F0E6]"
                        >
                          Edit
                        </button>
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

          {editEmp && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <form
                onSubmit={handleSaveEditEmployee}
                className="w-full max-w-md space-y-3 rounded-2xl border border-white/15 bg-[#24150F] p-6"
              >
                <h4 className="text-base font-bold text-[#F5F0E6]">
                  Edit Employee / Teacher Profile
                </h4>
                <input
                  value={editEmp.fullName}
                  onChange={(e) => setEditEmp((p: any) => ({ ...p, fullName: e.target.value }))}
                  placeholder="Full Name"
                  className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  value={editEmp.phone}
                  onChange={(e) => setEditEmp((p: any) => ({ ...p, phone: e.target.value }))}
                  placeholder="Phone"
                  className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  value={editEmp.salaryMonthly}
                  type="number"
                  onChange={(e) => setEditEmp((p: any) => ({ ...p, salaryMonthly: e.target.value }))}
                  placeholder="Monthly Salary"
                  className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  value={editEmp.qualification}
                  onChange={(e) => setEditEmp((p: any) => ({ ...p, qualification: e.target.value }))}
                  placeholder="Qualification"
                  className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  value={editEmp.specialization}
                  onChange={(e) => setEditEmp((p: any) => ({ ...p, specialization: e.target.value }))}
                  placeholder="Specialization"
                  className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  value={editEmp.documentsNote}
                  onChange={(e) => setEditEmp((p: any) => ({ ...p, documentsNote: e.target.value }))}
                  placeholder="Documents / Notes"
                  className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditEmp(null)}
                    className="rounded-xl border border-white/20 px-4 py-2 text-xs text-[#F5F0E6]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          )}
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
