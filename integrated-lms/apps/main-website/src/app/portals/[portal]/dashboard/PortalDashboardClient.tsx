"use client";
import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { Bell, LogOut, UserCircle2, TrendingUp } from "lucide-react";
import { db } from "@/lib/firebase";
import { getCourseWorkspace } from "@/data/courseCurriculum";
import {
  StudentPortalViews,
  EMPTY_PROGRESS,
  type StudentCourseProgress
} from "@/components/portals/StudentPortalViews";
import { OperationsPortalViews } from "@/components/portals/OperationsPortalViews";

const config: Record<string, { title: string; modules: string[]; kpis: [string, string][] }> = {
  student: {
    title: "Student Portal",
    modules: [
      "Overview",
      "My Courses",
      "Weekly Assignments",
      "ATS Resume Checker",
      "Attendance",
      "Certifications",
      "Job Listings",
      "Coding Editor",
      "Projects"
    ],
    kpis: [
      ["Course Completion", "0%"],
      ["Attendance", "100%"],
      ["ATS Score", "Scan Now"],
      ["Selected Course", "Active"]
    ]
  },
  crm: {
    title: "CRM Portal",
    modules: ["Overview", "Leads", "Calls", "My Reports", "Incentives", "Attendance", "Profile"],
    kpis: [
      ["Assigned Leads", "64"],
      ["Converted", "11"],
      ["Calls Completed", "48"],
      ["Incentive", "₹18,500"]
    ]
  },
  hrm: {
    title: "HRM Portal",
    modules: ["Overview", "Employees", "Departments", "Attendance", "Leave", "Payroll", "Recruitment", "Access Management"],
    kpis: [
      ["Total Employees", "0"],
      ["Present Today", "0"],
      ["Pending Leaves", "0"],
      ["Payroll", "Ready"]
    ]
  },
  admin: {
    title: "Super Admin Portal",
    modules: ["Overview", "Students", "Employees", "Courses", "Payments & Refunds", "Roles & Permissions", "Audit Logs"],
    kpis: [
      ["Total Paid Students", "0"],
      ["Internship Paid", "0"],
      ["Total Revenue", "₹0"],
      ["Security", "Protected"]
    ]
  }
};

export function PortalDashboardClient({ portal }: { portal: string }) {
  const router = useRouter();
  const c = config[portal] || config.student;
  const [active, setActive] = useState(c.modules[0]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [selectedEnrollment, setSelectedEnrollment] = useState<any | null>(null);
  const [loadingEnrollments, setLoadingEnrollments] = useState(portal === "student" || portal === "admin");
  const [userEmail, setUserEmail] = useState("");
  const [authChecked, setAuthChecked] = useState(false);
  const [progress, setProgress] = useState<StudentCourseProgress>(EMPTY_PROGRESS);

  useEffect(() => {
    // Clean up legacy shared key so Admin/other portal email never bleeds across portals
    try {
      localStorage.removeItem("gg_educore_user");
    } catch {}

    const saved = localStorage.getItem(`gg_educore_user_${portal}`);
    if (!saved) {
      setUserEmail("");
      setAuthChecked(true);
      setLoadingEnrollments(false);
      router.replace(`/portals/${portal}/login`);
      return;
    }

    setUserEmail(saved);
    setAuthChecked(true);

    if (portal === "admin" || portal === "student") {
      setLoadingEnrollments(true);
      getDocs(query(collection(db, "enrollments"), orderBy("createdAt", "desc")))
        .then((snap) => {
          const all = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as any[];
          const paidOnly = all.filter((e) => e.status === "ACTIVE" || e.paid === true);
          if (portal === "admin") {
            setEnrollments(paidOnly);
          } else {
            const mine = paidOnly.filter((e) => String(e.email || "").toLowerCase() === saved.toLowerCase());
            setEnrollments(mine);
            setSelectedEnrollment(mine[0] || null);
          }
        })
        .catch(() => {})
        .finally(() => setLoadingEnrollments(false));
    } else {
      setLoadingEnrollments(false);
    }
  }, [portal, router]);

  const workspace = useMemo(() => {
    if (portal !== "student" || !selectedEnrollment) return null;
    return getCourseWorkspace(selectedEnrollment.courseName, selectedEnrollment.programType);
  }, [portal, selectedEnrollment]);

  useEffect(() => {
    if (portal !== "student" || !selectedEnrollment || !userEmail) return;
    const key = `gg_progress_${userEmail.toLowerCase()}_${selectedEnrollment.courseName}`;
    try {
      const raw = localStorage.getItem(key);
      setProgress(raw ? { ...EMPTY_PROGRESS, ...JSON.parse(raw) } : EMPTY_PROGRESS);
    } catch {
      setProgress(EMPTY_PROGRESS);
    }
  }, [portal, selectedEnrollment, userEmail]);

  function updateStudentProgress(patch: Partial<StudentCourseProgress>) {
    if (!selectedEnrollment) return;
    setProgress((prev) => {
      const next = { ...prev, ...patch };
      const key = `gg_progress_${userEmail.toLowerCase()}_${selectedEnrollment.courseName}`;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  function computeStudentKpiValue(label: string, fallback: string): string {
    if (!workspace) return fallback;
    if (label === "Course Completion") {
      const total = workspace.modules.length + workspace.assignments.length + workspace.projects.length;
      const done =
        progress.completedModules.length +
        Object.keys(progress.assignmentSubmissions).length +
        Object.keys(progress.projectSubmissions).length;
      return `${total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0}%`;
    }
    if (label === "Attendance") {
      const completed = workspace.attendanceSessions.filter((s) => s.status === "Present").length;
      return `${completed} / ${workspace.attendanceSessions.length} Live`;
    }
    if (label === "ATS Score") {
      return progress.lastAtsScore !== null ? `${progress.lastAtsScore} / 100` : "Scan Now";
    }
    if (label === "Selected Course") {
      return workspace.courseName;
    }
    return fallback;
  }

  const totalRev = enrollments.reduce((s, e) => s + Number(e.fee || 0), 0);
  const internshipCount = enrollments.filter((e) => e.programType === "internship").length;

  if (!authChecked || !userEmail) {
    return (
      <div className="min-h-screen bg-[#160F0C] text-[#F5F0E6] grid place-items-center p-6">
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-8 text-center max-w-md">
          <h2 className="text-lg font-bold text-white">{c.title}</h2>
          <p className="mt-2 text-sm text-[#B8AAA0]">
            Verifying your {c.title} sign-in session...
          </p>
          <Link
            href={`/portals/${portal}/login`}
            className="mt-5 inline-block rounded-xl bg-[#FF553B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#F46A4B]"
          >
            Go to {c.title} Login
          </Link>
        </div>
      </div>
    );
  }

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

          <nav className="mt-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-1 gap-1.5">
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
          onClick={() => {
            try {
              localStorage.removeItem(`gg_educore_user_${portal}`);
              localStorage.removeItem(`gg_educore_name_${portal}`);
              localStorage.removeItem("gg_educore_user");
            } catch {}
          }}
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
            <div
              className="flex items-center gap-2 rounded-full border border-white/15 bg-[#24150F] px-3.5 py-1.5 text-xs font-semibold text-[#F5F0E6]"
              title={userEmail}
            >
              <UserCircle2 className="h-4 w-4 shrink-0 text-[#FF553B]" />
              <span className="truncate max-w-[180px] sm:max-w-none">{userEmail}</span>
            </div>
          </div>
        </header>

        <div className="p-6 space-y-6">
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {c.kpis.map(([label, val]) => {
              const liveVal =
                portal === "admin" && label === "Total Paid Students"
                  ? String(enrollments.length)
                  : portal === "admin" && label === "Internship Paid"
                  ? String(internshipCount)
                  : portal === "admin" && label === "Total Revenue"
                  ? `₹${totalRev.toLocaleString("en-IN")}`
                  : portal === "student"
                  ? computeStudentKpiValue(label, val)
                  : val;

              return (
                <div key={label} className="card-hover rounded-2xl border border-white/15 bg-[#24150F] p-5">
                  <div className="flex items-center justify-between text-xs text-[#B8AAA0]">
                    <span>{label}</span>
                    <TrendingUp className="h-3.5 w-3.5 text-[#FF553B]" />
                  </div>
                  <div className="mt-2 truncate text-xl font-extrabold text-white sm:text-2xl" title={liveVal}>
                    {liveVal}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Portal-Specific Interactive Workspace */}
          {portal === "student" ? (
            <StudentPortalViews
              activeTab={active}
              studentName={selectedEnrollment?.fullName || userEmail}
              studentEmail={userEmail}
              enrollments={enrollments}
              selectedEnrollment={selectedEnrollment}
              onSelectEnrollment={setSelectedEnrollment}
              workspace={workspace}
              progress={progress}
              onUpdateProgress={updateStudentProgress}
              onNavigateTab={setActive}
              loadingEnrollments={loadingEnrollments}
            />
          ) : (
            <OperationsPortalViews
              portal={portal}
              activeTab={active}
              enrollments={enrollments}
              userEmail={userEmail}
            />
          )}
        </div>
      </div>
    </div>
  );
}
