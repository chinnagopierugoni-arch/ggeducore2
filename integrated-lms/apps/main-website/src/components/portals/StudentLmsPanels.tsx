"use client";

import { useState } from "react";
import {
  portalFetch,
  readFileAsBase64,
  triggerDataDownload,
} from "@/lib/api";

export interface StudentBackendData {
  student: {
    id: string;
    studentCode: string | null;
    accountCode?: string | null;
    fullName: string;
    email: string;
    mustChangePassword?: boolean;
    mobile?: string;
    qualification?: string;
    college?: string;
  } | null;
  enrollments: {
    id: string;
    courseId: string;
    courseTitle: string;
    duration: string;
    feeRupees: number;
    batchId: string | null;
    batchName: string | null;
    batchCode?: string | null;
    batchStartDate?: string | null;
    batchEndDate?: string | null;
    mode?: string | null;
    schedule: string | null;
    teachers: string[];
    status: string;
  }[];
  assignments: {
    submissionId: string;
    assignmentId: string;
    title: string;
    topic?: string | null;
    instructions: string;
    courseId: string;
    courseTitle: string;
    batchName: string;
    teacherName: string;
    totalMarks: number;
    dueDate: string;
    allowResubmission: boolean;
    allowLate: boolean;
    attachmentName?: string | null;
    hasTeacherAttachment: boolean;
    status: string;
    submissionText?: string | null;
    submittedFileName?: string | null;
    hasSubmittedFile: boolean;
    submittedAt?: string | null;
    marks?: number | null;
    feedback?: string | null;
    evaluatedAt?: string | null;
  }[];
  studyMaterials?: {
    id: string;
    title: string;
    description?: string | null;
    materialType: string;
    resourceUrl?: string | null;
    fileName?: string | null;
    hasFile: boolean;
    courseTitle: string;
    batchName: string;
    teacherName: string;
    createdAt: string;
  }[];
  timetableSlots?: {
    id: string;
    courseTitle: string;
    batchName: string;
    dayOfWeek: string;
    startTime: string;
    endTime: string;
    topic: string;
    mode: string;
    meetingUrl?: string | null;
    teacherName?: string | null;
  }[];
  attendanceSummary: {
    total: number;
    present: number;
    absent: number;
    percentage: number;
    records: {
      id: string;
      courseTitle: string;
      batchName: string;
      sessionTitle: string;
      sessionDate: string;
      status: string;
    }[];
  };
  examResults: {
    id: string;
    courseTitle: string;
    examTitle: string;
    marks: number;
    totalMarks: number;
    grade: string | null;
    remarks: string | null;
    publishedAt: string;
  }[];
  payments: {
    id: string;
    orderId: string;
    courseTitle: string;
    amountRupees: number;
    status: string;
    createdAt: string;
  }[];
  kpis: {
    myCourses: number;
    newAssignments: number;
    pendingAssignments: number;
    submittedAssignments: number;
    evaluatedAssignments: number;
    attendancePercent: number;
  };
}

export default function StudentLmsPanels({
  activeTab,
  data,
  onRefresh,
  selectedCourseTitle,
}: {
  activeTab: string;
  data: StudentBackendData | null;
  onRefresh: () => Promise<void>;
  selectedCourseTitle?: string;
}) {
  const [textMap, setTextMap] = useState<Record<string, string>>({});
  const [fileMap, setFileMap] = useState<
    Record<string, { fileName: string; mime: string; data: string }>
  >({});
  const [submittingId, setSubmittingId] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  if (!data) return null;

  const assignments = selectedCourseTitle
    ? data.assignments.filter(
        (a) =>
          !selectedCourseTitle ||
          a.courseTitle.toLowerCase() === selectedCourseTitle.toLowerCase() ||
          data.enrollments.length <= 1
      )
    : data.assignments;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 5000);
  };

  const handleFileSelect = async (
    assignmentId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const encoded = await readFileAsBase64(file);
      setFileMap((p) => ({ ...p, [assignmentId]: encoded }));
    } catch (err: any) {
      setError(err?.message || "Invalid attachment");
    }
  };

  const handleDownloadTeacherFile = async (assignmentId: string) => {
    setError("");
    try {
      const file = await portalFetch(
        "student",
        `/student/files/assignment/${assignmentId}`
      );
      triggerDataDownload(
        file.fileName || "assignment-resource.txt",
        file.data,
        file.mime
      );
    } catch (err: any) {
      setError(err?.message || "Download failed");
    }
  };

  const handleDownloadMaterial = async (materialId: string) => {
    setError("");
    try {
      const file = await portalFetch("student", `/files/material/${materialId}`);
      triggerDataDownload(file.fileName || "study-material.txt", file.data, file.mime);
    } catch (err: any) {
      setError(err?.message || "Material download failed");
    }
  };

  const handleSubmitAssignment = async (assignmentId: string) => {
    setError("");
    const text = textMap[assignmentId]?.trim() || "";
    const file = fileMap[assignmentId];
    if (!text && !file) {
      setError("Enter submission notes or upload a file before submitting.");
      return;
    }
    setSubmittingId(assignmentId);
    try {
      await portalFetch("student", `/student/assignments/${assignmentId}/submit`, {
        method: "POST",
        body: JSON.stringify({
          submissionText: text || null,
          submittedFileName: file?.fileName || null,
          submittedFileMime: file?.mime || null,
          submittedFileData: file?.data || null,
        }),
      });
      showToast("Assignment submitted! Your teacher has been notified.");
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || "Failed to submit assignment");
    } finally {
      setSubmittingId("");
    }
  };

  return (
    <div className="space-y-5">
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

      {/* LIVE KPI SUMMARY IN OVERVIEW */}
      {activeTab === "Overview" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["My Enrolled Courses", data.kpis.myCourses],
              ["New / Pending Work", data.kpis.pendingAssignments],
              ["Submitted Assignments", data.kpis.submittedAssignments],
              ["Evaluated & Graded", data.kpis.evaluatedAssignments],
              ["Class Attendance", `${data.kpis.attendancePercent}%`],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-2xl border border-white/15 bg-[#24150F] p-4"
              >
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#B8AAA0]">
                  {label}
                </div>
                <div className="mt-1.5 text-2xl font-bold text-[#F5F0E6]">
                  {val ?? 0}
                </div>
              </div>
            ))}
          </div>

          {data.enrollments.length > 0 && (
            <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">
                  Enrolled Monthly Batch &amp; Assigned Faculty
                </div>
                {data.student?.studentCode && (
                  <span className="rounded-full bg-[#160F0C] border border-white/15 px-3 py-0.5 font-mono text-xs text-[#FF553B]">
                    Student ID: {data.student.studentCode}
                  </span>
                )}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {data.enrollments.map((en) => (
                  <div
                    key={en.id}
                    className="rounded-xl border border-white/10 bg-[#160F0C] p-3.5 text-xs space-y-1"
                  >
                    <div className="font-bold text-sm text-[#F5F0E6]">
                      {en.courseTitle}
                    </div>
                    <div className="text-[#B8AAA0]">
                      Batch:{" "}
                      <strong className="text-[#F5F0E6]">
                        {en.batchName || "Self-Paced Track"}
                      </strong>{" "}
                      {en.batchCode ? `(${en.batchCode})` : ""}
                      {en.mode ? ` · ${en.mode}` : ""}
                    </div>
                    <div className="text-[#B8AAA0]">
                      Start Date:{" "}
                      <strong className="text-[#F5F0E6]">
                        {en.batchStartDate
                          ? new Date(en.batchStartDate).toLocaleDateString()
                          : "Scheduled"}
                      </strong>
                      {en.schedule ? ` · ${en.schedule}` : ""}
                    </div>
                    <div className="text-[#B8AAA0]">
                      Assigned Teacher:{" "}
                      <strong className="text-[#FF553B]">
                        {en.teachers.length > 0 ? en.teachers.join(", ") : "Assigned Mentor"}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* STUDY MATERIALS */}
      {activeTab === "Study Materials" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 space-y-4">
          <div>
            <span className="text-xs font-bold uppercase text-[#FF553B]">
              Enrolled Batch Resources
            </span>
            <h3 className="text-xl font-extrabold text-white">
              Course Study Materials ({(data.studyMaterials || []).length})
            </h3>
          </div>

          {(data.studyMaterials || []).length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#160F0C] p-6 text-sm text-[#B8AAA0]">
              No study materials uploaded by your faculty yet.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {(data.studyMaterials || []).map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-white/15 bg-[#160F0C] p-5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-bold text-[#FF553B]">
                      {m.materialType} · {m.courseTitle} ({m.batchName})
                    </div>
                    <h4 className="mt-1 text-base font-bold text-[#F5F0E6]">{m.title}</h4>
                    <div className="text-xs text-[#B8AAA0]">
                      Shared by {m.teacherName} · {new Date(m.createdAt).toLocaleDateString()}
                    </div>
                    {m.description && (
                      <p className="mt-2 text-xs text-[#F5F0E6]/85">{m.description}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {m.hasFile && (
                      <button
                        onClick={() => handleDownloadMaterial(m.id)}
                        className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                      >
                        Download {m.fileName || "Material"}
                      </button>
                    )}
                    {m.resourceUrl && (
                      <a
                        href={m.resourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-[#F5F0E6]"
                      >
                        Open Resource Link →
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TIMETABLE */}
      {activeTab === "Timetable" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 space-y-4">
          <div>
            <span className="text-xs font-bold uppercase text-[#FF553B]">
              Class Schedule &amp; Live Sessions
            </span>
            <h3 className="text-xl font-extrabold text-white">
              My Batch Timetable ({(data.timetableSlots || []).length})
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                <tr>
                  <th className="py-2 pr-3">Course &amp; Batch</th>
                  <th className="py-2 pr-3">Days &amp; Time</th>
                  <th className="py-2 pr-3">Topic</th>
                  <th className="py-2 pr-3">Faculty</th>
                  <th className="py-2">Mode / Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {(data.timetableSlots || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-[#B8AAA0]">
                      No live timetable slots published yet.
                    </td>
                  </tr>
                ) : (
                  (data.timetableSlots || []).map((t) => (
                    <tr key={t.id}>
                      <td className="py-3 pr-3 font-semibold text-[#F5F0E6]">
                        {t.courseTitle} — {t.batchName}
                      </td>
                      <td className="py-3 pr-3 text-[#FF553B] font-semibold">
                        {t.dayOfWeek} · {t.startTime} – {t.endTime}
                      </td>
                      <td className="py-3 pr-3 text-[#F5F0E6]">{t.topic}</td>
                      <td className="py-3 pr-3 text-[#B8AAA0]">{t.teacherName || "Faculty"}</td>
                      <td className="py-3">
                        <span className="rounded bg-[#160F0C] px-2 py-0.5 text-[#F5F0E6]">
                          {t.mode}
                        </span>
                        {t.meetingUrl && (
                          <a
                            href={t.meetingUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-2 text-[#FF553B] underline"
                          >
                            Join
                          </a>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LIVE TEACHER-PUBLISHED ASSIGNMENTS */}
      {activeTab === "Weekly Assignments" && (
        <div className="rounded-3xl border border-[#FF553B]/30 bg-[#24150F] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">
                Teacher-Published Batch Assignments
              </span>
              <h3 className="text-xl font-extrabold text-white">
                My Batch Assignments ({assignments.length})
              </h3>
            </div>
            <div className="flex gap-2 text-xs">
              <span className="rounded-full bg-[#160F0C] px-3 py-1 text-[#B8AAA0] border border-white/10">
                Pending: {data.kpis.pendingAssignments}
              </span>
              <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-emerald-300 font-semibold">
                Evaluated: {data.kpis.evaluatedAssignments}
              </span>
            </div>
          </div>

          {assignments.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#160F0C] p-5 text-sm text-[#B8AAA0]">
              No teacher assignments have been published for your batch yet. Check below for self-paced module exercises.
            </div>
          ) : (
            <div className="space-y-4">
              {assignments.map((a) => {
                const canSubmit =
                  ["NEW", "PENDING", "OVERDUE", "RESUBMISSION_REQUIRED"].includes(a.status) ||
                  a.allowResubmission;
                return (
                  <div
                    key={a.submissionId}
                    className="rounded-2xl border border-white/15 bg-[#160F0C] p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-[#FF553B]">
                          {a.courseTitle} · {a.batchName} · Faculty: {a.teacherName}
                        </div>
                        <h4 className="mt-1 text-lg font-bold text-[#F5F0E6]">{a.title}</h4>
                        {a.topic && (
                          <div className="text-xs text-[#B8AAA0]">Topic: {a.topic}</div>
                        )}
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          a.status === "EVALUATED"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : a.status === "SUBMITTED" || a.status === "LATE"
                            ? "bg-sky-500/20 text-sky-300"
                            : a.status === "OVERDUE" || a.status === "RESUBMISSION_REQUIRED"
                            ? "bg-red-500/20 text-red-300"
                            : "bg-[#FF553B]/20 text-[#FF553B]"
                        }`}
                      >
                        {a.status}
                      </span>
                    </div>

                    <p className="text-sm text-[#F5F0E6]/90 whitespace-pre-wrap">
                      {a.instructions}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#B8AAA0]">
                      <span>Deadline: {new Date(a.dueDate).toLocaleString()}</span>
                      <span>Total Marks: {a.totalMarks}</span>
                      {a.hasTeacherAttachment && (
                        <button
                          onClick={() => handleDownloadTeacherFile(a.assignmentId)}
                          className="rounded-lg border border-white/20 px-3 py-1 font-semibold text-[#F5F0E6] hover:border-[#FF553B]"
                        >
                          Download {a.attachmentName || "Teacher Resource"}
                        </button>
                      )}
                    </div>

                    {a.status === "EVALUATED" && (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs">
                        <div className="font-bold text-emerald-300">
                          Marks Awarded: {a.marks} / {a.totalMarks}
                        </div>
                        <div className="mt-1 text-[#F5F0E6]">
                          Teacher Feedback: {a.feedback || "Evaluated"}
                        </div>
                      </div>
                    )}

                    {a.status === "RESUBMISSION_REQUIRED" && a.feedback && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                        Resubmission Requested — Feedback: {a.feedback}
                      </div>
                    )}

                    {a.submittedAt && (
                      <div className="rounded-xl border border-white/10 bg-[#24150F] p-3 text-xs text-[#B8AAA0]">
                        <div>
                          Submitted on: <strong className="text-[#F5F0E6]">{new Date(a.submittedAt).toLocaleString()}</strong>
                          {a.submittedFileName ? ` · File: ${a.submittedFileName}` : ""}
                        </div>
                        {a.submissionText && (
                          <div className="mt-1 text-[#F5F0E6]">Notes: {a.submissionText}</div>
                        )}
                      </div>
                    )}

                    {canSubmit && (
                      <div className="space-y-3 border-t border-white/10 pt-3">
                        <textarea
                          rows={2}
                          placeholder="Write answer notes, GitHub/Colab link, or explanation..."
                          value={textMap[a.assignmentId] ?? a.submissionText ?? ""}
                          onChange={(e) =>
                            setTextMap((p) => ({ ...p, [a.assignmentId]: e.target.value }))
                          }
                          className="w-full rounded-xl border border-white/15 bg-[#24150F] px-3 py-2 text-xs text-[#F5F0E6]"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <input
                            type="file"
                            onChange={(e) => handleFileSelect(a.assignmentId, e)}
                            className="text-xs text-[#B8AAA0] file:mr-2 file:rounded-lg file:border-0 file:bg-[#321B12] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#F5F0E6]"
                          />
                          <button
                            type="button"
                            disabled={submittingId === a.assignmentId}
                            onClick={() => handleSubmitAssignment(a.assignmentId)}
                            className="rounded-xl bg-[#FF553B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B] disabled:opacity-50"
                          >
                            {submittingId === a.assignmentId
                              ? "Uploading..."
                              : a.submittedAt
                              ? "Update / Resubmit Assignment"
                              : "Submit Assignment"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* LIVE ATTENDANCE */}
      {activeTab === "Attendance" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 space-y-5">
          <div>
            <span className="text-xs font-bold uppercase text-[#FF553B]">
              Teacher-Synchronized Attendance
            </span>
            <h3 className="text-xl font-extrabold text-white">My Batch Attendance</h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            {[
              ["Attendance Rate", `${data.attendanceSummary.percentage}%`],
              ["Total Classes", data.attendanceSummary.total],
              ["Present / Late", data.attendanceSummary.present],
              ["Absent", data.attendanceSummary.absent],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-2xl border border-white/10 bg-[#160F0C] p-4"
              >
                <div className="text-xs text-[#B8AAA0]">{label}</div>
                <div className="mt-1 text-2xl font-bold text-[#F5F0E6]">{val}</div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                <tr>
                  <th className="py-2 pr-3">Session</th>
                  <th className="py-2 pr-3">Course &amp; Batch</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {data.attendanceSummary.records.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-[#B8AAA0]">
                      No attendance sessions recorded by faculty yet.
                    </td>
                  </tr>
                ) : (
                  data.attendanceSummary.records.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3 font-medium text-[#F5F0E6]">
                        {r.sessionTitle}
                      </td>
                      <td className="py-2.5 pr-3 text-[#B8AAA0]">
                        {r.courseTitle} — {r.batchName}
                      </td>
                      <td className="py-2.5 pr-3 text-[#B8AAA0]">
                        {new Date(r.sessionDate).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 font-bold text-[#FF553B]">{r.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LIVE EXAMS & RESULTS */}
      {activeTab === "Examinations & Results" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 space-y-4">
          <div>
            <span className="text-xs font-bold uppercase text-[#FF553B]">
              Verified Academic Scores
            </span>
            <h3 className="text-xl font-extrabold text-white">
              Examinations &amp; Results ({data.examResults.length})
            </h3>
          </div>

          {data.examResults.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#160F0C] p-6 text-sm text-[#B8AAA0]">
              No examination results published for your account yet.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {data.examResults.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl border border-white/15 bg-[#160F0C] p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#FF553B]">
                      {r.courseTitle}
                    </span>
                    <span className="rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-bold text-emerald-300">
                      Grade {r.grade || "PASS"}
                    </span>
                  </div>
                  <h4 className="mt-1 text-lg font-bold text-[#F5F0E6]">
                    {r.examTitle}
                  </h4>
                  <div className="mt-2 text-sm font-bold text-white">
                    Score: {r.marks} / {r.totalMarks}
                  </div>
                  {r.remarks && (
                    <p className="mt-1 text-xs text-[#B8AAA0]">{r.remarks}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* LIVE FEES & PAYMENTS */}
      {activeTab === "Fees & Payments" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 space-y-4">
          <div>
            <span className="text-xs font-bold uppercase text-[#FF553B]">
              Financial Ledger &amp; Receipts
            </span>
            <h3 className="text-xl font-extrabold text-white">
              Fee Details &amp; Payment History ({data.payments.length})
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                <tr>
                  <th className="py-2 pr-3">Order / Receipt ID</th>
                  <th className="py-2 pr-3">Course</th>
                  <th className="py-2 pr-3">Amount Paid</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {data.payments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-[#B8AAA0]">
                      No payment records found for this student account.
                    </td>
                  </tr>
                ) : (
                  data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-mono text-[#B8AAA0]">
                        {p.orderId}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#F5F0E6]">
                        {p.courseTitle}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-[#F5F0E6]">
                        ₹{Number(p.amountRupees || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-3 text-emerald-300 font-semibold">
                        {p.status}
                      </td>
                      <td className="py-2.5 text-[#B8AAA0]">
                        {new Date(p.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
