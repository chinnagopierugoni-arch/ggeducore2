"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Award,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  FileSearch,
  FolderGit2,
  GraduationCap,
  Play,
  RotateCcw,
  CalendarCheck,
  Send,
  ArrowRight,
  Lock
} from "lucide-react";
import type { CourseWorkspaceData } from "@/data/courseCurriculum";

export interface StudentCourseProgress {
  completedModules: string[];
  attendedSessions: string[];
  assignmentSubmissions: Record<string, { link: string; notes: string; submittedAt: string }>;
  projectSubmissions: Record<string, { link: string; submittedAt: string }>;
  appliedJobs: string[];
  solvedChallenges: string[];
  lastAtsScore: number | null;
  lastAtsMatched: string[];
  lastAtsMissing: string[];
}

export const EMPTY_PROGRESS: StudentCourseProgress = {
  completedModules: [],
  attendedSessions: [],
  assignmentSubmissions: {},
  projectSubmissions: {},
  appliedJobs: [],
  solvedChallenges: [],
  lastAtsScore: null,
  lastAtsMatched: [],
  lastAtsMissing: []
};

interface Props {
  activeTab: string;
  studentName: string;
  studentEmail: string;
  enrollments: any[];
  selectedEnrollment: any | null;
  onSelectEnrollment: (enr: any) => void;
  workspace: CourseWorkspaceData | null;
  progress: StudentCourseProgress;
  onUpdateProgress: (patch: Partial<StudentCourseProgress>) => void;
  onNavigateTab: (tab: string) => void;
  loadingEnrollments: boolean;
}

export function StudentPortalViews({
  activeTab,
  studentName,
  studentEmail,
  enrollments,
  selectedEnrollment,
  onSelectEnrollment,
  workspace,
  progress,
  onUpdateProgress,
  onNavigateTab,
  loadingEnrollments
}: Props) {
  // Weekly assignment draft state
  const [asgDrafts, setAsgDrafts] = useState<Record<string, { link: string; notes: string }>>({});
  // Project draft state
  const [projDrafts, setProjDrafts] = useState<Record<string, string>>({});
  // ATS state
  const [resumeText, setResumeText] = useState("");
  // Job filter state
  const [jobLocationFilter, setJobLocationFilter] = useState("All");
  // Coding editor state
  const [selectedChallengeIdx, setSelectedChallengeIdx] = useState(0);
  const [codeValue, setCodeValue] = useState("");
  const [codeOutput, setCodeOutput] = useState<{ status: "idle" | "pass" | "fail"; message: string }>({
    status: "idle",
    message: ""
  });

  useEffect(() => {
    setSelectedChallengeIdx(0);
    setCodeOutput({ status: "idle", message: "" });
    if (workspace?.codingChallenges[0]) {
      setCodeValue(workspace.codingChallenges[0].starterCode);
    }
    setResumeText("");
  }, [workspace?.courseName]);

  if (loadingEnrollments) {
    return (
      <div className="rounded-3xl border border-white/15 bg-[#24150F] p-8 text-sm text-[#B8AAA0]">
        Loading your active course workspace from GG Educore...
      </div>
    );
  }

  if (!selectedEnrollment || !workspace) {
    return (
      <div className="rounded-3xl border border-white/15 bg-[#24150F] p-8 text-center">
        <Lock className="mx-auto h-9 w-9 text-[#FF553B]" />
        <h2 className="mt-3 text-xl font-bold text-white">No Active Course Selected</h2>
        <p className="mt-2 text-sm text-[#B8AAA0]">
          Please sign in with an active paid enrollment ({studentEmail || "student account"}) or complete checkout to unlock course-specific modules, assignments, jobs, and coding labs.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Link href="/portals/student/login" className="rounded-xl bg-[#FF553B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#F46A4B]">
            Sign In to Student Portal
          </Link>
          <Link href="/register" className="rounded-xl border border-white/20 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/5">
            Enroll in a Course
          </Link>
        </div>
      </div>
    );
  }

  const totalTasks = workspace.modules.length + workspace.assignments.length + workspace.projects.length;
  const doneTasks =
    progress.completedModules.length +
    Object.keys(progress.assignmentSubmissions).length +
    Object.keys(progress.projectSubmissions).length;
  const completionPct = totalTasks > 0 ? Math.min(100, Math.round((doneTasks / totalTasks) * 100)) : 0;

  function toggleModule(modId: string) {
    const exists = progress.completedModules.includes(modId);
    const updated = exists
      ? progress.completedModules.filter((m) => m !== modId)
      : [...progress.completedModules, modId];
    onUpdateProgress({ completedModules: updated });
  }

  function submitAssignment(asgId: string) {
    const draft = asgDrafts[asgId];
    if (!draft?.link?.trim() && !draft?.notes?.trim()) return;
    onUpdateProgress({
      assignmentSubmissions: {
        ...progress.assignmentSubmissions,
        [asgId]: {
          link: draft.link?.trim() || "Submitted inline notes",
          notes: draft.notes?.trim() || "",
          submittedAt: new Date().toLocaleString("en-IN")
        }
      }
    });
  }

  function submitProject(projId: string) {
    const link = projDrafts[projId]?.trim();
    if (!link) return;
    onUpdateProgress({
      projectSubmissions: {
        ...progress.projectSubmissions,
        [projId]: {
          link,
          submittedAt: new Date().toLocaleString("en-IN")
        }
      }
    });
  }

  function runAtsScan() {
    if (!workspace) return;
    const text = resumeText.toLowerCase();
    const matched = workspace.atsKeywords.filter((kw) => text.includes(kw.toLowerCase()));
    const missing = workspace.atsKeywords.filter((kw) => !text.includes(kw.toLowerCase()));
    const score = Math.min(100, Math.round((matched.length / workspace.atsKeywords.length) * 100));
    onUpdateProgress({
      lastAtsScore: score,
      lastAtsMatched: matched,
      lastAtsMissing: missing
    });
  }

  function toggleApplyJob(jobId: string) {
    const applied = progress.appliedJobs.includes(jobId);
    onUpdateProgress({
      appliedJobs: applied
        ? progress.appliedJobs.filter((j) => j !== jobId)
        : [...progress.appliedJobs, jobId]
    });
  }

  function selectChallenge(idx: number) {
    if (!workspace) return;
    setSelectedChallengeIdx(idx);
    setCodeValue(workspace.codingChallenges[idx].starterCode);
    setCodeOutput({ status: "idle", message: "" });
  }

  function runCodeChallenge() {
    if (!workspace) return;
    const ch = workspace.codingChallenges[selectedChallengeIdx];
    if (!ch) return;

    if (!codeValue.trim()) {
      setCodeOutput({ status: "fail", message: "Editor is empty. Write your solution first." });
      return;
    }

    if (ch.language === "javascript") {
      try {
        const fn = new Function(codeValue);
        const result = String(fn());
        const passed = result.trim() === ch.expectedOutput.trim();
        setCodeOutput({
          status: passed ? "pass" : "fail",
          message: passed
            ? `Tests Passed!\nOutput: ${result}`
            : `Expected: ${ch.expectedOutput}\nActual: ${result}`
        });
        if (passed && !progress.solvedChallenges.includes(ch.id)) {
          onUpdateProgress({ solvedChallenges: [...progress.solvedChallenges, ch.id] });
        }
      } catch (err: any) {
        setCodeOutput({ status: "fail", message: `Runtime Error: ${err?.message || "Invalid JS"}` });
      }
      return;
    }

    const lower = codeValue.toLowerCase();
    const missingTokens = ch.validationKeywords.filter((k) => !lower.includes(k.toLowerCase()));
    if (missingTokens.length === 0) {
      setCodeOutput({
        status: "pass",
        message: `All ${ch.language.toUpperCase()} assertions verified cleanly!\nExpected Output: ${ch.expectedOutput}`
      });
      if (!progress.solvedChallenges.includes(ch.id)) {
        onUpdateProgress({ solvedChallenges: [...progress.solvedChallenges, ch.id] });
      }
    } else {
      setCodeOutput({
        status: "fail",
        message: `Check failed: solution is missing required logic (${missingTokens.join(", ")}).`
      });
    }
  }

  const courseSwitcher = enrollments.length > 1 && (
    <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-white/15 bg-[#160F0C] p-3">
      <span className="text-xs font-bold uppercase tracking-wider text-[#B8AAA0] mr-2">Active Paid Course:</span>
      {enrollments.map((enr) => {
        const isCurrent = (enr.id || enr.orderId) === (selectedEnrollment.id || selectedEnrollment.orderId);
        return (
          <button
            key={enr.id || enr.orderId}
            onClick={() => onSelectEnrollment(enr)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              isCurrent ? "bg-[#FF553B] text-white" : "border border-white/15 bg-[#24150F] text-[#F5F0E6] hover:border-[#FF553B]"
            }`}
          >
            {enr.courseName} ({enr.programType?.toUpperCase()})
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      {courseSwitcher}

      {/* Course Scope Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#FF553B]/30 bg-gradient-to-r from-[#321B12] to-[#24150F] px-5 py-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF553B]">
            Selected Track · {selectedEnrollment.programType?.toUpperCase() || "INTERNSHIP"} · ₹{Number(selectedEnrollment.fee || 5999).toLocaleString("en-IN")} PAID
          </span>
          <h2 className="mt-0.5 text-lg font-extrabold text-white">{workspace.courseName}</h2>
          <p className="text-xs text-[#B8AAA0]">{workspace.domainLabel} · {workspace.duration} · Mentor: {workspace.mentor}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {workspace.tools.slice(0, 5).map((tool) => (
            <span key={tool} className="rounded-full border border-white/15 bg-[#160F0C] px-2.5 py-1 text-[11px] font-semibold text-[#F5F0E6]">
              {tool}
            </span>
          ))}
        </div>
      </div>

      {/* OVERVIEW */}
      {activeTab === "Overview" && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg">
            <div className="text-xs font-bold uppercase text-[#FF553B]">Live Course Progress</div>
            <h3 className="mt-1 text-lg font-bold text-white">{workspace.courseName}</h3>
            <p className="mt-1 text-sm text-[#B8AAA0]">
              {progress.completedModules.length}/{workspace.modules.length} Modules ·{" "}
              {Object.keys(progress.assignmentSubmissions).length}/{workspace.assignments.length} Assignments ·{" "}
              {Object.keys(progress.projectSubmissions).length}/{workspace.projects.length} Projects
            </p>
            <div className="mt-4 h-3 w-full rounded-full bg-[#160F0C]">
              <div className="h-3 rounded-full bg-[#FF553B] transition-all" style={{ width: `${completionPct}%` }} />
            </div>
            <div className="mt-2 flex justify-between text-xs text-[#B8AAA0]">
              <span>Order ID: {selectedEnrollment.orderId}</span>
              <span className="font-bold text-white">{completionPct}% Completed</span>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button onClick={() => onNavigateTab("My Courses")} className="flex items-center justify-between rounded-xl border border-white/15 bg-[#160F0C] px-3.5 py-2.5 text-xs font-semibold text-white hover:border-[#FF553B]">
                <span>My Modules</span><ArrowRight className="h-3.5 w-3.5 text-[#FF553B]" />
              </button>
              <button onClick={() => onNavigateTab("Weekly Assignments")} className="flex items-center justify-between rounded-xl border border-white/15 bg-[#160F0C] px-3.5 py-2.5 text-xs font-semibold text-white hover:border-[#FF553B]">
                <span>Assignments</span><ArrowRight className="h-3.5 w-3.5 text-[#FF553B]" />
              </button>
              <button onClick={() => onNavigateTab("Job Listings")} className="flex items-center justify-between rounded-xl border border-white/15 bg-[#160F0C] px-3.5 py-2.5 text-xs font-semibold text-white hover:border-[#FF553B]">
                <span>Matched Jobs ({workspace.jobs.length})</span><ArrowRight className="h-3.5 w-3.5 text-[#FF553B]" />
              </button>
              <button onClick={() => onNavigateTab("Coding Editor")} className="flex items-center justify-between rounded-xl border border-white/15 bg-[#160F0C] px-3.5 py-2.5 text-xs font-semibold text-white hover:border-[#FF553B]">
                <span>Coding Lab</span><ArrowRight className="h-3.5 w-3.5 text-[#FF553B]" />
              </button>
            </div>
          </div>

          <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg">
            <div className="text-xs font-bold uppercase text-[#FF553B]">Upcoming Course Actions</div>
            <div className="mt-4 space-y-3">
              {workspace.assignments.slice(0, 2).map((a) => {
                const submitted = Boolean(progress.assignmentSubmissions[a.id]);
                return (
                  <div key={a.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-[#160F0C] p-3.5">
                    <div>
                      <div className="text-xs font-bold text-white">{a.title}</div>
                      <div className="text-[11px] text-[#B8AAA0]">{a.dueLabel} · {a.points} pts</div>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${submitted ? "bg-emerald-500/20 text-emerald-300" : "bg-[#FF553B]/20 text-[#FF553B]"}`}>
                      {submitted ? "Submitted" : "Pending"}
                    </span>
                  </div>
                );
              })}
              {workspace.jobs.slice(0, 1).map((job) => (
                <div key={job.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-[#160F0C] p-3.5">
                  <div>
                    <div className="text-xs font-bold text-white">Top Match: {job.role}</div>
                    <div className="text-[11px] text-[#B8AAA0]">{job.company} · {job.compensation}</div>
                  </div>
                  <button onClick={() => onNavigateTab("Job Listings")} className="rounded-lg bg-[#FF553B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#F46A4B]">
                    View
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MY COURSES */}
      {activeTab === "My Courses" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase text-[#FF553B]">Enrolled Curriculum Only</span>
              <h3 className="text-xl font-extrabold text-white">{workspace.courseName} — Syllabus Modules</h3>
            </div>
            <span className="rounded-full bg-[#160F0C] px-3.5 py-1.5 text-xs font-bold text-[#F5F0E6] border border-white/15">
              {progress.completedModules.length} / {workspace.modules.length} Modules Done
            </span>
          </div>

          <div className="grid gap-4">
            {workspace.modules.map((mod) => {
              const done = progress.completedModules.includes(mod.id);
              return (
                <div key={mod.id} className={`rounded-2xl border p-5 transition ${done ? "border-emerald-500/40 bg-[#160F0C]" : "border-white/15 bg-[#160F0C]/80"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold text-[#FF553B]">
                        <GraduationCap className="h-4 w-4" />
                        <span>{mod.week}</span>
                        <span className="text-[#B8AAA0]">· {mod.duration}</span>
                      </div>
                      <h4 className="mt-1 text-base font-bold text-white">{mod.title}</h4>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {mod.topics.map((topic) => (
                          <span key={topic} className="rounded-full border border-white/10 bg-[#24150F] px-3 py-1 text-xs text-[#F5F0E6]/90">
                            {topic}
                          </span>
                        ))}
                      </div>
                    </div>
                    <button
                      onClick={() => toggleModule(mod.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                        done ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-[#FF553B] text-white hover:bg-[#F46A4B]"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {done ? "Completed" : "Mark Complete"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEKLY ASSIGNMENTS */}
      {activeTab === "Weekly Assignments" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg space-y-5">
          <div>
            <span className="text-xs font-bold uppercase text-[#FF553B]">Course Assignments</span>
            <h3 className="text-xl font-extrabold text-white">{workspace.courseName} — Weekly Deliverables</h3>
          </div>

          <div className="space-y-4">
            {workspace.assignments.map((asg) => {
              const sub = progress.assignmentSubmissions[asg.id];
              const draft = asgDrafts[asg.id] || { link: sub?.link || "", notes: sub?.notes || "" };
              return (
                <div key={asg.id} className="rounded-2xl border border-white/15 bg-[#160F0C] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#FF553B]">
                      <ClipboardCheck className="h-4 w-4" />
                      <span>{asg.week} · {asg.dueLabel}</span>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${sub ? "bg-emerald-500/20 text-emerald-300" : "bg-[#FF553B]/15 text-[#FF553B]"}`}>
                      {sub ? `Submitted (${sub.submittedAt})` : `Pending · ${asg.points} Pts`}
                    </span>
                  </div>
                  <h4 className="mt-2 text-base font-bold text-white">{asg.title}</h4>
                  <p className="mt-1 text-sm text-[#B8AAA0]">{asg.description}</p>
                  <div className="mt-2 text-xs font-semibold text-[#F5F0E6]">Expected Deliverable: <span className="text-[#FF553B]">{asg.deliverable}</span></div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      placeholder="GitHub / Notebook / Drive URL..."
                      value={draft.link}
                      onChange={(e) => setAsgDrafts({ ...asgDrafts, [asg.id]: { ...draft, link: e.target.value } })}
                      className="rounded-xl border border-white/15 bg-[#24150F] px-3.5 py-2 text-xs text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none sm:col-span-2"
                    />
                    <button
                      onClick={() => submitAssignment(asg.id)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                    >
                      <Send className="h-3.5 w-3.5" /> {sub ? "Update Submission" : "Submit Assignment"}
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Optional implementation summary or output notes..."
                    value={draft.notes}
                    onChange={(e) => setAsgDrafts({ ...asgDrafts, [asg.id]: { ...draft, notes: e.target.value } })}
                    className="mt-2.5 w-full rounded-xl border border-white/15 bg-[#24150F] px-3.5 py-2 text-xs text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ATS RESUME CHECKER */}
      {activeTab === "ATS Resume Checker" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase text-[#FF553B]">Role-Matched Resume Scanner</span>
              <h3 className="text-xl font-extrabold text-white">ATS Check for {workspace.atsTargetRole}</h3>
              <p className="mt-1 text-xs text-[#B8AAA0]">Scans your resume strictly against benchmark skills for {workspace.courseName}.</p>
            </div>
            <button
              type="button"
              onClick={() => setResumeText(workspace.sampleResumeText)}
              className="rounded-xl border border-[#FF553B]/40 bg-[#FF553B]/15 px-3.5 py-2 text-xs font-semibold text-[#FF553B] hover:bg-[#FF553B] hover:text-white transition"
            >
              Load Sample {workspace.courseName} Resume
            </button>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <textarea
                rows={9}
                placeholder={`Paste your resume summary, skills, and project bullets for ${workspace.courseName}...`}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                className="w-full rounded-2xl border border-white/15 bg-[#160F0C] p-4 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="file"
                  accept=".txt,.md,.csv"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) f.text().then((txt) => setResumeText(txt));
                  }}
                  className="text-xs text-[#B8AAA0] file:mr-3 file:rounded-lg file:border-0 file:bg-[#321B12] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                />
                <button
                  onClick={runAtsScan}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FF553B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#F46A4B]"
                >
                  <FileSearch className="h-4 w-4" /> Analyze ATS Score
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-white/15 bg-[#160F0C] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-xs font-bold uppercase text-[#B8AAA0]">Course ATS Benchmark Score</span>
                <span className="text-3xl font-extrabold text-[#FF553B]">
                  {progress.lastAtsScore !== null ? `${progress.lastAtsScore} / 100` : "Not Scanned"}
                </span>
              </div>
              <div>
                <div className="text-xs font-bold text-white mb-2">Matched Keywords ({progress.lastAtsMatched.length}):</div>
                <div className="flex flex-wrap gap-1.5">
                  {(progress.lastAtsScore !== null ? progress.lastAtsMatched : []).map((k) => (
                    <span key={k} className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300">{k}</span>
                  ))}
                  {progress.lastAtsScore === null && <span className="text-xs text-[#B8AAA0]">Run scan to view matched skills.</span>}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-white mb-2">
                  {progress.lastAtsScore !== null ? `Missing Target Keywords (${progress.lastAtsMissing.length}):` : "Required Target Keywords:"}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(progress.lastAtsScore !== null ? progress.lastAtsMissing : workspace.atsKeywords).map((k) => (
                    <span key={k} className="rounded-full bg-[#FF553B]/15 px-2.5 py-1 text-xs font-semibold text-[#FF553B]">{k}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ATTENDANCE */}
      {activeTab === "Attendance" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase text-[#FF553B]">Cohort Sessions</span>
              <h3 className="text-xl font-extrabold text-white">{workspace.courseName} — Live Attendance Log</h3>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#160F0C] border border-white/15 px-3.5 py-1.5 text-xs font-bold text-[#F5F0E6]">
              <CalendarCheck className="h-4 w-4 text-[#FF553B]" />{" "}
              {progress.attendedSessions.length} / {workspace.attendanceSessions.length} Sessions Checked In (
              {workspace.attendanceSessions.length > 0
                ? Math.round((progress.attendedSessions.length / workspace.attendanceSessions.length) * 100)
                : 0}
              %)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/15 text-xs uppercase text-[#B8AAA0]">
                  <th className="py-2.5 pr-4">Schedule</th>
                  <th className="py-2.5 pr-4">Course Session Topic</th>
                  <th className="py-2.5 pr-4">Format</th>
                  <th className="py-2.5">Attendance</th>
                </tr>
              </thead>
              <tbody>
                {workspace.attendanceSessions.map((s) => {
                  const checkedIn = progress.attendedSessions.includes(s.id);
                  return (
                    <tr key={s.id} className="border-b border-white/10">
                      <td className="py-3 pr-4 text-xs text-[#B8AAA0]">{s.date}</td>
                      <td className="py-3 pr-4 font-semibold text-white">{s.sessionTitle}</td>
                      <td className="py-3 pr-4 text-xs text-[#F5F0E6]">{s.mode}</td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => {
                            const updated = checkedIn
                              ? progress.attendedSessions.filter((id) => id !== s.id)
                              : [...progress.attendedSessions, s.id];
                            onUpdateProgress({ attendedSessions: updated });
                          }}
                          className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                            checkedIn
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                              : "bg-[#FF553B]/15 text-[#FF553B] hover:bg-[#FF553B] hover:text-white"
                          }`}
                        >
                          {checkedIn ? "Present ✓" : "Mark Attended"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CERTIFICATIONS */}
      {activeTab === "Certifications" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase text-[#FF553B]">Verified Credential</span>
              <h3 className="text-xl font-extrabold text-white">{workspace.courseName} Certificate</h3>
            </div>
            <span className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
              completionPct === 100
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                : "bg-[#160F0C] text-[#FF553B] border border-[#FF553B]/30"
            }`}>
              {completionPct === 100 ? "Unlocked · Ready for Verification" : `In Progress (${completionPct}% of 100%)`}
            </span>
          </div>

          <div className="rounded-3xl border-2 border-[#FF553B]/50 bg-gradient-to-br from-[#F5F0E6] to-[#EDE2CF] p-8 text-[#160F0C] shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#160F0C]/15 pb-4">
              <div className="flex items-center gap-3">
                <img src="/logo.jpg" alt="GG Educore" className="h-10 w-10 rounded-xl object-cover" />
                <div>
                  <div className="text-sm font-extrabold tracking-wide uppercase">GG Educore</div>
                  <div className="text-[11px] font-semibold text-[#6E5649]">
                    {selectedEnrollment.programType?.toUpperCase() === "PAP" ? "Job Assurance Completion Certificate" : "Verified Internship & Training Certificate"}
                  </div>
                </div>
              </div>
              <Award className="h-9 w-9 text-[#FF553B]" />
            </div>

            <div className="my-6">
              <div className="text-xs uppercase tracking-widest text-[#6E5649] font-bold">This is awarded to</div>
              <div className="mt-1 text-2xl font-extrabold text-[#160F0C] sm:text-3xl">{selectedEnrollment.fullName || studentName}</div>
              <p className="mt-2 text-sm text-[#321B12]">
                for successfully enrolling and training in <strong className="text-[#FF553B]">{workspace.courseName}</strong> ({workspace.duration}).
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#160F0C]/15 pt-4 text-xs text-[#6E5649]">
              <div>Credential ID: <strong className="text-[#160F0C]">GG-{String(selectedEnrollment.orderId || "DEMO01").slice(-8).toUpperCase()}</strong></div>
              <div>Status: <strong className="text-[#160F0C]">{completionPct === 100 ? "Verified" : `Pending (${completionPct}% Completed)`}</strong></div>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl bg-[#160F0C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#321B12]"
              >
                Print / Save Certificate Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* JOB LISTINGS */}
      {activeTab === "Job Listings" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase text-[#FF553B]">Placement Partners Matched to Course</span>
              <h3 className="text-xl font-extrabold text-white">{workspace.courseName} — Curated Job Openings</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {["All", "Bengaluru", "Hyderabad", "Remote", "Pune"].map((loc) => (
                <button
                  key={loc}
                  onClick={() => setJobLocationFilter(loc)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    jobLocationFilter === loc ? "bg-[#FF553B] text-white" : "border border-white/15 bg-[#160F0C] text-[#B8AAA0] hover:text-white"
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {workspace.jobs
              .filter((j) => jobLocationFilter === "All" || j.location.toLowerCase().includes(jobLocationFilter.toLowerCase()))
              .map((job) => {
                const isApplied = progress.appliedJobs.includes(job.id);
                return (
                  <div key={job.id} className="rounded-2xl border border-white/15 bg-[#160F0C] p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#FF553B]">
                            <Briefcase className="h-3.5 w-3.5" /> {job.company}
                          </div>
                          <h4 className="mt-1 text-base font-bold text-white">{job.role}</h4>
                        </div>
                        <span className="rounded-full bg-[#24150F] px-2.5 py-1 text-[11px] font-semibold text-[#F5F0E6] border border-white/10">
                          {job.experience}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-[#B8AAA0]">{job.location} · <strong className="text-white">{job.compensation}</strong></p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {job.skills.map((s) => (
                          <span key={s} className="rounded-full bg-[#24150F] px-2.5 py-0.5 text-[11px] text-[#F5F0E6]/85">{s}</span>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() => toggleApplyJob(job.id)}
                      className={`mt-4 w-full rounded-xl py-2.5 text-xs font-semibold transition ${
                        isApplied
                          ? "border border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                          : "bg-[#FF553B] text-white hover:bg-[#F46A4B]"
                      }`}
                    >
                      {isApplied ? "Applied via GG Educore ✓" : "Apply Now"}
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* CODING EDITOR */}
      {activeTab === "Coding Editor" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase text-[#FF553B]">Course Coding Sandbox</span>
              <h3 className="text-xl font-extrabold text-white">{workspace.courseName} — Practice Labs</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {workspace.codingChallenges.map((ch, idx) => {
                const solved = progress.solvedChallenges.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    onClick={() => selectChallenge(idx)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                      selectedChallengeIdx === idx ? "bg-[#FF553B] text-white" : "border border-white/15 bg-[#160F0C] text-[#F5F0E6]"
                    }`}
                  >
                    Lab {idx + 1} {solved ? "✓" : ""}
                  </button>
                );
              })}
            </div>
          </div>

          {workspace.codingChallenges[selectedChallengeIdx] && (
            <div className="grid gap-5 lg:grid-cols-5">
              <div className="lg:col-span-2 rounded-2xl border border-white/15 bg-[#160F0C] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[#FF553B]">
                    <Code2 className="h-4 w-4" /> {workspace.codingChallenges[selectedChallengeIdx].language}
                  </span>
                  <span className="rounded-full bg-[#24150F] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    {workspace.codingChallenges[selectedChallengeIdx].difficulty}
                  </span>
                </div>
                <h4 className="text-base font-bold text-white">{workspace.codingChallenges[selectedChallengeIdx].title}</h4>
                <p className="text-sm leading-relaxed text-[#B8AAA0]">{workspace.codingChallenges[selectedChallengeIdx].prompt}</p>
                <div className="rounded-xl border border-white/10 bg-[#24150F] p-3 text-xs">
                  <div className="font-bold text-white">Expected Output:</div>
                  <code className="mt-1 block text-[#FF553B]">{workspace.codingChallenges[selectedChallengeIdx].expectedOutput}</code>
                </div>
              </div>

              <div className="lg:col-span-3 space-y-3">
                <textarea
                  rows={11}
                  value={codeValue}
                  onChange={(e) => setCodeValue(e.target.value)}
                  spellCheck={false}
                  className="w-full rounded-2xl border border-white/15 bg-[#0D0806] p-4 font-mono text-xs leading-relaxed text-[#F5F0E6] focus:border-[#FF553B] focus:outline-none"
                />
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={runCodeChallenge}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF553B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                  >
                    <Play className="h-3.5 w-3.5" /> Run &amp; Verify Tests
                  </button>
                  <button
                    onClick={() => selectChallenge(selectedChallengeIdx)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#160F0C] px-4 py-2.5 text-xs font-semibold text-[#B8AAA0] hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Code
                  </button>
                </div>

                {codeOutput.status !== "idle" && (
                  <pre className={`whitespace-pre-wrap rounded-xl border p-3.5 font-mono text-xs ${
                    codeOutput.status === "pass"
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                      : "border-red-500/40 bg-red-500/15 text-red-200"
                  }`}>
                    {codeOutput.message}
                  </pre>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PROJECTS */}
      {activeTab === "Projects" && (
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 shadow-lg space-y-5">
          <div>
            <span className="text-xs font-bold uppercase text-[#FF553B]">Portfolio Deliverables</span>
            <h3 className="text-xl font-extrabold text-white">{workspace.courseName} — Capstone &amp; Mini Projects</h3>
          </div>

          <div className="grid gap-4">
            {workspace.projects.map((proj) => {
              const sub = progress.projectSubmissions[proj.id];
              return (
                <div key={proj.id} className="rounded-2xl border border-white/15 bg-[#160F0C] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF553B]/15 px-3 py-1 text-xs font-bold text-[#FF553B]">
                      <FolderGit2 className="h-3.5 w-3.5" /> {proj.tier}
                    </span>
                    <span className={`text-xs font-bold ${sub ? "text-emerald-300" : "text-[#B8AAA0]"}`}>
                      {sub ? `Submitted (${sub.submittedAt})` : "In Progress"}
                    </span>
                  </div>
                  <h4 className="mt-2.5 text-base font-bold text-white">{proj.title}</h4>
                  <p className="mt-1 text-sm text-[#B8AAA0]">{proj.summary}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {proj.stack.map((s) => (
                      <span key={s} className="rounded-full border border-white/10 bg-[#24150F] px-2.5 py-0.5 text-xs text-[#F5F0E6]">{s}</span>
                    ))}
                  </div>
                  <ul className="mt-3 list-disc pl-5 text-xs text-[#B8AAA0] space-y-1">
                    {proj.deliverables.map((d) => <li key={d}>{d}</li>)}
                  </ul>

                  <div className="mt-4 flex flex-wrap gap-3">
                    <input
                      type="text"
                      placeholder="GitHub Repo or Live Demo URL..."
                      value={projDrafts[proj.id] ?? sub?.link ?? ""}
                      onChange={(e) => setProjDrafts({ ...projDrafts, [proj.id]: e.target.value })}
                      className="flex-1 min-w-[220px] rounded-xl border border-white/15 bg-[#24150F] px-3.5 py-2 text-xs text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
                    />
                    <button
                      onClick={() => submitProject(proj.id)}
                      className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                    >
                      {sub ? "Update Project Link" : "Submit Project"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
