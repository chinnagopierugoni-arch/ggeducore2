"use client";

import { useCallback, useEffect, useState } from "react";
import { portalFetch } from "@/lib/api";

export default function AdminGlobalSearch() {
  const [queryInput, setQueryInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<any>({
    students: [],
    teachers: [],
    employees: [],
    courses: [],
    batches: [],
  });

  const [studentModal, setStudentModal] = useState<any>(null);
  const [teacherModal, setTeacherModal] = useState<any>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(queryInput);
      setPage(1);
    }, 240);
    return () => clearTimeout(t);
  }, [queryInput]);

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        q: debouncedQuery,
        type: typeFilter,
        page: String(page),
        limit: "10",
      });
      const res = await portalFetch("admin", `/admin/search?${qs.toString()}`);
      setResults(
        res.results || { students: [], teachers: [], employees: [], courses: [], batches: [] }
      );
    } catch (err: any) {
      setError(err?.message || "Global search failed");
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, typeFilter, page]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  const openStudentProfile = async (studentId: string) => {
    try {
      const res = await portalFetch("admin", `/admin/search/student/${studentId}`);
      setStudentModal(res.student);
    } catch (err: any) {
      setError(err?.message || "Failed to load student details");
    }
  };

  const openTeacherProfile = async (teacherId: string) => {
    try {
      const res = await portalFetch("admin", `/admin/search/teacher/${teacherId}`);
      setTeacherModal(res.teacher);
    } catch (err: any) {
      setError(err?.message || "Failed to load teacher details");
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-[#FF553B]/50 bg-[#FF553B]/15 px-4 py-3 text-xs text-[#FFB4A8]">
          {error}
        </div>
      )}

      {/* Search Header */}
      <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5 space-y-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF553B]">
            Indexed Debounced Server-Side Search
          </div>
          <h3 className="text-lg font-bold text-[#F5F0E6]">
            Global Search Across Students, Teachers, CRM/HRM Staff, Courses &amp; Batches
          </h3>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Search by Name, STU-ID, TCH-ID, EMP-ID, Email, Mobile, Course Title/Code, Batch ID..."
            className="flex-1 min-w-[240px] rounded-xl border border-white/15 bg-[#160F0C] px-4 py-2.5 text-xs text-[#F5F0E6]"
          />
          <div className="flex flex-wrap gap-1.5">
            {[
              ["all", "All"],
              ["students", "Students"],
              ["teachers", "Teachers"],
              ["employees", "CRM / HRM Staff"],
              ["courses", "Courses"],
              ["batches", "Batches"],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => {
                  setTypeFilter(id);
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                  typeFilter === id
                    ? "bg-[#FF553B] text-white"
                    : "border border-white/15 bg-[#160F0C] text-[#B8AAA0]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading && (
        <div className="rounded-xl bg-[#24150F] px-4 py-3 text-xs text-[#B8AAA0] animate-pulse">
          Searching database indexes...
        </div>
      )}

      {/* Students Table */}
      {(typeFilter === "all" || typeFilter === "students") && results.students?.length > 0 && (
        <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#F5F0E6]">
            Students ({results.students.length})
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                <tr>
                  <th className="py-2 pr-3">Student ID</th>
                  <th className="py-2 pr-3">Name &amp; Contact</th>
                  <th className="py-2 pr-3">Course &amp; Batch</th>
                  <th className="py-2 pr-3">Assigned Teacher</th>
                  <th className="py-2 pr-3">Payment / Status</th>
                  <th className="py-2">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {results.students.map((s: any) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3 font-mono text-[#FF553B]">
                      {s.studentCode || "STU"}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-[#F5F0E6]">{s.fullName}</div>
                      <div className="text-[#B8AAA0]">
                        {s.email} · {s.mobile}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-[#B8AAA0]">
                      <div className="text-[#F5F0E6]">{s.courseTitle}</div>
                      <div>
                        {s.batchCode || s.batchName}
                        {s.batchStartDate
                          ? ` · Start ${new Date(s.batchStartDate).toLocaleDateString()}`
                          : ""}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-[#F5F0E6]">{s.assignedTeacher}</td>
                    <td className="py-2.5 pr-3">
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        {s.status} · {s.paymentStatus}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <button
                        onClick={() => openStudentProfile(s.id)}
                        className="rounded-lg bg-[#FF553B] px-3 py-1 text-[11px] font-semibold text-white"
                      >
                        View Profile
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Teachers Table */}
      {(typeFilter === "all" || typeFilter === "teachers") && results.teachers?.length > 0 && (
        <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#F5F0E6]">
            Teachers ({results.teachers.length})
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                <tr>
                  <th className="py-2 pr-3">Teacher ID</th>
                  <th className="py-2 pr-3">Name &amp; Contact</th>
                  <th className="py-2 pr-3">Qualification &amp; Specialization</th>
                  <th className="py-2 pr-3">Assigned Batches &amp; Students</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {results.teachers.map((t: any) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-3 font-mono text-[#FF553B]">{t.teacherCode}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-[#F5F0E6]">{t.fullName}</div>
                      <div className="text-[#B8AAA0]">
                        {t.email} {t.mobile ? `· ${t.mobile}` : ""}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-[#B8AAA0]">
                      <div>{t.qualification}</div>
                      <div>{t.specialization}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-[#B8AAA0]">
                      {(t.allocations || []).map((a: any) => (
                        <div key={a.id}>
                          {a.courseTitle} ({a.batchCode}: {a.studentsCount} students)
                        </div>
                      ))}
                      {(!t.allocations || t.allocations.length === 0) && "Unassigned"}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        {t.status}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <button
                        onClick={() => openTeacherProfile(t.id)}
                        className="rounded-lg bg-[#FF553B] px-3 py-1 text-[11px] font-semibold text-white"
                      >
                        View Profile
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Employees / CRM / HRM */}
      {(typeFilter === "all" || typeFilter === "employees") && results.employees?.length > 0 && (
        <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#F5F0E6]">
            Employees, CRM &amp; HRM Staff ({results.employees.length})
          </h4>
          <div className="grid gap-3 md:grid-cols-2 text-xs">
            {results.employees.map((e: any) => (
              <div
                key={e.id}
                className="rounded-xl border border-white/10 bg-[#160F0C] p-3 flex justify-between"
              >
                <div>
                  <div className="font-semibold text-[#F5F0E6]">
                    {e.fullName} <span className="font-mono text-[#FF553B]">({e.employeeCode})</span>
                  </div>
                  <div className="text-[#B8AAA0]">
                    {e.email} · {e.department} ({e.designation})
                  </div>
                </div>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] h-fit text-[#F5F0E6]">
                  {(e.portalAccess || []).join(", ") || e.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Courses & Batches */}
      {(typeFilter === "all" || typeFilter === "courses") && results.courses?.length > 0 && (
        <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#F5F0E6]">
            Courses ({results.courses.length})
          </h4>
          <div className="grid gap-3 md:grid-cols-2 text-xs">
            {results.courses.map((c: any) => (
              <div key={c.id} className="rounded-xl border border-white/10 bg-[#160F0C] p-3 space-y-1">
                <div className="flex justify-between font-bold text-[#F5F0E6]">
                  <span>
                    {c.title} <span className="font-mono text-[#FF553B]">({c.code})</span>
                  </span>
                  <span>₹{Number(c.feeInRupees).toLocaleString("en-IN")}</span>
                </div>
                <div className="text-[#B8AAA0]">
                  {c.category} · {c.batchesCount} batches · {c.totalEnrolled} enrolled ·{" "}
                  {c.availableSeats} open seats
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {(typeFilter === "all" || typeFilter === "batches") && results.batches?.length > 0 && (
        <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#F5F0E6]">
            Batches ({results.batches.length})
          </h4>
          <div className="grid gap-3 md:grid-cols-2 text-xs">
            {results.batches.map((b: any) => (
              <div key={b.id} className="rounded-xl border border-white/10 bg-[#160F0C] p-3">
                <div className="flex justify-between font-semibold text-[#F5F0E6]">
                  <span>
                    {b.courseTitle} — {b.code}
                  </span>
                  <span className="text-[#FF553B]">
                    {b.enrolled}/{b.capacity} ({b.status})
                  </span>
                </div>
                <div className="text-[#B8AAA0]">
                  {b.name} · Teachers: {(b.teachers || []).join(", ") || "Unassigned"}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Detailed Student Profile Modal */}
      {studentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4 my-8 text-xs">
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <div>
                <div className="font-mono text-[#FF553B]">
                  {studentModal.studentCode || studentModal.user?.accountCode}
                </div>
                <h4 className="text-lg font-bold text-[#F5F0E6]">
                  {studentModal.user?.fullName}
                </h4>
                <div className="text-[#B8AAA0]">
                  {studentModal.user?.email} · {studentModal.mobile} · {studentModal.qualification} (
                  {studentModal.college})
                </div>
              </div>
              <button onClick={() => setStudentModal(null)} className="text-[#B8AAA0] hover:text-white">
                Close ✕
              </button>
            </div>
            <div className="space-y-2">
              <div className="font-bold text-[#F5F0E6]">Enrollments &amp; Fees</div>
              {(studentModal.enrollments || []).map((en: any) => (
                <div key={en.id} className="rounded-xl bg-[#160F0C] p-3 flex justify-between">
                  <div>
                    <div className="font-semibold text-[#F5F0E6]">{en.course?.title}</div>
                    <div className="text-[#B8AAA0]">
                      Batch: {en.batch?.code || en.batch?.name || "Unassigned"} · Enrolled:{" "}
                      {new Date(en.enrolledAt || en.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-emerald-300">{en.status}</div>
                    <div className="text-[#B8AAA0]">
                      Agreed Fee: ₹{Math.round((en.agreedFeeInPaise ?? en.course?.feeInPaise ?? 0) / 100)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {studentModal.transfers?.length > 0 && (
              <div className="space-y-2">
                <div className="font-bold text-[#F5F0E6]">Transfer History</div>
                {studentModal.transfers.map((tr: any) => (
                  <div key={tr.id} className="rounded-xl bg-[#160F0C] p-2.5 text-[#B8AAA0]">
                    {tr.fromBatch?.code || "None"} → {tr.toBatch?.code} ({tr.reason}) ·{" "}
                    {new Date(tr.createdAt).toLocaleDateString()}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Detailed Teacher Profile Modal */}
      {teacherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4 my-8 text-xs">
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <div>
                <div className="font-mono text-[#FF553B]">{teacherModal.teacherCode}</div>
                <h4 className="text-lg font-bold text-[#F5F0E6]">
                  {teacherModal.user?.fullName}
                </h4>
                <div className="text-[#B8AAA0]">
                  {teacherModal.user?.email} · {teacherModal.qualification} ·{" "}
                  {teacherModal.specialization}
                </div>
              </div>
              <button onClick={() => setTeacherModal(null)} className="text-[#B8AAA0] hover:text-white">
                Close ✕
              </button>
            </div>
            <div className="space-y-2">
              <div className="font-bold text-[#F5F0E6]">Course &amp; Batch Allocation History</div>
              {(teacherModal.allocations || []).map((al: any) => (
                <div key={al.id} className="rounded-xl bg-[#160F0C] p-3 flex justify-between">
                  <div>
                    <div className="font-semibold text-[#F5F0E6]">
                      {al.course?.title} — {al.batch?.code} ({al.batch?.name})
                    </div>
                    <div className="text-[#B8AAA0]">
                      Students in Batch: {al.batch?._count?.enrollments ?? 0} · Designation:{" "}
                      {al.designation}
                    </div>
                  </div>
                  <span className="text-emerald-300 font-bold">
                    {al.approved ? "APPROVED" : "PENDING"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
