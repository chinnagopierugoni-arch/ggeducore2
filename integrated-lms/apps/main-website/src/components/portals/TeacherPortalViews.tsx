"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  portalFetch,
  readFileAsBase64,
  triggerDataDownload,
} from "@/lib/api";
import { useRealtimeSync } from "@/lib/realtime";

interface TeacherAllocation {
  id: string;
  approved: boolean;
  designation?: string;
  subjectModule?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  timetableNote?: string | null;
  courseId: string;
  courseTitle: string;
  courseDuration: string;
  batchId: string;
  batchName: string;
  batchCode?: string;
  batchStartDate?: string;
  batchEndDate?: string | null;
  batchStatus?: string;
  mode?: string;
  schedule: string;
  timetableSlots?: any[];
  studentsCount: number;
  students: {
    enrollmentId: string;
    studentId: string;
    studentCode: string | null;
    fullName: string;
    email: string;
    mobile?: string | null;
  }[];
}

interface TeacherAssignment {
  id: string;
  title: string;
  topic?: string | null;
  instructions: string;
  courseId: string;
  courseTitle: string;
  attachmentName?: string | null;
  hasAttachment: boolean;
  totalMarks: number;
  issueDate: string;
  dueDate: string;
  allowResubmission: boolean;
  allowLate: boolean;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  publishedAt?: string | null;
  batches: { id: string; name: string }[];
  stats: {
    totalStudents: number;
    submitted: number;
    pending: number;
    overdue: number;
    evaluated: number;
  };
}

interface SubmissionRow {
  id: string;
  studentId: string;
  studentCode: string | null;
  studentName: string;
  studentEmail: string;
  batchName: string;
  status: string;
  submissionText?: string | null;
  submittedFileName?: string | null;
  hasFile: boolean;
  submittedAt?: string | null;
  marks?: number | null;
  feedback?: string | null;
  evaluatedAt?: string | null;
}

export default function TeacherPortalViews({
  activeTab,
  onSelectTab,
}: {
  activeTab: string;
  onSelectTab?: (tab: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [approvedByAdmin, setApprovedByAdmin] = useState(false);
  const [teacherInfo, setTeacherInfo] = useState<any>(null);
  const [kpis, setKpis] = useState({
    myCourses: 0,
    myBatches: 0,
    totalStudents: 0,
    activeAssignments: 0,
    pendingSubmissions: 0,
    evaluatedSubmissions: 0,
  });
  const [allocations, setAllocations] = useState<TeacherAllocation[]>([]);
  const [recentSubmissions, setRecentSubmissions] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);

  // Create Assignment Form
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [instructions, setInstructions] = useState("");
  const [totalMarks, setTotalMarks] = useState(100);
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400000);
    return d.toISOString().slice(0, 16);
  });
  const [allowResubmission, setAllowResubmission] = useState(false);
  const [allowLate, setAllowLate] = useState(true);
  const [attachment, setAttachment] = useState<{
    fileName: string;
    mime: string;
    data: string;
  } | null>(null);
  const [creating, setCreating] = useState(false);

  // Study Materials & Timetable
  const [matForm, setMatForm] = useState({
    courseId: "",
    batchId: "",
    title: "",
    description: "",
    materialType: "NOTES",
    resourceUrl: "",
  });
  const [matFile, setMatFile] = useState<{
    fileName: string;
    mime: string;
    data: string;
  } | null>(null);
  const [slotForm, setSlotForm] = useState({
    batchId: "",
    dayOfWeek: "Mon, Wed, Fri",
    startTime: "09:00 AM",
    endTime: "11:00 AM",
    topic: "Live Coding Session",
    meetingUrl: "",
  });

  // Submission Inspection & Evaluation
  const [activeAssignmentId, setActiveAssignmentId] = useState("");
  const [submissionDetail, setSubmissionDetail] = useState<{
    assignment: any;
    summary: any;
    submissions: SubmissionRow[];
  } | null>(null);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [evalTarget, setEvalTarget] = useState<SubmissionRow | null>(null);
  const [evalMarks, setEvalMarks] = useState<string>("90");
  const [evalFeedback, setEvalFeedback] = useState("");
  const [requestResub, setRequestResub] = useState(false);
  const [evaluating, setEvaluating] = useState(false);

  // Attendance & Exam Marking
  const [attBatchId, setAttBatchId] = useState("");
  const [sessionTitle, setSessionTitle] = useState(
    `Class Session - ${new Date().toISOString().slice(0, 10)}`
  );
  const [attMap, setAttMap] = useState<Record<string, "PRESENT" | "ABSENT" | "LATE">>({});
  const [savingAtt, setSavingAtt] = useState(false);

  const [examTitle, setExamTitle] = useState("Module Assessment 1");
  const [examTotalMarks, setExamTotalMarks] = useState(100);
  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));
  const [examMarksMap, setExamMarksMap] = useState<Record<string, string>>({});
  const [savingExam, setSavingExam] = useState(false);

  const approvedAllocations = useMemo(
    () => allocations.filter((a) => a.approved),
    [allocations]
  );

  const uniqueCourses = useMemo(() => {
    const map = new Map<string, { courseId: string; courseTitle: string; duration: string }>();
    for (const a of approvedAllocations) {
      if (!map.has(a.courseId)) {
        map.set(a.courseId, {
          courseId: a.courseId,
          courseTitle: a.courseTitle,
          duration: a.courseDuration,
        });
      }
    }
    return Array.from(map.values());
  }, [approvedAllocations]);

  const hasLoadedRef = useRef(false);

  const loadAll = useCallback(async (force = false) => {
    if (!force && hasLoadedRef.current) {
      setLoading(false);
      return;
    }
    if (!hasLoadedRef.current) setLoading(true);
    setError("");
    try {
      const [dash, assignRes, matRes] = await Promise.all([
        portalFetch("teacher", "/teacher/dashboard"),
        portalFetch("teacher", "/teacher/assignments"),
        portalFetch("teacher", "/teacher/materials"),
      ]);
      setApprovedByAdmin(Boolean(dash.approvedByAdmin));
      setTeacherInfo(dash.teacher || null);
      if (dash.kpis) setKpis(dash.kpis);
      const allocList: TeacherAllocation[] = dash.allocations || [];
      setAllocations(allocList);
      setRecentSubmissions(dash.recentSubmissions || []);
      const assignList: TeacherAssignment[] = assignRes.assignments || [];
      setAssignments(assignList);
      setMaterials(matRes.materials || []);

      const firstApproved = allocList.find((a) => a.approved);
      if (firstApproved) {
        setSelectedCourseId((prev) => prev || firstApproved.courseId);
        setSelectedBatchIds((prev) => (prev.length ? prev : [firstApproved.batchId]));
        setAttBatchId((prev) => prev || firstApproved.batchId);
        setMatForm((prev) => ({
          ...prev,
          courseId: prev.courseId || firstApproved.courseId,
          batchId: prev.batchId || firstApproved.batchId,
        }));
        setSlotForm((prev) => ({ ...prev, batchId: prev.batchId || firstApproved.batchId }));
      }
      if (assignList.length > 0) {
        setActiveAssignmentId((prev) => prev || assignList[0].id);
      }
      hasLoadedRef.current = true;
    } catch (err: any) {
      setError(err?.message || "Failed to load teacher portal data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  useRealtimeSync("teacher", ["batch", "teacher", "student"], () => {
    void loadAll(true);
  });

  const loadSubmissionsForAssignment = useCallback(async (assignmentId: string) => {
    if (!assignmentId) {
      setSubmissionDetail(null);
      return;
    }
    setLoadingSubs(true);
    setError("");
    try {
      const res = await portalFetch(
        "teacher",
        `/teacher/assignments/${assignmentId}/submissions`
      );
      setSubmissionDetail(res);
    } catch (err: any) {
      setError(err?.message || "Could not load submissions");
    } finally {
      setLoadingSubs(false);
    }
  }, []);

  useEffect(() => {
    if (
      (activeTab === "Assignment Submissions" || activeTab === "Overview") &&
      activeAssignmentId
    ) {
      loadSubmissionsForAssignment(activeAssignmentId);
    }
  }, [activeTab, activeAssignmentId, loadSubmissionsForAssignment]);

  const batchesForSelectedCourse = useMemo(
    () => approvedAllocations.filter((a) => a.courseId === selectedCourseId),
    [approvedAllocations, selectedCourseId]
  );

  const selectedAttAllocation = useMemo(
    () => approvedAllocations.find((a) => a.batchId === attBatchId),
    [approvedAllocations, attBatchId]
  );

  useEffect(() => {
    if (selectedAttAllocation) {
      const initAtt: Record<string, "PRESENT" | "ABSENT" | "LATE"> = {};
      const initExam: Record<string, string> = {};
      for (const s of selectedAttAllocation.students) {
        initAtt[s.enrollmentId] = "PRESENT";
        initExam[s.enrollmentId] = "85";
      }
      setAttMap(initAtt);
      setExamMarksMap(initExam);
    }
  }, [selectedAttAllocation]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 5000);
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const encoded = await readFileAsBase64(file);
      setAttachment(encoded);
    } catch (err: any) {
      setError(err?.message || "Attachment error");
    }
  };

  const handleMaterialFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const encoded = await readFileAsBase64(file);
      setMatFile(encoded);
    } catch (err: any) {
      setError(err?.message || "File read error");
    }
  };

  const handlePublishMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!matForm.batchId || !matForm.title.trim()) {
      setError("Select an assigned batch and enter a title.");
      return;
    }
    const alloc = approvedAllocations.find((a) => a.batchId === matForm.batchId);
    try {
      await portalFetch("teacher", "/teacher/materials", {
        method: "POST",
        body: JSON.stringify({
          courseId: alloc?.courseId || matForm.courseId,
          batchId: matForm.batchId,
          title: matForm.title.trim(),
          description: matForm.description.trim(),
          materialType: matForm.materialType,
          resourceUrl: matForm.resourceUrl.trim() || null,
          fileName: matFile?.fileName || null,
          fileMime: matFile?.mime || null,
          fileData: matFile?.data || null,
        }),
      });
      showToast("Study material uploaded and batch students notified!");
      setMatForm((p) => ({ ...p, title: "", description: "", resourceUrl: "" }));
      setMatFile(null);
      await loadAll(true);
    } catch (err: any) {
      setError(err?.message || "Failed to publish material");
    }
  };

  const handleAddTimetableSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotForm.batchId) return;
    try {
      await portalFetch("teacher", "/teacher/timetable", {
        method: "POST",
        body: JSON.stringify(slotForm),
      });
      showToast("Timetable session scheduled for your assigned batch.");
      await loadAll(true);
    } catch (err: any) {
      setError(err?.message || "Failed to schedule class");
    }
  };

  const handleDownloadMaterial = async (materialId: string) => {
    try {
      const file = await portalFetch("teacher", `/files/material/${materialId}`);
      triggerDataDownload(file.fileName || "material.txt", file.data, file.mime);
    } catch (err: any) {
      setError(err?.message || "Download failed");
    }
  };

  const handleCreateAssignment = async (publishNow: boolean) => {
    setError("");
    if (!selectedCourseId || selectedBatchIds.length === 0) {
      setError("Select an Admin-approved course and at least one batch.");
      return;
    }
    if (!title.trim() || !instructions.trim()) {
      setError("Enter both an assignment title and clear student instructions.");
      return;
    }
    setCreating(true);
    try {
      const res = await portalFetch("teacher", "/teacher/assignments", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          topic: topic.trim() || undefined,
          courseId: selectedCourseId,
          batchIds: selectedBatchIds,
          instructions: instructions.trim(),
          attachmentName: attachment?.fileName || null,
          attachmentMime: attachment?.mime || null,
          attachmentData: attachment?.data || null,
          totalMarks: Number(totalMarks) || 100,
          dueDate: new Date(dueDate).toISOString(),
          allowResubmission,
          allowLate,
          publishNow,
        }),
      });
      showToast(
        publishNow
          ? `1 Assignment master created and distributed to ${res.distributedCount} enrolled students.`
          : "Assignment saved as Draft."
      );
      setTitle("");
      setTopic("");
      setInstructions("");
      setAttachment(null);
      await loadAll(true);
      if (res.assignment?.id) {
        setActiveAssignmentId(res.assignment.id);
      }
      if (publishNow && onSelectTab) {
        onSelectTab("Assignment Submissions");
      }
    } catch (err: any) {
      setError(err?.message || "Failed to create assignment");
    } finally {
      setCreating(false);
    }
  };

  const handlePublishDraft = async (assignmentId: string) => {
    setError("");
    try {
      const res = await portalFetch(
        "teacher",
        `/teacher/assignments/${assignmentId}/publish`,
        { method: "POST" }
      );
      showToast(`Published & distributed to ${res.distributedCount} students.`);
      await loadAll(true);
    } catch (err: any) {
      setError(err?.message || "Failed to publish draft");
    }
  };

  const handleDownloadStudentFile = async (submissionId: string) => {
    setError("");
    try {
      const file = await portalFetch(
        "teacher",
        `/files/submission/${submissionId}`
      );
      triggerDataDownload(
        file.fileName || "submission.txt",
        file.data,
        file.mime || "application/octet-stream"
      );
    } catch (err: any) {
      setError(err?.message || "Download failed");
    }
  };

  const handleDownloadAssignmentFile = async (assignmentId: string) => {
    setError("");
    try {
      const file = await portalFetch(
        "teacher",
        `/files/assignment/${assignmentId}`
      );
      triggerDataDownload(
        file.fileName || "resource.txt",
        file.data,
        file.mime || "application/octet-stream"
      );
    } catch (err: any) {
      setError(err?.message || "Download failed");
    }
  };

  const handleEvaluateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalTarget) return;
    setError("");
    setEvaluating(true);
    try {
      await portalFetch(
        "teacher",
        `/teacher/submissions/${evalTarget.id}/evaluate`,
        {
          method: "PATCH",
          body: JSON.stringify({
            marks: requestResub ? undefined : Number(evalMarks),
            feedback: evalFeedback.trim(),
            requestResubmission: requestResub,
          }),
        }
      );
      showToast(
        requestResub
          ? `Resubmission requested for ${evalTarget.studentName}.`
          : `Saved evaluation (${evalMarks} marks) for ${evalTarget.studentName}.`
      );
      setEvalTarget(null);
      setEvalFeedback("");
      await loadSubmissionsForAssignment(activeAssignmentId);
      await loadAll(true);
    } catch (err: any) {
      setError(err?.message || "Evaluation failed");
    } finally {
      setEvaluating(false);
    }
  };

  const handleSaveAttendance = async () => {
    if (!selectedAttAllocation || selectedAttAllocation.students.length === 0) {
      setError("Selected batch has no active students.");
      return;
    }
    setSavingAtt(true);
    setError("");
    try {
      const records = selectedAttAllocation.students.map((s) => ({
        enrollmentId: s.enrollmentId,
        status: attMap[s.enrollmentId] || "PRESENT",
      }));
      const res = await portalFetch("teacher", "/teacher/attendance/bulk", {
        method: "POST",
        body: JSON.stringify({
          batchId: selectedAttAllocation.batchId,
          sessionTitle: sessionTitle.trim() || "Class Session",
          records,
        }),
      });
      showToast(`Attendance saved for ${res.markedCount} students.`);
    } catch (err: any) {
      setError(err?.message || "Failed to save attendance");
    } finally {
      setSavingAtt(false);
    }
  };

  const handlePublishExam = async () => {
    if (!selectedAttAllocation || selectedAttAllocation.students.length === 0) {
      setError("Selected batch has no active students.");
      return;
    }
    setSavingExam(true);
    setError("");
    try {
      const results = selectedAttAllocation.students.map((s) => ({
        enrollmentId: s.enrollmentId,
        studentId: s.studentId,
        marks: Math.max(0, Math.min(Number(examTotalMarks) || 100, Number(examMarksMap[s.enrollmentId] || 0))),
        remarks: "Evaluated by faculty",
      }));
      await portalFetch("teacher", "/teacher/exams", {
        method: "POST",
        body: JSON.stringify({
          courseId: selectedAttAllocation.courseId,
          batchId: selectedAttAllocation.batchId,
          title: examTitle.trim(),
          totalMarks: Number(examTotalMarks) || 100,
          examDate: new Date(examDate).toISOString(),
          results,
        }),
      });
      showToast(`Exam "${examTitle}" and ${results.length} results published.`);
    } catch (err: any) {
      setError(err?.message || "Failed to publish exam");
    } finally {
      setSavingExam(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-white/15 bg-[#24150F] p-8 text-sm text-[#B8AAA0]">
        Loading Teacher Portal workspace from live backend...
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

      {!approvedByAdmin && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm text-amber-200">
          <strong>Awaiting Academic Admin Batch Allocation:</strong> Your faculty account was registered in HRM. Academic Admin must allocate your courses and monthly batches before your student lists, assignments, and study materials unlock.
        </div>
      )}

      {/* OVERVIEW */}
      {activeTab === "Overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
            {[
              ["Assigned Courses", kpis.myCourses],
              ["Assigned Batches", kpis.myBatches],
              ["Assigned Students", kpis.totalStudents],
              ["Published Assignments", kpis.activeAssignments],
              ["Pending Evaluations", kpis.pendingSubmissions],
              ["Evaluated Work", kpis.evaluatedSubmissions],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-2xl border border-white/15 bg-[#24150F] p-4"
              >
                <div className="text-xs font-medium uppercase tracking-wider text-[#B8AAA0]">
                  {label}
                </div>
                <div className="mt-2 text-2xl font-bold text-[#F5F0E6]">{value}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#F5F0E6]">
                  My Approved Courses &amp; Monthly Batches
                </h3>
                {onSelectTab && approvedByAdmin && (
                  <button
                    onClick={() => onSelectTab("Create Assignment")}
                    className="rounded-lg bg-[#FF553B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                  >
                    + Create Assignment
                  </button>
                )}
              </div>
              {teacherInfo && (
                <p className="mt-1 text-xs text-[#B8AAA0]">
                  Faculty: {teacherInfo.fullName} · ID: {teacherInfo.teacherCode} · Expertise:{" "}
                  {teacherInfo.specialization}
                </p>
              )}
              <div className="mt-4 space-y-3">
                {allocations.length === 0 ? (
                  <p className="text-sm text-[#B8AAA0]">
                    No monthly batches assigned yet. Ask Academic Admin to allocate your batch.
                  </p>
                ) : (
                  allocations.map((a) => (
                    <div
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#160F0C] px-4 py-3"
                    >
                      <div>
                        <div className="font-semibold text-[#F5F0E6]">
                          {a.courseTitle} — {a.batchName} ({a.designation || "PRIMARY"})
                        </div>
                        <div className="text-xs text-[#B8AAA0]">
                          Start:{" "}
                          {a.batchStartDate
                            ? new Date(a.batchStartDate).toLocaleDateString()
                            : "Scheduled"}{" "}
                          · {a.schedule} · {a.studentsCount} Students
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          a.approved
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {a.approved ? "Admin Approved" : "Awaiting Approval"}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#F5F0E6]">
                  Recent Student Submissions
                </h3>
                {onSelectTab && (
                  <button
                    onClick={() => onSelectTab("Assignment Submissions")}
                    className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-[#F5F0E6] hover:bg-white/5"
                  >
                    Evaluate All →
                  </button>
                )}
              </div>
              <div className="mt-4 space-y-3">
                {recentSubmissions.length === 0 ? (
                  <p className="text-sm text-[#B8AAA0]">
                    No student submissions received yet.
                  </p>
                ) : (
                  recentSubmissions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#160F0C] px-4 py-3 text-sm"
                    >
                      <div>
                        <div className="font-medium text-[#F5F0E6]">
                          {s.studentName}{" "}
                          <span className="text-xs text-[#B8AAA0]">
                            ({s.studentCode || "Student"})
                          </span>
                        </div>
                        <div className="text-xs text-[#B8AAA0]">
                          Submitted:{" "}
                          {s.submittedAt
                            ? new Date(s.submittedAt).toLocaleString()
                            : "—"}
                        </div>
                      </div>
                      <span className="rounded-full bg-[#321B12] px-2.5 py-1 text-xs font-semibold text-[#FF553B]">
                        {s.status}
                        {typeof s.marks === "number" ? ` · ${s.marks}` : ""}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MY COURSES & BATCHES */}
      {activeTab === "My Courses & Batches" && (
        <div className="space-y-6">
          {allocations.length === 0 ? (
            <div className="rounded-2xl border border-white/15 bg-[#24150F] p-8 text-sm text-[#B8AAA0]">
              No courses or monthly batches have been allocated to your account yet.
            </div>
          ) : (
            allocations.map((alloc) => (
              <div
                key={alloc.id}
                className="rounded-2xl border border-white/15 bg-[#24150F] p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#FF553B]">
                      {alloc.courseTitle} ({alloc.courseDuration}) · {alloc.designation || "PRIMARY"}
                    </div>
                    <h3 className="mt-1 text-xl font-bold text-[#F5F0E6]">
                      {alloc.batchName}{" "}
                      {alloc.batchCode ? (
                        <span className="text-xs font-mono text-[#B8AAA0]">({alloc.batchCode})</span>
                      ) : null}
                    </h3>
                    <p className="text-xs text-[#B8AAA0]">
                      Start:{" "}
                      {alloc.batchStartDate
                        ? new Date(alloc.batchStartDate).toLocaleDateString()
                        : "—"}{" "}
                      · End:{" "}
                      {alloc.batchEndDate
                        ? new Date(alloc.batchEndDate).toLocaleDateString()
                        : "Ongoing"}{" "}
                      · Mode: {alloc.mode || "ONLINE"} · {alloc.timetableNote || alloc.schedule}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        alloc.approved
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {alloc.approved ? "Approved by Admin" : "Pending Admin Approval"}
                    </span>
                    {alloc.approved && onSelectTab && (
                      <button
                        onClick={() => {
                          setSelectedCourseId(alloc.courseId);
                          setSelectedBatchIds([alloc.batchId]);
                          onSelectTab("Create Assignment");
                        }}
                        className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                      >
                        Publish Assignment to Batch
                      </button>
                    )}
                  </div>
                </div>

                {alloc.approved ? (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-white/10 text-xs uppercase text-[#B8AAA0]">
                        <tr>
                          <th className="py-2 pr-4">Student ID</th>
                          <th className="py-2 pr-4">Name</th>
                          <th className="py-2 pr-4">Email</th>
                          <th className="py-2 pr-4">Mobile</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {alloc.students.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-4 text-[#B8AAA0]">
                              No active students enrolled in this batch yet.
                            </td>
                          </tr>
                        ) : (
                          alloc.students.map((st) => (
                            <tr key={st.enrollmentId}>
                              <td className="py-2.5 pr-4 font-mono text-xs text-[#FF553B]">
                                {st.studentCode || "STU"}
                              </td>
                              <td className="py-2.5 pr-4 font-medium text-[#F5F0E6]">
                                {st.fullName}
                              </td>
                              <td className="py-2.5 pr-4 text-[#B8AAA0]">{st.email}</td>
                              <td className="py-2.5 pr-4 text-[#B8AAA0]">
                                {st.mobile || "—"}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-amber-200/80">
                    Student roster and assignment publishing unlock once Admin approves this allocation.
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TIMETABLE & STUDY MATERIALS */}
      {activeTab === "Timetable & Materials" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handlePublishMaterial}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-lg font-bold text-[#F5F0E6]">
                Upload Course Study Materials (PDF / Notes / Video / Link)
              </h3>
              <select
                value={matForm.batchId}
                onChange={(e) => setMatForm((p) => ({ ...p, batchId: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {approvedAllocations.map((a) => (
                  <option key={a.batchId} value={a.batchId}>
                    {a.courseTitle} — {a.batchName}
                  </option>
                ))}
              </select>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  placeholder="Material Title (e.g., Week 1 Notes PDF)"
                  value={matForm.title}
                  onChange={(e) => setMatForm((p) => ({ ...p, title: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <select
                  value={matForm.materialType}
                  onChange={(e) => setMatForm((p) => ({ ...p, materialType: e.target.value }))}
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                >
                  <option value="NOTES">NOTES</option>
                  <option value="PDF">PDF</option>
                  <option value="VIDEO">VIDEO</option>
                  <option value="LINK">EXTERNAL LINK</option>
                </select>
              </div>
              <input
                placeholder="Resource URL (for videos / external docs)"
                value={matForm.resourceUrl}
                onChange={(e) => setMatForm((p) => ({ ...p, resourceUrl: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <textarea
                rows={2}
                placeholder="Summary / instructions for students..."
                value={matForm.description}
                onChange={(e) => setMatForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                type="file"
                onChange={handleMaterialFileUpload}
                className="block w-full text-xs text-[#B8AAA0] file:mr-2 file:rounded-lg file:border-0 file:bg-[#321B12] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#F5F0E6]"
              />
              <button
                type="submit"
                disabled={!approvedByAdmin}
                className="rounded-xl bg-[#FF553B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B] disabled:opacity-50"
              >
                Upload &amp; Notify Batch Students
              </button>
            </form>

            <form
              onSubmit={handleAddTimetableSlot}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3"
            >
              <h3 className="text-lg font-bold text-[#F5F0E6]">
                Batch Timetable Manager
              </h3>
              <select
                value={slotForm.batchId}
                onChange={(e) => setSlotForm((p) => ({ ...p, batchId: e.target.value }))}
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {approvedAllocations.map((a) => (
                  <option key={a.batchId} value={a.batchId}>
                    {a.courseTitle} — {a.batchName}
                  </option>
                ))}
              </select>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  value={slotForm.dayOfWeek}
                  onChange={(e) => setSlotForm((p) => ({ ...p, dayOfWeek: e.target.value }))}
                  placeholder="Days (Mon-Fri)"
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  value={slotForm.startTime}
                  onChange={(e) => setSlotForm((p) => ({ ...p, startTime: e.target.value }))}
                  placeholder="Start (9:00 AM)"
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  value={slotForm.endTime}
                  onChange={(e) => setSlotForm((p) => ({ ...p, endTime: e.target.value }))}
                  placeholder="End (11:00 AM)"
                  className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
              </div>
              <input
                value={slotForm.topic}
                onChange={(e) => setSlotForm((p) => ({ ...p, topic: e.target.value }))}
                placeholder="Session Topic"
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                value={slotForm.meetingUrl}
                onChange={(e) => setSlotForm((p) => ({ ...p, meetingUrl: e.target.value }))}
                placeholder="Live Classroom Link (optional)"
                className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <button
                type="submit"
                disabled={!approvedByAdmin}
                className="rounded-xl border border-[#FF553B] px-5 py-2 text-xs font-semibold text-[#FF553B] hover:bg-[#FF553B]/10"
              >
                Add Class Timetable Slot
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              Published Study Materials ({materials.length})
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              {materials.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-white/10 bg-[#160F0C] p-4 text-xs flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-[#FF553B]">
                      {m.materialType} · {m.courseTitle} ({m.batchName})
                    </div>
                    <div className="font-semibold text-sm text-[#F5F0E6] mt-0.5">
                      {m.title}
                    </div>
                    {m.description && (
                      <p className="text-[#B8AAA0] mt-1">{m.description}</p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    {m.hasFile && (
                      <button
                        onClick={() => handleDownloadMaterial(m.id)}
                        className="rounded-lg bg-[#FF553B] px-3 py-1 font-semibold text-white"
                      >
                        Download
                      </button>
                    )}
                    {m.resourceUrl && (
                      <a
                        href={m.resourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-white/20 px-3 py-1 text-center text-[#F5F0E6]"
                      >
                        Open Link
                      </a>
                    )}
                  </div>
                </div>
              ))}
              {materials.length === 0 && (
                <p className="text-sm text-[#B8AAA0]">No study materials uploaded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CREATE ASSIGNMENT (ONE MASTER RECORD -> MANY STUDENTS) */}
      {activeTab === "Create Assignment" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 rounded-2xl border border-white/15 bg-[#24150F] p-6 lg:col-span-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#FF553B]">
                One-to-Many Batch Distribution
              </div>
              <h3 className="mt-1 text-xl font-bold text-[#F5F0E6]">
                Create Assignment Once — Distribute to Every Enrolled Student
              </h3>
              <p className="mt-1 text-xs text-[#B8AAA0]">
                The system saves one Assignment master record and generates an independent submission tracking record for every active student in the selected batch(es).
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-[#B8AAA0]">
                  Approved Course
                </label>
                <select
                  value={selectedCourseId}
                  onChange={(e) => {
                    const cId = e.target.value;
                    setSelectedCourseId(cId);
                    const matching = approvedAllocations
                      .filter((a) => a.courseId === cId)
                      .map((a) => a.batchId);
                    setSelectedBatchIds(matching.slice(0, 1));
                  }}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2.5 text-sm text-[#F5F0E6] outline-none focus:border-[#FF553B]"
                >
                  <option value="">Select approved course...</option>
                  {uniqueCourses.map((c) => (
                    <option key={c.courseId} value={c.courseId}>
                      {c.courseTitle}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-[#B8AAA0]">
                  Topic / Module
                </label>
                <input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Week 3 · Python OOP & File Handling"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2.5 text-sm text-[#F5F0E6] outline-none focus:border-[#FF553B]"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-[#B8AAA0]">
                Target Batch(es)
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {batchesForSelectedCourse.length === 0 ? (
                  <span className="text-xs text-[#B8AAA0]">
                    No approved batches available for this course.
                  </span>
                ) : (
                  batchesForSelectedCourse.map((b) => {
                    const active = selectedBatchIds.includes(b.batchId);
                    return (
                      <button
                        type="button"
                        key={b.batchId}
                        onClick={() =>
                          setSelectedBatchIds((prev) =>
                            prev.includes(b.batchId)
                              ? prev.filter((x) => x !== b.batchId)
                              : [...prev, b.batchId]
                          )
                        }
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                          active
                            ? "border-[#FF553B] bg-[#FF553B]/20 text-[#F5F0E6]"
                            : "border-white/15 bg-[#160F0C] text-[#B8AAA0]"
                        }`}
                      >
                        {b.batchName} ({b.studentsCount} students)
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-[#B8AAA0]">
                Assignment Title
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Build a Student Management System"
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2.5 text-sm text-[#F5F0E6] outline-none focus:border-[#FF553B]"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-[#B8AAA0]">
                Detailed Instructions &amp; Deliverables
              </label>
              <textarea
                rows={4}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Describe acceptance criteria, files expected, and evaluation rubric..."
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2.5 text-sm text-[#F5F0E6] outline-none focus:border-[#FF553B]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium text-[#B8AAA0]">
                  Total Marks
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={totalMarks}
                  onChange={(e) => setTotalMarks(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2.5 text-sm text-[#F5F0E6] outline-none focus:border-[#FF553B]"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-[#B8AAA0]">
                  Submission Deadline
                </label>
                <input
                  type="datetime-local"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2.5 text-sm text-[#F5F0E6] outline-none focus:border-[#FF553B]"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-[#B8AAA0]">
                  Reference Material (PDF/DOC/PPT/ZIP)
                </label>
                <input
                  type="file"
                  onChange={handleAttachmentUpload}
                  className="mt-1 block w-full text-xs text-[#B8AAA0] file:mr-2 file:rounded-lg file:border-0 file:bg-[#321B12] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#F5F0E6]"
                />
                {attachment && (
                  <p className="mt-1 text-[11px] text-emerald-300">
                    Attached: {attachment.fileName}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-1 text-xs text-[#F5F0E6]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={allowResubmission}
                  onChange={(e) => setAllowResubmission(e.target.checked)}
                />
                Allow Student Resubmission
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={allowLate}
                  onChange={(e) => setAllowLate(e.target.checked)}
                />
                Accept Late Submissions
              </label>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                disabled={creating || !approvedByAdmin}
                onClick={() => handleCreateAssignment(true)}
                className="rounded-xl bg-[#FF553B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#F46A4B] disabled:opacity-50"
              >
                {creating ? "Publishing..." : "Publish Assignment to Selected Batches"}
              </button>
              <button
                type="button"
                disabled={creating || !approvedByAdmin}
                onClick={() => handleCreateAssignment(false)}
                className="rounded-xl border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#F5F0E6] hover:bg-white/5 disabled:opacity-50"
              >
                Save as Draft
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="text-lg font-semibold text-[#F5F0E6]">
              Created Assignments ({assignments.length})
            </h3>
            <div className="mt-4 space-y-3">
              {assignments.length === 0 ? (
                <p className="text-sm text-[#B8AAA0]">No assignments created yet.</p>
              ) : (
                assignments.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-white/10 bg-[#160F0C] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#F5F0E6]">{a.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          a.status === "PUBLISHED"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {a.status}
                      </span>
                    </div>
                    <div className="mt-1 text-[#B8AAA0]">
                      {a.courseTitle} · {a.batches.map((b) => b.name).join(", ")}
                    </div>
                    <div className="mt-1 text-[#B8AAA0]">
                      Distributed: {a.stats.totalStudents} · Submitted: {a.stats.submitted}
                    </div>
                    <div className="mt-2 flex gap-2">
                      {a.status === "DRAFT" && (
                        <button
                          onClick={() => handlePublishDraft(a.id)}
                          className="rounded-lg bg-[#FF553B] px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          Publish Now
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setActiveAssignmentId(a.id);
                          onSelectTab?.("Assignment Submissions");
                        }}
                        className="rounded-lg border border-white/20 px-2.5 py-1 text-[11px] text-[#F5F0E6]"
                      >
                        View Submissions
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ASSIGNMENT SUBMISSIONS & INDIVIDUAL EVALUATION */}
      {activeTab === "Assignment Submissions" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold uppercase text-[#FF553B]">
                  Individual Student Submission Tracking
                </div>
                <h3 className="mt-1 text-lg font-bold text-[#F5F0E6]">
                  Select Assignment to Inspect &amp; Evaluate
                </h3>
              </div>
              <select
                value={activeAssignmentId}
                onChange={(e) => setActiveAssignmentId(e.target.value)}
                className="min-w-[260px] rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-sm text-[#F5F0E6] outline-none focus:border-[#FF553B]"
              >
                <option value="">Choose an assignment...</option>
                {assignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({a.courseTitle} · {a.stats.submitted}/{a.stats.totalStudents} submitted)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingSubs ? (
            <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6 text-sm text-[#B8AAA0]">
              Loading batch submissions...
            </div>
          ) : submissionDetail ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-5">
                {[
                  ["Assigned", submissionDetail.summary.totalAssigned],
                  ["Submitted", submissionDetail.summary.submitted],
                  ["Pending", submissionDetail.summary.pending],
                  ["Overdue", submissionDetail.summary.overdue],
                  ["Evaluated", submissionDetail.summary.evaluated],
                ].map(([label, val]) => (
                  <div
                    key={String(label)}
                    className="rounded-xl border border-white/15 bg-[#24150F] p-4"
                  >
                    <div className="text-xs text-[#B8AAA0]">{label}</div>
                    <div className="mt-1 text-xl font-bold text-[#F5F0E6]">{val}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-lg font-semibold text-[#F5F0E6]">
                      {submissionDetail.assignment.title}
                    </h4>
                    <p className="text-xs text-[#B8AAA0]">
                      {submissionDetail.assignment.courseTitle} · Batches:{" "}
                      {submissionDetail.assignment.batches.join(", ")} · Max Marks:{" "}
                      {submissionDetail.assignment.totalMarks} · Due:{" "}
                      {new Date(submissionDetail.assignment.dueDate).toLocaleString()}
                    </p>
                  </div>
                  {assignments.find((x) => x.id === activeAssignmentId)?.hasAttachment && (
                    <button
                      onClick={() => handleDownloadAssignmentFile(activeAssignmentId)}
                      className="rounded-xl border border-white/20 px-3 py-1.5 text-xs font-medium text-[#F5F0E6] hover:bg-white/5"
                    >
                      Download Question Resource
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-white/10 text-xs uppercase text-[#B8AAA0]">
                      <tr>
                        <th className="py-2 pr-4">Student ID</th>
                        <th className="py-2 pr-4">Student Name</th>
                        <th className="py-2 pr-4">Batch</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2 pr-4">Work / File</th>
                        <th className="py-2 pr-4">Marks</th>
                        <th className="py-2 pr-4">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {submissionDetail.submissions.map((row) => (
                        <tr key={row.id}>
                          <td className="py-3 pr-4 font-mono text-xs text-[#FF553B]">
                            {row.studentCode || "STU"}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-medium text-[#F5F0E6]">
                              {row.studentName}
                            </div>
                            <div className="text-xs text-[#B8AAA0]">
                              {row.studentEmail}
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-xs text-[#B8AAA0]">
                            {row.batchName || "—"}
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                row.status === "EVALUATED"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : row.status === "SUBMITTED" || row.status === "LATE"
                                  ? "bg-sky-500/20 text-sky-300"
                                  : row.status === "OVERDUE"
                                  ? "bg-red-500/20 text-red-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-xs text-[#B8AAA0]">
                            {row.submissionText && (
                              <p className="max-w-xs truncate text-[#F5F0E6]">
                                &ldquo;{row.submissionText}&rdquo;
                              </p>
                            )}
                            {row.hasFile && (
                              <button
                                onClick={() => handleDownloadStudentFile(row.id)}
                                className="mt-1 inline-block font-semibold text-[#FF553B] underline"
                              >
                                Download {row.submittedFileName || "file"}
                              </button>
                            )}
                            {!row.submissionText && !row.hasFile && "Not submitted yet"}
                          </td>
                          <td className="py-3 pr-4 font-semibold text-[#F5F0E6]">
                            {typeof row.marks === "number"
                              ? `${row.marks} / ${submissionDetail.assignment.totalMarks}`
                              : "—"}
                            {row.feedback && (
                              <div className="max-w-[180px] truncate text-xs font-normal text-[#B8AAA0]">
                                {row.feedback}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            <button
                              onClick={() => {
                                setEvalTarget(row);
                                setEvalMarks(
                                  typeof row.marks === "number"
                                    ? String(row.marks)
                                    : String(submissionDetail.assignment.totalMarks)
                                );
                                setEvalFeedback(row.feedback || "");
                                setRequestResub(false);
                              }}
                              className="rounded-lg bg-[#FF553B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                            >
                              Evaluate
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/15 bg-[#24150F] p-8 text-sm text-[#B8AAA0]">
              Publish an assignment first to track and evaluate student submissions.
            </div>
          )}

          {evalTarget && submissionDetail && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <form
                onSubmit={handleEvaluateSubmit}
                className="w-full max-w-lg space-y-4 rounded-2xl border border-white/15 bg-[#24150F] p-6"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-lg font-bold text-[#F5F0E6]">
                    Evaluate: {evalTarget.studentName}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setEvalTarget(null)}
                    className="text-xs text-[#B8AAA0] hover:text-white"
                  >
                    Close ✕
                  </button>
                </div>

                {evalTarget.submissionText && (
                  <div className="rounded-xl border border-white/10 bg-[#160F0C] p-3 text-xs text-[#F5F0E6]">
                    <div className="mb-1 text-[#B8AAA0]">Student Answer / Notes:</div>
                    {evalTarget.submissionText}
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs text-[#F5F0E6]">
                  <input
                    type="checkbox"
                    checked={requestResub}
                    onChange={(e) => setRequestResub(e.target.checked)}
                  />
                  Request Resubmission (do not finalize marks)
                </label>

                {!requestResub && (
                  <div>
                    <label className="text-xs text-[#B8AAA0]">
                      Marks (0 – {submissionDetail.assignment.totalMarks})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={submissionDetail.assignment.totalMarks}
                      required
                      value={evalMarks}
                      onChange={(e) => setEvalMarks(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-sm text-[#F5F0E6]"
                    />
                  </div>
                )}

                <div>
                  <label className="text-xs text-[#B8AAA0]">Teacher Feedback</label>
                  <textarea
                    required
                    rows={3}
                    value={evalFeedback}
                    onChange={(e) => setEvalFeedback(e.target.value)}
                    placeholder="Provide clear individual feedback for this student..."
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-sm text-[#F5F0E6]"
                  />
                </div>

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setEvalTarget(null)}
                    className="rounded-xl border border-white/20 px-4 py-2 text-xs text-[#F5F0E6]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={evaluating}
                    className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                  >
                    {evaluating ? "Saving..." : "Save & Notify Student"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* ATTENDANCE & EXAMS */}
      {activeTab === "Attendance & Exams" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5">
            <label className="text-xs font-medium text-[#B8AAA0]">
              Select Approved Batch
            </label>
            <select
              value={attBatchId}
              onChange={(e) => setAttBatchId(e.target.value)}
              className="mt-1 block w-full max-w-md rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-sm text-[#F5F0E6]"
            >
              {approvedAllocations.map((a) => (
                <option key={a.batchId} value={a.batchId}>
                  {a.courseTitle} — {a.batchName} ({a.studentsCount} students)
                </option>
              ))}
            </select>
          </div>

          {selectedAttAllocation ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4">
                <h3 className="text-lg font-bold text-[#F5F0E6]">
                  Mark Class Attendance
                </h3>
                <input
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  placeholder="Session title (e.g., Lecture 04 - APIs)"
                  className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-sm text-[#F5F0E6]"
                />
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {selectedAttAllocation.students.map((st) => (
                    <div
                      key={st.enrollmentId}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#160F0C] px-3 py-2 text-sm"
                    >
                      <span className="text-[#F5F0E6]">
                        {st.fullName}{" "}
                        <span className="text-xs text-[#B8AAA0]">({st.studentCode})</span>
                      </span>
                      <select
                        value={attMap[st.enrollmentId] || "PRESENT"}
                        onChange={(e) =>
                          setAttMap((prev) => ({
                            ...prev,
                            [st.enrollmentId]: e.target.value as any,
                          }))
                        }
                        className="rounded-lg border border-white/15 bg-[#24150F] px-2 py-1 text-xs text-[#F5F0E6]"
                      >
                        <option value="PRESENT">PRESENT</option>
                        <option value="LATE">LATE</option>
                        <option value="ABSENT">ABSENT</option>
                      </select>
                    </div>
                  ))}
                </div>
                <button
                  onClick={handleSaveAttendance}
                  disabled={savingAtt}
                  className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                >
                  {savingAtt ? "Saving..." : "Submit Batch Attendance"}
                </button>
              </div>

              <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4">
                <h3 className="text-lg font-bold text-[#F5F0E6]">
                  Publish Exam &amp; Student Marks
                </h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    value={examTitle}
                    onChange={(e) => setExamTitle(e.target.value)}
                    placeholder="Exam Title"
                    className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-sm text-[#F5F0E6]"
                  />
                  <input
                    type="number"
                    min={1}
                    value={examTotalMarks}
                    onChange={(e) => setExamTotalMarks(Number(e.target.value))}
                    placeholder="Max Marks"
                    className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-sm text-[#F5F0E6]"
                  />
                  <input
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-sm text-[#F5F0E6]"
                  />
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {selectedAttAllocation.students.map((st) => (
                    <div
                      key={st.enrollmentId}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#160F0C] px-3 py-2 text-sm"
                    >
                      <span className="text-[#F5F0E6]">{st.fullName}</span>
                      <input
                        type="number"
                        min={0}
                        max={examTotalMarks}
                        value={examMarksMap[st.enrollmentId] ?? "0"}
                        onChange={(e) =>
                          setExamMarksMap((prev) => ({
                            ...prev,
                            [st.enrollmentId]: e.target.value,
                          }))
                        }
                        className="w-24 rounded-lg border border-white/15 bg-[#24150F] px-2 py-1 text-right text-xs text-[#F5F0E6]"
                      />
                    </div>
                  ))}
                </div>
                <button
                  onClick={handlePublishExam}
                  disabled={savingExam}
                  className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                >
                  {savingExam ? "Publishing..." : "Publish Exam Results"}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/15 bg-[#24150F] p-8 text-sm text-[#B8AAA0]">
              Select an Admin-approved batch to mark attendance or exam results.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
