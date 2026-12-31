"use client";

import { useCallback, useEffect, useState } from "react";
import { portalFetch, triggerDataDownload } from "@/lib/api";

export default function AdminPortalViews({
  activeTab,
  enrollments: firestoreEnrollments,
}: {
  activeTab: string;
  enrollments: any[];
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [roleFilter, setRoleFilter] = useState("");
  const [loginHistoryModal, setLoginHistoryModal] = useState<{
    email: string;
    logs: any[];
  } | null>(null);

  const [courses, setCourses] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Monthly Batch Scheduler Preview
  const [intakeMonth, setIntakeMonth] = useState(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  });
  const [intakeDay, setIntakeDay] = useState("5");
  const [monthlyPreview, setMonthlyPreview] = useState<any>(null);

  // Forms state
  const [newUser, setNewUser] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "Staff@123",
    role: "HR_MANAGER",
    departmentName: "Human Resources",
    designationTitle: "HR Manager",
    salaryMonthly: "45000",
    canApproveAdmissions: false,
    requirePasswordChange: true,
  });

  const [newCourse, setNewCourse] = useState({
    title: "",
    duration: "6 Months",
    durationMonths: "6",
    feeInRupees: "5999",
    enableMonthlyIntake: true,
    intakeCapacity: "50",
    defaultMode: "ONLINE",
    defaultSchedule: "Morning · 9:00 AM – 11:00 AM",
    description: "",
  });

  const [newBatch, setNewBatch] = useState({
    courseId: "",
    name: "",
    schedule: "Morning · 9:00 AM – 11:00 AM",
    mode: "ONLINE",
    capacity: "50",
    startDate: "",
  });

  const [enrollForm, setEnrollForm] = useState({ batchId: "", studentId: "" });
  const [transferForm, setTransferForm] = useState({ enrollmentId: "", targetBatchId: "" });

  const [allocForm, setAllocForm] = useState({
    teacherId: "",
    batchId: "",
    subjectModule: "",
    designation: "PRIMARY",
    startDate: "",
    endDate: "",
    timetableNote: "Mon–Fri · 9:00 AM – 11:00 AM",
  });

  const [timetableForm, setTimetableForm] = useState({
    batchId: "",
    dayOfWeek: "Mon, Wed, Fri",
    startTime: "09:00 AM",
    endTime: "11:00 AM",
    topic: "Core Module Session",
    mode: "ONLINE",
  });

  // Assignment Monitor Filters
  const [monCourseId, setMonCourseId] = useState("");
  const [monBatchId, setMonBatchId] = useState("");
  const [expandedAssignId, setExpandedAssignId] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 5500);
  };

  const loadMonthlyPreview = useCallback(async () => {
    try {
      const prev = await portalFetch(
        "admin",
        `/admin/batches/monthly-preview?month=${encodeURIComponent(intakeMonth)}&day=${encodeURIComponent(intakeDay)}`
      );
      setMonthlyPreview(prev);
    } catch {
      // optional
    }
  }, [intakeMonth, intakeDay]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ov, crs, bts] = await Promise.all([
        portalFetch("admin", "/admin/overview"),
        portalFetch("admin", "/admin/courses"),
        portalFetch("admin", "/admin/batches"),
      ]);
      setOverview(ov);
      const cList = crs.courses || [];
      const bList = bts.batches || [];
      setCourses(cList);
      setBatches(bList);
      if (cList.length > 0) setNewBatch((p) => ({ ...p, courseId: p.courseId || cList[0].id }));
      if (bList.length > 0) {
        setEnrollForm((p) => ({ ...p, batchId: p.batchId || bList[0].id }));
        setAllocForm((p) => ({ ...p, batchId: p.batchId || bList[0].id }));
        setTimetableForm((p) => ({ ...p, batchId: p.batchId || bList[0].id }));
      }

      if (activeTab === "Users & Roles" || activeTab === "Courses & Monthly Intake") {
        const uRes = await portalFetch(
          "admin",
          roleFilter ? `/admin/users?role=${encodeURIComponent(roleFilter)}` : "/admin/users"
        );
        const uList = uRes.users || [];
        setUsers(uList);
        const firstStu = uList.find((u: any) => u.student);
        if (firstStu?.student) {
          setEnrollForm((p) => ({ ...p, studentId: p.studentId || firstStu.student.id }));
        }
      }
      if (activeTab === "Courses & Monthly Intake") {
        await loadMonthlyPreview();
      }
      if (activeTab === "Teacher Allocations" || activeTab === "Admissions Queue") {
        const [taRes, admRes] = await Promise.all([
          portalFetch("admin", "/admin/teacher-allocations"),
          portalFetch("admin", "/admin/admissions"),
        ]);
        setTeachers(taRes.teachers || []);
        setAllocations(taRes.allocations || []);
        setAdmissions(admRes.admissions || []);
        if (taRes.teachers?.length) {
          const activeT = taRes.teachers.find((t: any) => t.user?.status === "ACTIVE") || taRes.teachers[0];
          setAllocForm((p) => ({ ...p, teacherId: p.teacherId || activeT.id }));
        }
      }
      if (activeTab === "Assignment Monitor") {
        const qs = new URLSearchParams();
        if (monCourseId) qs.set("courseId", monCourseId);
        if (monBatchId) qs.set("batchId", monBatchId);
        const aRes = await portalFetch(
          "admin",
          `/admin/assignments${qs.toString() ? `?${qs.toString()}` : ""}`
        );
        const aList = aRes.assignments || [];
        setAssignments(aList);
        if (aList.length && !expandedAssignId) setExpandedAssignId(aList[0].id);
      }
      if (activeTab === "Payments & Audit Logs") {
        const [finRes, logRes] = await Promise.all([
          portalFetch("admin", "/admin/finance"),
          portalFetch("admin", "/admin/audit-logs"),
        ]);
        setPayments(finRes.payments || []);
        setAuditLogs(logRes.logs || []);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load Admin data");
    } finally {
      setLoading(false);
    }
  }, [activeTab, roleFilter, monCourseId, monBatchId, expandedAssignId, loadMonthlyPreview]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const res = await portalFetch("admin", "/admin/users", {
        method: "POST",
        body: JSON.stringify({
          ...newUser,
          salaryMonthly: Number(newUser.salaryMonthly) || 0,
        }),
      });
      showToast(
        `Created ${newUser.role}: ${newUser.email} (Login ID: ${res.user?.accountCode})`
      );
      setNewUser((p) => ({ ...p, fullName: "", email: "", phone: "" }));
      await loadData();
    } catch (err: any) {
      setError(err?.message || "User creation failed");
    }
  };

  const handleUpdateUserStatus = async (userId: string, status: string) => {
    try {
      await portalFetch("admin", `/admin/users/${userId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      showToast(`Updated account status to ${status}`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to update user");
    }
  };

  const handleRevokeSessions = async (userId: string) => {
    try {
      await portalFetch("admin", `/admin/users/${userId}/revoke-sessions`, {
        method: "POST",
      });
      showToast("All active sessions revoked.");
    } catch (err: any) {
      setError(err?.message || "Failed to revoke sessions");
    }
  };

  const handleViewLoginHistory = async (userId: string, email: string) => {
    try {
      const res = await portalFetch("admin", `/admin/users/${userId}/logins`);
      setLoginHistoryModal({ email, logs: res.logs || [] });
    } catch (err: any) {
      setError(err?.message || "Failed to load login history");
    }
  };

  const handleToggleCrmApprovalPerm = async (employeeId: string, currentVal: boolean) => {
    try {
      await portalFetch("admin", `/admin/employees/${employeeId}/permissions`, {
        method: "PATCH",
        body: JSON.stringify({ canApproveAdmissions: !currentVal }),
      });
      showToast(`CRM Admission Approval Permission ${!currentVal ? "GRANTED" : "REVOKED"}`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to update CRM permission");
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await portalFetch("admin", "/admin/courses", {
        method: "POST",
        body: JSON.stringify({
          title: newCourse.title,
          duration: newCourse.duration,
          durationMonths: Number(newCourse.durationMonths) || 3,
          feeInRupees: Number(newCourse.feeInRupees) || 5999,
          enableMonthlyIntake: newCourse.enableMonthlyIntake,
          intakeCapacity: Number(newCourse.intakeCapacity) || 50,
          defaultMode: newCourse.defaultMode,
          defaultSchedule: newCourse.defaultSchedule,
          description: newCourse.description,
        }),
      });
      showToast(`Created course ${newCourse.title}`);
      setNewCourse((p) => ({ ...p, title: "", description: "" }));
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to create course");
    }
  };

  const handleToggleMonthlyIntake = async (courseId: string, current: boolean) => {
    try {
      await portalFetch("admin", `/admin/courses/${courseId}`, {
        method: "PATCH",
        body: JSON.stringify({ enableMonthlyIntake: !current }),
      });
      showToast(`5th-of-Month Auto-Intake ${!current ? "Enabled" : "Disabled"}`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to update course setting");
    }
  };

  const handleGenerateMonthlyBatches = async () => {
    try {
      const res = await portalFetch("admin", "/admin/batches/generate-monthly", {
        method: "POST",
        body: JSON.stringify({
          monthLabel: intakeMonth,
          dayOverride: Number(intakeDay) || 5,
        }),
      });
      showToast(
        `Monthly intake (${res.monthLabel}): ${res.createdCount} batch(es) created, ${res.skippedCount} already existed.`
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Monthly batch generation failed");
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await portalFetch("admin", "/admin/batches", {
        method: "POST",
        body: JSON.stringify({
          courseId: newBatch.courseId,
          name: newBatch.name,
          schedule: newBatch.schedule,
          capacity: Number(newBatch.capacity) || 50,
          startDate: newBatch.startDate || undefined,
        }),
      });
      showToast(`Created batch ${newBatch.name}`);
      setNewBatch((p) => ({ ...p, name: "" }));
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to create batch");
    }
  };

  const handleBatchStatusUpdate = async (batchId: string, status: string, isPaused: boolean) => {
    try {
      await portalFetch("admin", `/admin/batches/${batchId}`, {
        method: "PATCH",
        body: JSON.stringify({ status, isPaused }),
      });
      showToast(`Batch updated to ${status}`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to update batch");
    }
  };

  const handleAddTimetableSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timetableForm.batchId) return;
    try {
      await portalFetch("admin", `/admin/batches/${timetableForm.batchId}/timetable`, {
        method: "POST",
        body: JSON.stringify(timetableForm),
      });
      showToast("Timetable slot added cleanly.");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to add timetable slot");
    }
  };

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollForm.batchId || !enrollForm.studentId) return;
    try {
      await portalFetch("admin", `/admin/batches/${enrollForm.batchId}/enroll`, {
        method: "POST",
        body: JSON.stringify({ studentIds: [enrollForm.studentId] }),
      });
      showToast("Enrolled student into batch & synced active assignments.");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Batch enrollment failed");
    }
  };

  const handleTransferStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferForm.enrollmentId || !transferForm.targetBatchId) return;
    try {
      await portalFetch("admin", "/admin/batches/transfer-student", {
        method: "POST",
        body: JSON.stringify(transferForm),
      });
      showToast("Transferred student to new batch (historical submissions preserved).");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Transfer failed");
    }
  };

  const handleAllocateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocForm.teacherId || !allocForm.batchId) return;
    try {
      await portalFetch("admin", "/admin/teacher-allocations", {
        method: "POST",
        body: JSON.stringify({
          ...allocForm,
          startDate: allocForm.startDate || undefined,
          endDate: allocForm.endDate || undefined,
          approved: true,
        }),
      });
      showToast("Teacher allocated and approved for batch with timetable.");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Allocation failed");
    }
  };

  const handleApproveAllocation = async (allocId: string) => {
    try {
      await portalFetch("admin", `/admin/teacher-allocations/${allocId}/approve`, {
        method: "PATCH",
      });
      showToast("Teacher batch allocation approved.");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Approval failed");
    }
  };

  const handleApproveAdmission = async (admId: string, batchId?: string) => {
    try {
      const res = await portalFetch("admin", `/admin/admissions/${admId}/approve`, {
        method: "POST",
        body: JSON.stringify({ batchId: batchId || undefined }),
      });
      showToast(
        `Admission approved! Student ID ${res.student?.studentCode} (${res.student?.email}) activated.`
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Admission approval failed");
    }
  };

  const handleDownloadSubmissionFile = async (submissionId: string) => {
    try {
      const file = await portalFetch("admin", `/files/submission/${submissionId}`);
      triggerDataDownload(file.fileName || "submission.txt", file.data, file.mime);
    } catch (err: any) {
      setError(err?.message || "File download failed");
    }
  };

  const handleExportCsv = async (type: "assignments" | "students") => {
    try {
      const csvText = await portalFetch("admin", `/admin/reports/export?type=${type}`);
      triggerDataDownload(`gg-educore-${type}-report.csv`, csvText, "text/csv");
    } catch (err: any) {
      setError(err?.message || "CSV export failed");
    }
  };

  if (loading && !overview) {
    return (
      <div className="rounded-2xl border border-white/15 bg-[#24150F] p-8 text-sm text-[#B8AAA0]">
        Loading Super Admin Control Center...
      </div>
    );
  }

  const stats = overview?.stats || {};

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
      {activeTab === "Overview" && overview && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {[
              ["Total Students", stats.totalStudents],
              ["Active Enrollments", stats.activeStudents],
              ["Total Teachers", stats.totalTeachers],
              ["Unallocated Teachers", stats.unallocatedTeachers],
              ["Total Employees", stats.totalEmployees],
              ["Active Courses", stats.totalCourses],
              ["Active Batches", stats.activeBatches],
              ["Upcoming (5th) Batches", stats.upcomingBatches],
              ["Pending Admissions", stats.pendingAdmissions],
              ["Published Assignments", stats.activeAssignments],
              ["Pending Submissions", stats.pendingSubmissions],
              ["Today Attendance", stats.todayAttendance],
              ["Collected Revenue", `₹${Math.round((stats.totalRevenuePaise || 0) / 100).toLocaleString("en-IN")}`],
              ["Pending Fees", `₹${Math.round((stats.pendingFeesPaise || 0) / 100).toLocaleString("en-IN")}`],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-2xl border border-white/15 bg-[#24150F] p-4"
              >
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#B8AAA0]">
                  {label}
                </div>
                <div className="mt-2 text-2xl font-bold text-[#F5F0E6]">{val ?? 0}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
              <h3 className="text-lg font-bold text-[#F5F0E6]">
                Course-Wise Student Distribution
              </h3>
              <div className="mt-4 space-y-3">
                {(overview.courseDistribution || []).map((c: any) => {
                  const maxCount = Math.max(
                    1,
                    ...(overview.courseDistribution || []).map((x: any) => x.activeStudents)
                  );
                  const pct = Math.round((c.activeStudents / maxCount) * 100);
                  return (
                    <div key={c.id} className="space-y-1 text-xs">
                      <div className="flex justify-between text-[#F5F0E6]">
                        <span className="font-semibold">
                          {c.title} <span className="text-[#B8AAA0]">({c.batchesCount} batches)</span>
                        </span>
                        <span className="text-[#FF553B] font-bold">
                          {c.activeStudents} students
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#160F0C] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#FF553B]"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
              <h3 className="text-lg font-bold text-[#F5F0E6]">
                Recent System Audit Logs
              </h3>
              <div className="mt-4 space-y-2 max-h-72 overflow-y-auto pr-1">
                {(overview.recentAuditLogs || []).map((log: any) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-[#160F0C] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#FF553B]">{log.action}</span>
                      <div className="text-[#B8AAA0]">
                        {log.user?.email || "System"} · Portal: {log.portal}
                      </div>
                    </div>
                    <span className="text-[11px] text-[#B8AAA0]">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* USERS & ROLES */}
      {activeTab === "Users & Roles" && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateUser}
            className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4"
          >
            <div>
              <h3 className="text-lg font-bold text-[#F5F0E6]">
                Provision HRM / CRM / Admin Credentials (Super Admin Hierarchy)
              </h3>
              <p className="text-xs text-[#B8AAA0]">
                Generates a unique Account ID (e.g., HRM- / CRM- / ADM-), activation token, and temporary password email.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <input
                required
                placeholder="Full Name"
                value={newUser.fullName}
                onChange={(e) => setNewUser((p) => ({ ...p, fullName: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={newUser.email}
                onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Mobile"
                value={newUser.phone}
                onChange={(e) => setNewUser((p) => ({ ...p, phone: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                required
                placeholder="Temporary Password"
                value={newUser.password}
                onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <select
                value={newUser.role}
                onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {[
                  "HR_MANAGER",
                  "HR_EXECUTIVE",
                  "CRM_MANAGER",
                  "CRM_EXECUTIVE",
                  "INSTITUTION_ADMIN",
                  "FINANCE",
                  "SUPER_ADMIN",
                  "TEACHER",
                  "STUDENT",
                ].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
              >
                Create &amp; Send Credentials
              </button>
            </div>
            <div className="flex flex-wrap gap-6 text-xs text-[#F5F0E6]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={newUser.requirePasswordChange}
                  onChange={(e) =>
                    setNewUser((p) => ({ ...p, requirePasswordChange: e.target.checked }))
                  }
                />
                Require password change on first login
              </label>
              {newUser.role.startsWith("CRM") && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={newUser.canApproveAdmissions}
                    onChange={(e) =>
                      setNewUser((p) => ({ ...p, canApproveAdmissions: e.target.checked }))
                    }
                  />
                  Grant explicit permission to approve CRM admissions
                </label>
              )}
            </div>
          </form>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-[#F5F0E6]">
                Directory ({users.length} Users)
              </h3>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="">All Roles</option>
                {[
                  "SUPER_ADMIN",
                  "INSTITUTION_ADMIN",
                  "HR_MANAGER",
                  "HR_EXECUTIVE",
                  "CRM_MANAGER",
                  "CRM_EXECUTIVE",
                  "TEACHER",
                  "STUDENT",
                ].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                  <tr>
                    <th className="py-2 pr-3">Account ID</th>
                    <th className="py-2 pr-3">Name &amp; Email</th>
                    <th className="py-2 pr-3">Roles</th>
                    <th className="py-2 pr-3">Status / Last Login</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3 font-mono text-[#FF553B]">
                        {u.accountCode ||
                          u.student?.studentCode ||
                          u.teacherProfile?.teacherCode ||
                          u.employee?.employeeCode ||
                          "ADMIN"}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#F5F0E6]">{u.fullName}</div>
                        <div className="text-[#B8AAA0]">{u.email}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[#FF553B] font-semibold">
                        {(u.roleNames || []).join(", ")}
                        {u.employee?.allowCrm && (
                          <div className="mt-1">
                            <button
                              onClick={() =>
                                handleToggleCrmApprovalPerm(
                                  u.employee.id,
                                  Boolean(u.employee.canApproveAdmissions)
                                )
                              }
                              className="rounded border border-white/15 px-2 py-0.5 text-[10px] text-[#F5F0E6]"
                            >
                              {u.employee.canApproveAdmissions
                                ? "CRM Auto-Approve: ON"
                                : "CRM Auto-Approve: OFF"}
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            u.status === "ACTIVE"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-red-500/20 text-red-300"
                          }`}
                        >
                          {u.status}
                        </span>
                        <div className="mt-1 text-[10px] text-[#B8AAA0]">
                          {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "Never logged in"}
                        </div>
                      </td>
                      <td className="py-2.5 flex flex-wrap gap-1.5">
                        {u.status !== "ACTIVE" ? (
                          <button
                            onClick={() => handleUpdateUserStatus(u.id, "ACTIVE")}
                            className="rounded-lg bg-emerald-600/30 px-2 py-1 text-emerald-200"
                          >
                            Activate
                          </button>
                        ) : (
                          <button
                            onClick={() => handleUpdateUserStatus(u.id, "SUSPENDED")}
                            className="rounded-lg bg-amber-600/30 px-2 py-1 text-amber-200"
                          >
                            Suspend
                          </button>
                        )}
                        <button
                          onClick={() => handleRevokeSessions(u.id)}
                          className="rounded-lg border border-white/15 px-2 py-1 text-[#B8AAA0] hover:text-white"
                        >
                          Revoke
                        </button>
                        <button
                          onClick={() => handleViewLoginHistory(u.id, u.email)}
                          className="rounded-lg border border-white/15 px-2 py-1 text-sky-300"
                        >
                          Logins
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {loginHistoryModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-base font-bold text-[#F5F0E6]">
                    Login Activity: {loginHistoryModal.email}
                  </h4>
                  <button
                    onClick={() => setLoginHistoryModal(null)}
                    className="text-xs text-[#B8AAA0] hover:text-white"
                  >
                    Close ✕
                  </button>
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                  {loginHistoryModal.logs.length === 0 ? (
                    <p className="text-[#B8AAA0]">No login activity recorded yet.</p>
                  ) : (
                    loginHistoryModal.logs.map((l) => (
                      <div
                        key={l.id}
                        className="flex justify-between rounded-xl border border-white/10 bg-[#160F0C] p-3"
                      >
                        <span className="font-semibold text-[#FF553B]">
                          {l.action} ({l.portal || "AUTH"})
                        </span>
                        <span className="text-[#B8AAA0]">
                          {new Date(l.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* COURSES & MONTHLY INTAKE (5th OF EVERY MONTH) */}
      {activeTab === "Courses & Monthly Intake" && (
        <div className="space-y-6">
          {/* Monthly Batch Automation */}
          <div className="rounded-2xl border border-[#FF553B]/40 bg-gradient-to-br from-[#321B12]/70 to-[#24150F] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">
                  Asia/Kolkata Monthly Intake Scheduler · Starts 5th of Every Month
                </div>
                <h3 className="text-lg font-bold text-[#F5F0E6]">
                  Preview &amp; Generate Monthly Intake Batches (Idempotent)
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="month"
                  value={intakeMonth}
                  onChange={(e) => setIntakeMonth(e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-1.5 text-xs text-[#F5F0E6]"
                />
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={intakeDay}
                  onChange={(e) => setIntakeDay(e.target.value)}
                  title="Day of month (5 default)"
                  className="w-16 rounded-xl border border-white/15 bg-[#160F0C] px-2.5 py-1.5 text-xs text-[#F5F0E6]"
                />
                <button
                  type="button"
                  onClick={loadMonthlyPreview}
                  className="rounded-xl border border-white/20 px-3 py-1.5 text-xs font-semibold text-[#F5F0E6]"
                >
                  Preview
                </button>
                <button
                  type="button"
                  onClick={handleGenerateMonthlyBatches}
                  className="rounded-xl bg-[#FF553B] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                >
                  Generate Monthly Batches
                </button>
              </div>
            </div>

            {monthlyPreview && (
              <div className="space-y-2 text-xs">
                {monthlyPreview.preview?.length === 0 ? (
                  <p className="text-[#B8AAA0]">
                    Enable &ldquo;Auto-Generate Monthly Batch on 5th&rdquo; on any course below to include it in monthly intake generation.
                  </p>
                ) : (
                  <div className="grid gap-2 md:grid-cols-2">
                    {monthlyPreview.preview.map((item: any) => (
                      <div
                        key={item.courseId}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-[#160F0C] p-3"
                      >
                        <div>
                          <div className="font-bold text-[#F5F0E6]">
                            {item.courseTitle} — {item.proposedBatchName}
                          </div>
                          <div className="text-[#B8AAA0]">
                            Code: {item.proposedCode} · Start:{" "}
                            {new Date(item.startDate).toLocaleDateString()} · {item.mode}
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold ${
                            item.alreadyExists
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {item.alreadyExists ? `Exists (${item.existingBatch?.status})` : "Ready to Create"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleCreateCourse}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-lg font-bold text-[#F5F0E6]">Create Course &amp; Intake Config</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  placeholder="Course Title (e.g., Python Full Stack)"
                  value={newCourse.title}
                  onChange={(e) => setNewCourse((p) => ({ ...p, title: e.target.value }))}
                  className="sm:col-span-2 rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  required
                  placeholder="Fee (INR)"
                  type="number"
                  value={newCourse.feeInRupees}
                  onChange={(e) => setNewCourse((p) => ({ ...p, feeInRupees: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  required
                  placeholder="Duration label (6 Months)"
                  value={newCourse.duration}
                  onChange={(e) => setNewCourse((p) => ({ ...p, duration: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Months"
                  value={newCourse.durationMonths}
                  onChange={(e) => setNewCourse((p) => ({ ...p, durationMonths: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <select
                  value={newCourse.defaultMode}
                  onChange={(e) => setNewCourse((p) => ({ ...p, defaultMode: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                >
                  <option value="ONLINE">ONLINE</option>
                  <option value="OFFLINE">OFFLINE</option>
                  <option value="HYBRID">HYBRID</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#F5F0E6]">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={newCourse.enableMonthlyIntake}
                    onChange={(e) =>
                      setNewCourse((p) => ({ ...p, enableMonthlyIntake: e.target.checked }))
                    }
                  />
                  Auto-Generate Monthly Batch on 5th
                </label>
                <button
                  type="submit"
                  className="rounded-xl bg-[#FF553B] px-4 py-2 font-semibold text-white hover:bg-[#F46A4B]"
                >
                  Save Course
                </button>
              </div>
            </form>

            <form
              onSubmit={handleCreateBatch}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-lg font-bold text-[#F5F0E6]">Create Custom Batch</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  required
                  value={newBatch.courseId}
                  onChange={(e) => setNewBatch((p) => ({ ...p, courseId: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Batch Name (e.g., Python Batch A)"
                  value={newBatch.name}
                  onChange={(e) => setNewBatch((p) => ({ ...p, name: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  placeholder="Schedule"
                  value={newBatch.schedule}
                  onChange={(e) => setNewBatch((p) => ({ ...p, schedule: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  type="date"
                  value={newBatch.startDate}
                  onChange={(e) => setNewBatch((p) => ({ ...p, startDate: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
              >
                Create Batch
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-base font-bold text-[#F5F0E6]">
              Courses &amp; Monthly 5th Intake Status ({courses.length})
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              {courses.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#160F0C] p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#F5F0E6]">{c.title}</div>
                    <div className="text-[#B8AAA0]">
                      {c.duration} · ₹{Math.round(c.feeInPaise / 100)} · Mode: {c.defaultMode}
                    </div>
                  </div>
                  <button
                    onClick={() => handleToggleMonthlyIntake(c.id, Boolean(c.enableMonthlyIntake))}
                    className={`rounded-lg px-3 py-1 font-semibold ${
                      c.enableMonthlyIntake
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-white/10 text-[#B8AAA0]"
                    }`}
                  >
                    {c.enableMonthlyIntake ? "5th Intake: ON" : "5th Intake: OFF"}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleEnrollStudent}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#F5F0E6]">Assign Student to Batch</h3>
              <select
                value={enrollForm.studentId}
                onChange={(e) => setEnrollForm((p) => ({ ...p, studentId: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="">Select student...</option>
                {users
                  .filter((u) => u.student)
                  .map((u) => (
                    <option key={u.student.id} value={u.student.id}>
                      {u.fullName} ({u.student.studentCode})
                    </option>
                  ))}
              </select>
              <select
                value={enrollForm.batchId}
                onChange={(e) => setEnrollForm((p) => ({ ...p, batchId: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.course?.title} — {b.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white"
              >
                Enroll in Batch
              </button>
            </form>

            <form
              onSubmit={handleTransferStudent}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#F5F0E6]">Transfer Student Batch</h3>
              <select
                value={transferForm.enrollmentId}
                onChange={(e) => setTransferForm((p) => ({ ...p, enrollmentId: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="">Select active enrollment...</option>
                {batches.flatMap((b) =>
                  (b.enrollments || []).map((en: any) => (
                    <option key={en.id} value={en.id}>
                      {en.student?.user?.fullName} ({b.name})
                    </option>
                  ))
                )}
              </select>
              <select
                value={transferForm.targetBatchId}
                onChange={(e) => setTransferForm((p) => ({ ...p, targetBatchId: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="">Target batch...</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.course?.title} — {b.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full rounded-xl border border-[#FF553B] px-4 py-2 text-xs font-semibold text-[#FF553B]"
              >
                Transfer Batch
              </button>
            </form>

            <form
              onSubmit={handleAddTimetableSlot}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#F5F0E6]">Add Academic Timetable Slot</h3>
              <select
                value={timetableForm.batchId}
                onChange={(e) => setTimetableForm((p) => ({ ...p, batchId: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.course?.title} — {b.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={timetableForm.dayOfWeek}
                  onChange={(e) => setTimetableForm((p) => ({ ...p, dayOfWeek: e.target.value }))}
                  placeholder="Days (Mon-Fri)"
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  value={timetableForm.topic}
                  onChange={(e) => setTimetableForm((p) => ({ ...p, topic: e.target.value }))}
                  placeholder="Module Topic"
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-[#F5F0E6]"
              >
                Publish Timetable Slot
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              All Batches ({batches.length})
            </h3>
            <div className="grid gap-4 md:grid-cols-2">
              {batches.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-white/10 bg-[#160F0C] p-4 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#F5F0E6] text-sm">
                      {b.course?.title} — {b.name}
                    </span>
                    <span className="rounded-full bg-[#FF553B]/20 px-2.5 py-0.5 text-[#FF553B] font-semibold">
                      {b.status} · {b.enrollments?.length || 0}/{b.capacity}
                    </span>
                  </div>
                  <div className="text-[#B8AAA0]">
                    Code: {b.code} · Mode: {b.mode} · Start:{" "}
                    {new Date(b.startDate).toLocaleDateString()} · {b.schedule}
                  </div>
                  <div className="text-[#B8AAA0]">
                    Teachers:{" "}
                    {(b.teacherAllocations || [])
                      .map(
                        (ta: any) =>
                          `${ta.teacher?.user?.fullName} (${ta.designation}${ta.approved ? " ✓" : " Pending"})`
                      )
                      .join(", ") || "Unassigned"}
                  </div>
                  <div className="flex gap-2 pt-1">
                    {b.status !== "ACTIVE" && (
                      <button
                        onClick={() => handleBatchStatusUpdate(b.id, "ACTIVE", false)}
                        className="rounded bg-emerald-600/30 px-2.5 py-1 text-emerald-200"
                      >
                        Activate
                      </button>
                    )}
                    {b.status !== "PAUSED" && (
                      <button
                        onClick={() => handleBatchStatusUpdate(b.id, "PAUSED", true)}
                        className="rounded bg-amber-600/30 px-2.5 py-1 text-amber-200"
                      >
                        Pause Batch
                      </button>
                    )}
                    {b.status !== "CANCELLED" && (
                      <button
                        onClick={() => handleBatchStatusUpdate(b.id, "CANCELLED", true)}
                        className="rounded bg-red-600/30 px-2.5 py-1 text-red-200"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* DEDICATED TEACHER ALLOCATION TAB */}
      {activeTab === "Teacher Allocations" && (
        <div className="space-y-6">
          <form
            onSubmit={handleAllocateTeacher}
            className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4"
          >
            <div>
              <div className="text-xs font-bold uppercase text-[#FF553B]">
                Academic Admin Governance
              </div>
              <h3 className="mt-1 text-lg font-bold text-[#F5F0E6]">
                Allocate Active Teacher to Course &amp; Monthly Batch
              </h3>
              <p className="text-xs text-[#B8AAA0]">
                Teachers created in HRM receive zero batch access until Academic Admin allocates them here. Only active teacher accounts can be assigned.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <select
                required
                value={allocForm.teacherId}
                onChange={(e) => setAllocForm((p) => ({ ...p, teacherId: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="">Select Active Teacher...</option>
                {teachers
                  .filter((t) => t.user?.status === "ACTIVE")
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.user?.fullName} ({t.teacherCode}) · {t.specialization}
                    </option>
                  ))}
              </select>
              <select
                required
                value={allocForm.batchId}
                onChange={(e) => setAllocForm((p) => ({ ...p, batchId: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.course?.title} — {b.name} ({new Date(b.startDate).toLocaleDateString()})
                  </option>
                ))}
              </select>
              <input
                placeholder="Subject / Module (e.g., Python OOP & Django)"
                value={allocForm.subjectModule}
                onChange={(e) => setAllocForm((p) => ({ ...p, subjectModule: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <select
                value={allocForm.designation}
                onChange={(e) => setAllocForm((p) => ({ ...p, designation: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="PRIMARY">Primary Instructor</option>
                <option value="ASSISTANT">Assistant Instructor</option>
              </select>
              <input
                type="date"
                title="Teaching Start Date"
                value={allocForm.startDate}
                onChange={(e) => setAllocForm((p) => ({ ...p, startDate: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                type="date"
                title="Teaching End Date"
                value={allocForm.endDate}
                onChange={(e) => setAllocForm((p) => ({ ...p, endDate: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Timetable Note (e.g., Mon–Fri 9AM-11AM)"
                value={allocForm.timetableNote}
                onChange={(e) => setAllocForm((p) => ({ ...p, timetableNote: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
              >
                Allocate &amp; Approve Batch
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-4 text-lg font-bold text-[#F5F0E6]">
              All Teacher-Batch Allocations ({allocations.length})
            </h3>
            <div className="space-y-2">
              {allocations.map((al) => (
                <div
                  key={al.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#160F0C] px-4 py-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#F5F0E6]">
                      {al.teacher?.user?.fullName} ·{" "}
                      <span className="text-[#FF553B]">{al.designation}</span> → {al.course?.title} (
                      {al.batch?.name})
                    </div>
                    <div className="text-[#B8AAA0]">
                      Module: {al.subjectModule || al.course?.title} · Schedule:{" "}
                      {al.timetableNote || al.batch?.schedule}
                    </div>
                  </div>
                  {al.approved ? (
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-semibold text-emerald-300">
                      Approved
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleApproveAllocation(al.id)}
                      className="rounded-lg bg-[#FF553B] px-3 py-1 font-semibold text-white"
                    >
                      Approve Now
                    </button>
                  )}
                </div>
              ))}
              {allocations.length === 0 && (
                <p className="text-sm text-[#B8AAA0]">No teacher batch allocations assigned yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADMISSIONS QUEUE */}
      {activeTab === "Admissions Queue" && (
        <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
          <h3 className="mb-4 text-lg font-bold text-[#F5F0E6]">
            CRM Admissions Approval Queue ({admissions.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                <tr>
                  <th className="py-2 pr-3">Applicant</th>
                  <th className="py-2 pr-3">Course &amp; Monthly Batch</th>
                  <th className="py-2 pr-3">Documents / Paid</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {admissions.map((adm) => (
                  <tr key={adm.id}>
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-[#F5F0E6]">{adm.fullName}</div>
                      <div className="text-[#B8AAA0]">
                        {adm.email} · {adm.mobile}
                      </div>
                      {adm.address && (
                        <div className="text-[10px] text-[#B8AAA0]">{adm.address}</div>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-[#F5F0E6]">
                      {adm.course?.title}
                      <div className="text-[#B8AAA0]">
                        Batch: {adm.batch?.name || "Assign on approval"}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-[#F5F0E6]">
                      ₹{Math.round((adm.paidInPaise || 0) / 100)} / ₹
                      {Math.round((adm.feeInPaise || 0) / 100)}
                      <div className="text-[10px] text-[#B8AAA0]">{adm.documentsNote || "—"}</div>
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          adm.status === "APPROVED"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {adm.status}
                      </span>
                    </td>
                    <td className="py-3">
                      {adm.status === "PENDING_APPROVAL" ? (
                        <button
                          onClick={() => handleApproveAdmission(adm.id, adm.batchId)}
                          className="rounded-lg bg-[#FF553B] px-3 py-1.5 font-semibold text-white hover:bg-[#F46A4B]"
                        >
                          Approve &amp; Activate Student
                        </button>
                      ) : (
                        <span className="text-[#B8AAA0]">Account Active</span>
                      )}
                    </td>
                  </tr>
                ))}
                {admissions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-4 text-[#B8AAA0]">
                      No admissions submitted from CRM yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ASSIGNMENT MONITOR */}
      {activeTab === "Assignment Monitor" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={monCourseId}
                onChange={(e) => setMonCourseId(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="">All Courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <select
                value={monBatchId}
                onChange={(e) => setMonBatchId(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="">All Batches</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.course?.title} — {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleExportCsv("assignments")}
                className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white"
              >
                Export Assignments CSV
              </button>
              <button
                onClick={() => handleExportCsv("students")}
                className="rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-[#F5F0E6]"
              >
                Export Students CSV
              </button>
            </div>
          </div>

          {assignments.length === 0 ? (
            <div className="rounded-2xl border border-white/15 bg-[#24150F] p-8 text-sm text-[#B8AAA0]">
              No published assignments found matching the selected filters.
            </div>
          ) : (
            assignments.map((a) => {
              const isOpen = expandedAssignId === a.id;
              return (
                <div
                  key={a.id}
                  className="rounded-2xl border border-white/15 bg-[#24150F] p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-[#FF553B]">
                        {a.courseTitle} · Batches: {a.batches.map((b: any) => b.name).join(", ")} ·
                        Teacher: {a.teacherName}
                      </div>
                      <h4 className="text-lg font-bold text-[#F5F0E6]">{a.title}</h4>
                      <div className="text-xs text-[#B8AAA0]">
                        Distributed: {a.counts.totalStudents} · Submitted: {a.counts.submitted} ·
                        Pending: {a.counts.pending} · Overdue: {a.counts.overdue} · Evaluated:{" "}
                        {a.counts.evaluated}
                      </div>
                    </div>
                    <button
                      onClick={() => setExpandedAssignId(isOpen ? "" : a.id)}
                      className="rounded-xl border border-white/20 px-3 py-1.5 text-xs font-semibold text-[#F5F0E6]"
                    >
                      {isOpen ? "Hide Student Tracker ▲" : "View Student Tracker ▼"}
                    </button>
                  </div>

                  {isOpen && (
                    <div className="mt-4 overflow-x-auto border-t border-white/10 pt-4">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                          <tr>
                            <th className="py-2 pr-3">Student</th>
                            <th className="py-2 pr-3">Batch</th>
                            <th className="py-2 pr-3">Status</th>
                            <th className="py-2 pr-3">File / Text</th>
                            <th className="py-2 pr-3">Marks</th>
                            <th className="py-2">Feedback</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {a.submissions.map((s: any) => (
                            <tr key={s.id}>
                              <td className="py-2 pr-3">
                                <div className="font-semibold text-[#F5F0E6]">
                                  {s.studentName}
                                </div>
                                <div className="text-[#B8AAA0]">{s.studentEmail}</div>
                              </td>
                              <td className="py-2 pr-3 text-[#B8AAA0]">{s.batchName}</td>
                              <td className="py-2 pr-3 font-semibold text-[#FF553B]">
                                {s.status}
                              </td>
                              <td className="py-2 pr-3">
                                {s.submittedFileName ? (
                                  <button
                                    onClick={() => handleDownloadSubmissionFile(s.id)}
                                    className="text-sky-300 underline"
                                  >
                                    {s.submittedFileName}
                                  </button>
                                ) : (
                                  <span className="text-[#B8AAA0]">
                                    {s.submissionText ? s.submissionText.slice(0, 40) : "—"}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 pr-3 font-bold text-[#F5F0E6]">
                                {typeof s.marks === "number" ? `${s.marks} / ${a.totalMarks}` : "—"}
                              </td>
                              <td className="py-2 text-[#B8AAA0]">{s.feedback || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* PAYMENTS & AUDIT LOGS */}
      {activeTab === "Payments & Audit Logs" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              Neon PostgreSQL Payments ({payments.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                  <tr>
                    <th className="py-2 pr-3">Order / Receipt</th>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Course &amp; Batch</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 pr-3 font-mono text-[#B8AAA0]">{p.razorpayOrderId}</td>
                      <td className="py-2 pr-3 text-[#F5F0E6]">
                        {p.enrollment?.student?.user?.fullName}
                      </td>
                      <td className="py-2 pr-3 text-[#B8AAA0]">
                        {p.enrollment?.course?.title}
                        {p.enrollment?.batch?.name ? ` (${p.enrollment.batch.name})` : ""}
                      </td>
                      <td className="py-2 pr-3 font-bold text-[#F5F0E6]">
                        ₹{Math.round((p.amountInPaise || 0) / 100).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2 text-emerald-300 font-semibold">{p.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              Live Firestore Cashfree Enrollments ({firestoreEnrollments.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                  <tr>
                    <th className="py-2 pr-3">Order ID</th>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Course</th>
                    <th className="py-2 pr-3">Fee</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {firestoreEnrollments.map((fe) => (
                    <tr key={fe.id}>
                      <td className="py-2 pr-3 font-mono text-[#B8AAA0]">{fe.orderId}</td>
                      <td className="py-2 pr-3 text-[#F5F0E6]">
                        {fe.fullName} ({fe.email})
                      </td>
                      <td className="py-2 pr-3 text-[#B8AAA0]">{fe.courseName}</td>
                      <td className="py-2 pr-3 font-bold text-[#F5F0E6]">
                        ₹{Number(fe.fee || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2 text-[#FF553B] font-semibold">{fe.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              Security &amp; Action Audit Logs ({auditLogs.length})
            </h3>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {auditLogs.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-wrap justify-between gap-2 rounded-xl border border-white/10 bg-[#160F0C] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-[#FF553B]">{l.action}</span> —{" "}
                    <span className="text-[#F5F0E6]">{l.user?.email || "System"}</span> (
                    {l.portal})
                  </div>
                  <span className="text-[#B8AAA0]">{new Date(l.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
