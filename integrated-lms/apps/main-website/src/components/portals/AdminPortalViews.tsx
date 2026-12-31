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
  const [courses, setCourses] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Forms state
  const [newUser, setNewUser] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "Educore@123",
    role: "STUDENT",
    specialization: "Python Full Stack",
  });
  const [newCourse, setNewCourse] = useState({
    title: "",
    duration: "6 Months",
    feeInRupees: "5999",
    description: "",
  });
  const [newBatch, setNewBatch] = useState({
    courseId: "",
    name: "",
    schedule: "Morning · 9:00 AM – 11:00 AM",
    capacity: "50",
  });
  const [enrollForm, setEnrollForm] = useState({ batchId: "", studentId: "" });
  const [transferForm, setTransferForm] = useState({ enrollmentId: "", targetBatchId: "" });
  const [allocForm, setAllocForm] = useState({ teacherId: "", batchId: "" });

  // Assignment Monitor Filters
  const [monCourseId, setMonCourseId] = useState("");
  const [monBatchId, setMonBatchId] = useState("");
  const [expandedAssignId, setExpandedAssignId] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 5000);
  };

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
      }

      if (activeTab === "Users & Roles" || activeTab === "Courses & Batches") {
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
      if (activeTab === "Admissions & Teachers") {
        const [taRes, admRes] = await Promise.all([
          portalFetch("admin", "/admin/teacher-allocations"),
          portalFetch("admin", "/admin/admissions"),
        ]);
        setTeachers(taRes.teachers || []);
        setAllocations(taRes.allocations || []);
        setAdmissions(admRes.admissions || []);
        if (taRes.teachers?.length) {
          setAllocForm((p) => ({ ...p, teacherId: p.teacherId || taRes.teachers[0].id }));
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
  }, [activeTab, roleFilter, monCourseId, monBatchId, expandedAssignId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await portalFetch("admin", "/admin/users", {
        method: "POST",
        body: JSON.stringify(newUser),
      });
      showToast(`Created user ${newUser.email} (${newUser.role})`);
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

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await portalFetch("admin", "/admin/courses", {
        method: "POST",
        body: JSON.stringify({
          title: newCourse.title,
          duration: newCourse.duration,
          feeInRupees: Number(newCourse.feeInRupees) || 5999,
          description: newCourse.description,
        }),
      });
      showToast(`Created course ${newCourse.title}`);
      setNewCourse({ title: "", duration: "6 Months", feeInRupees: "5999", description: "" });
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to create course");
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
        }),
      });
      showToast(`Created batch ${newBatch.name}`);
      setNewBatch((p) => ({ ...p, name: "" }));
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to create batch");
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
      showToast("Enrolled student into batch & synced active batch assignments.");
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
        body: JSON.stringify({ ...allocForm, approved: true }),
      });
      showToast("Teacher allocated and approved for batch.");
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
        `Admission approved! Student ${res.student?.studentCode} (${res.student?.email}) activated.`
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
            {[
              ["Total Students", stats.totalStudents],
              ["Active Enrollments", stats.activeStudents],
              ["Total Teachers", stats.totalTeachers],
              ["Total Employees", stats.totalEmployees],
              ["Active Courses", stats.totalCourses],
              ["Active Batches", stats.activeBatches],
              ["Pending Admissions", stats.pendingAdmissions],
              ["Published Assignments", stats.activeAssignments],
              ["Pending Submissions", stats.pendingSubmissions],
              ["Today Attendance", stats.todayAttendance],
              ["Neon Revenue", `₹${Math.round((stats.totalRevenuePaise || 0) / 100).toLocaleString("en-IN")}`],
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
            <h3 className="text-lg font-bold text-[#F5F0E6]">
              Create Role-Scoped User Account
            </h3>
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
                placeholder="Initial Password"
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
                  "STUDENT",
                  "TEACHER",
                  "CRM_EXECUTIVE",
                  "CRM_MANAGER",
                  "HR_EXECUTIVE",
                  "HR_MANAGER",
                  "INSTITUTION_ADMIN",
                  "FINANCE",
                  "SUPER_ADMIN",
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
                Create User
              </button>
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
                {["STUDENT", "TEACHER", "CRM_EXECUTIVE", "HR_MANAGER", "SUPER_ADMIN"].map((r) => (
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
                    <th className="py-2 pr-3">Name &amp; Email</th>
                    <th className="py-2 pr-3">Roles</th>
                    <th className="py-2 pr-3">Code / Details</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#F5F0E6]">{u.fullName}</div>
                        <div className="text-[#B8AAA0]">{u.email}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[#FF553B] font-semibold">
                        {(u.roleNames || []).join(", ")}
                      </td>
                      <td className="py-2.5 pr-3 text-[#B8AAA0]">
                        {u.student?.studentCode ||
                          u.teacherProfile?.teacherCode ||
                          u.employee?.employeeCode ||
                          "—"}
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
                      </td>
                      <td className="py-2.5 flex gap-2">
                        {u.status !== "ACTIVE" ? (
                          <button
                            onClick={() => handleUpdateUserStatus(u.id, "ACTIVE")}
                            className="rounded-lg bg-emerald-600/30 px-2.5 py-1 text-emerald-200"
                          >
                            Activate
                          </button>
                        ) : (
                          <button
                            onClick={() => handleUpdateUserStatus(u.id, "SUSPENDED")}
                            className="rounded-lg bg-amber-600/30 px-2.5 py-1 text-amber-200"
                          >
                            Suspend
                          </button>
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

      {/* COURSES & BATCHES */}
      {activeTab === "Courses & Batches" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleCreateCourse}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-lg font-bold text-[#F5F0E6]">Create Course</h3>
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
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  placeholder="Duration (e.g., 6 Months)"
                  value={newCourse.duration}
                  onChange={(e) => setNewCourse((p) => ({ ...p, duration: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                >
                  Save Course
                </button>
              </div>
            </form>

            <form
              onSubmit={handleCreateBatch}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-lg font-bold text-[#F5F0E6]">Create Batch under Course</h3>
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
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  placeholder="Schedule"
                  value={newBatch.schedule}
                  onChange={(e) => setNewBatch((p) => ({ ...p, schedule: e.target.value }))}
                  className="sm:col-span-2 rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                >
                  Create Batch
                </button>
              </div>
            </form>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleEnrollStudent}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-base font-bold text-[#F5F0E6]">
                Assign Student to Batch (Syncs Active Assignments)
              </h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  value={enrollForm.studentId}
                  onChange={(e) => setEnrollForm((p) => ({ ...p, studentId: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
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
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.course?.title} — {b.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white"
                >
                  Enroll in Batch
                </button>
              </div>
            </form>

            <form
              onSubmit={handleTransferStudent}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-base font-bold text-[#F5F0E6]">
                Transfer Student Between Batches
              </h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  value={transferForm.enrollmentId}
                  onChange={(e) => setTransferForm((p) => ({ ...p, enrollmentId: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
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
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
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
                  className="rounded-xl border border-[#FF553B] px-4 py-2 text-xs font-semibold text-[#FF553B]"
                >
                  Transfer Batch
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              Active Batches ({batches.length})
            </h3>
            <div className="grid gap-4 md:grid-cols-2">
              {batches.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-white/10 bg-[#160F0C] p-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#F5F0E6] text-sm">
                      {b.course?.title} — {b.name}
                    </span>
                    <span className="rounded-full bg-[#FF553B]/20 px-2.5 py-0.5 text-[#FF553B] font-semibold">
                      {b.enrollments?.length || 0} / {b.capacity} Students
                    </span>
                  </div>
                  <div className="mt-1 text-[#B8AAA0]">
                    {b.schedule} · Code: {b.code}
                  </div>
                  <div className="mt-2 text-[#B8AAA0]">
                    Teachers:{" "}
                    {(b.teacherAllocations || [])
                      .map((ta: any) => `${ta.teacher?.user?.fullName}${ta.approved ? " ✓" : " (Pending)"}`)
                      .join(", ") || "Unassigned"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ADMISSIONS & TEACHERS */}
      {activeTab === "Admissions & Teachers" && (
        <div className="space-y-6">
          <form
            onSubmit={handleAllocateTeacher}
            className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4"
          >
            <div>
              <h3 className="text-lg font-bold text-[#F5F0E6]">
                Assign &amp; Approve Teacher to Course Batch
              </h3>
              <p className="text-xs text-[#B8AAA0]">
                Teachers created in HRM cannot publish assignments until Admin approves their course &amp; batch allocation here.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={allocForm.teacherId}
                onChange={(e) => setAllocForm((p) => ({ ...p, teacherId: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="">Select teacher...</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.user?.fullName} ({t.teacherCode || "FAC"})
                  </option>
                ))}
              </select>
              <select
                value={allocForm.batchId}
                onChange={(e) => setAllocForm((p) => ({ ...p, batchId: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.course?.title} — {b.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
              >
                Assign &amp; Approve Allocation
              </button>
            </div>

            <div className="space-y-2 pt-2">
              {allocations.map((al) => (
                <div
                  key={al.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#160F0C] px-4 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#F5F0E6]">
                      {al.teacher?.user?.fullName}
                    </span>{" "}
                    → {al.course?.title} ({al.batch?.name})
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
            </div>
          </form>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-4 text-lg font-bold text-[#F5F0E6]">
              CRM Admissions Queue ({admissions.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                  <tr>
                    <th className="py-2 pr-3">Applicant</th>
                    <th className="py-2 pr-3">Course &amp; Batch</th>
                    <th className="py-2 pr-3">Paid / Fee</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {admissions.map((adm) => (
                    <tr key={adm.id}>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-[#F5F0E6]">{adm.fullName}</div>
                        <div className="text-[#B8AAA0]">{adm.email} · {adm.mobile}</div>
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
