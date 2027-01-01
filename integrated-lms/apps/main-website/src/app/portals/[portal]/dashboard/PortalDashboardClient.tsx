"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Bell, LogOut, UserCircle2, Menu, X, CheckCheck, KeyRound } from "lucide-react";
import { getPortalToken, portalFetch } from "@/lib/api";
import { useRealtimeSync } from "@/lib/realtime";
import { getCourseWorkspace } from "@/data/courseCurriculum";
import {
  EMPTY_PROGRESS,
  type StudentCourseProgress,
} from "@/components/portals/StudentPortalViews";
import { type StudentBackendData } from "@/components/portals/StudentLmsPanels";

const DynamicLoader = () => (
  <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6 text-sm text-[#B8AAA0]">
    Loading workspace module...
  </div>
);

const StudentPortalViews = dynamic(
  () =>
    import("@/components/portals/StudentPortalViews").then((m) => ({
      default: m.StudentPortalViews,
    })),
  { loading: DynamicLoader }
);
const StudentLmsPanels = dynamic(
  () => import("@/components/portals/StudentLmsPanels"),
  { loading: DynamicLoader }
);
const OperationsPortalViews = dynamic(
  () =>
    import("@/components/portals/OperationsPortalViews").then((m) => ({
      default: m.OperationsPortalViews,
    })),
  { loading: DynamicLoader }
);
const ProfileSecurityPanel = dynamic(
  () => import("@/components/portals/ProfileSecurityPanel"),
  { loading: DynamicLoader }
);

const config: Record<string, { title: string; modules: string[] }> = {
  student: {
    title: "Student Portal",
    modules: [
      "Overview",
      "My Courses",
      "Study Materials",
      "Timetable",
      "Weekly Assignments",
      "Attendance",
      "Examinations & Results",
      "Fees & Payments",
      "ATS Resume Checker",
      "Certifications",
      "Job Listings",
      "Coding Editor",
      "Projects",
      "Profile & Security",
    ],
  },
  teacher: {
    title: "Teacher Portal",
    modules: [
      "Overview",
      "My Courses & Batches",
      "Timetable & Materials",
      "Create Assignment",
      "Assignment Submissions",
      "Attendance & Exams",
      "Profile & Security",
    ],
  },
  crm: {
    title: "CRM Portal",
    modules: ["Overview", "Lead Pipeline", "Admissions", "Profile & Security"],
  },
  hrm: {
    title: "HRM Portal",
    modules: [
      "Overview",
      "Employees & Teachers",
      "Attendance & Leave",
      "Payroll & Payslips",
      "Profile & Security",
    ],
  },
  admin: {
    title: "Super Admin Portal",
    modules: [
      "Dashboard",
      "Account Management",
      "Course Management",
      "Batch Management",
      "Teacher Allocation",
      "Student Management",
      "Global Search",
      "AI Insights & Predictions",
      "Fees & Payments",
      "Reports & Analytics",
      "Security & Audit Logs",
      "Settings",
    ],
  },
};

export function PortalDashboardClient({ portal }: { portal: string }) {
  const router = useRouter();
  const c = config[portal] || config.student;
  const [activeTab, setActiveTab] = useState(c.modules[0]);
  const [authChecked, setAuthChecked] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [selectedEnrollment, setSelectedEnrollment] = useState<any | null>(null);
  const [loadingEnrollments, setLoadingEnrollments] = useState(portal === "student");
  const [studentBackend, setStudentBackend] = useState<StudentBackendData | null>(
    null
  );

  const [userProfile, setUserProfile] = useState<any>(null);
  const [userEmail, setUserEmail] = useState("");
  const [userName, setUserName] = useState("");
  const [progress, setProgress] = useState<StudentCourseProgress>(EMPTY_PROGRESS);

  // Notification Bell
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const clearPortalSession = useCallback(() => {
    try {
      localStorage.removeItem(`gg_educore_user_${portal}`);
      localStorage.removeItem(`gg_educore_name_${portal}`);
      localStorage.removeItem(`gg_educore_token_${portal}`);
      localStorage.removeItem(`gg_educore_meta_${portal}`);
      localStorage.removeItem("gg_educore_user");
    } catch {
      // ignore
    }
  }, [portal]);

  const loadNotifications = useCallback(async () => {
    if (!getPortalToken(portal)) return;
    try {
      const res = await portalFetch(portal, "/notifications");
      setNotifications(res.notifications || []);
      setUnreadCount(Number(res.unreadCount || 0));
    } catch {
      // ignore
    }
  }, [portal]);

  const refreshProfile = useCallback(async () => {
    if (!getPortalToken(portal)) return;
    const meRes = await portalFetch(portal, `/auth/me?portal=${portal.toUpperCase()}`);
    setUserProfile(meRes.user);
    if (meRes.user?.fullName) setUserName(meRes.user.fullName);
    if (meRes.user?.email) setUserEmail(String(meRes.user.email).toLowerCase());
  }, [portal]);

  const loadStudentBackendAndFirestore = useCallback(
    async (authedEmail: string) => {
      setLoadingEnrollments(true);
      let neonDash: StudentBackendData | null = null;
      const neonPromise = getPortalToken("student")
        ? portalFetch("student", "/student/dashboard").catch(() => null)
        : Promise.resolve(null);

      // Query only this student's Firestore enrollments in parallel instead of scanning the entire collection
      const fsPromise = (async () => {
        try {
          const [{ collection, getDocs, query, where }, { db }] = await Promise.all([
            import("firebase/firestore"),
            import("@/lib/firebase"),
          ]);
          const snap = await getDocs(
            query(
              collection(db, "enrollments"),
              where("email", "==", authedEmail),
              where("status", "==", "ACTIVE")
            )
          );
          return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        } catch {
          return [];
        }
      })();

      const [resolvedNeon, fsList] = await Promise.all([neonPromise, fsPromise]);
      neonDash = resolvedNeon;
      if (neonDash) {
        setStudentBackend(neonDash);
        if (neonDash?.student?.fullName) {
          setUserName(neonDash.student.fullName);
        }
      }

      const merged: any[] = [...fsList];
      const existingTitles = new Set(
        fsList.map((f: any) => String(f.courseName || "").toLowerCase())
      );

      for (const ne of neonDash?.enrollments || []) {
        if (!existingTitles.has(ne.courseTitle.toLowerCase())) {
          merged.push({
            id: ne.id,
            orderId: ne.batchCode || (ne.batchName ? `BATCH-${ne.batchName}` : ne.id.slice(0, 8)),
            fullName: neonDash?.student?.fullName || authedEmail,
            email: neonDash?.student?.email || authedEmail,
            courseName: ne.courseTitle,
            programType: "internship",
            fee: ne.feeRupees || 5999,
            batchName: ne.batchName,
            batchStartDate: ne.batchStartDate,
            teachers: ne.teachers,
            status: ne.status,
          });
        }
      }

      setEnrollments(merged);
      setSelectedEnrollment((prev: any) => prev || merged[0] || null);
      setLoadingEnrollments(false);
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    setActiveTab((config[portal] || config.student).modules[0]);
    try {
      localStorage.removeItem("gg_educore_user");
    } catch {
      // ignore
    }

    const saved = localStorage.getItem(`gg_educore_user_${portal}`);
    const token = getPortalToken(portal);
    if (!saved || !token) {
      setUserEmail("");
      setAuthChecked(true);
      router.replace(`/portals/${portal}/login`);
      return;
    }

    // Instant optimistic shell render from cached login metadata while validating live /auth/me in parallel
    const optimisticEmail = saved.toLowerCase();
    try {
      const rawMeta = localStorage.getItem(`gg_educore_meta_${portal}`);
      if (rawMeta) {
        const parsedMeta = JSON.parse(rawMeta);
        setUserProfile(parsedMeta);
      }
    } catch {
      // ignore
    }
    setUserEmail(optimisticEmail);
    setUserName(localStorage.getItem(`gg_educore_name_${portal}`) || optimisticEmail);
    setAuthChecked(true);

    loadNotifications();
    if (portal === "student") {
      loadStudentBackendAndFirestore(optimisticEmail);
    } else if (portal === "admin") {
      (async () => {
        try {
          const [{ collection, getDocs, orderBy, query }, { db }] = await Promise.all([
            import("firebase/firestore"),
            import("@/lib/firebase"),
          ]);
          const snap = await getDocs(
            query(collection(db, "enrollments"), orderBy("createdAt", "desc"))
          );
          if (!cancelled) {
            setEnrollments(
              snap.docs
                .map((d) => ({ id: d.id, ...d.data() }))
                .filter((d: any) => d.status === "ACTIVE")
            );
          }
        } catch {
          // ignore
        } finally {
          if (!cancelled) setLoadingEnrollments(false);
        }
      })();
    } else {
      setLoadingEnrollments(false);
    }

    portalFetch(portal, `/auth/me?portal=${portal.toUpperCase()}`)
      .then((meRes) => {
        if (cancelled) return;
        const verifiedEmail = String(meRes?.user?.email || optimisticEmail).toLowerCase();
        setUserProfile(meRes.user);
        setUserEmail(verifiedEmail);
        setUserName(meRes?.user?.fullName || verifiedEmail);
      })
      .catch(() => {
        if (cancelled) return;
        clearPortalSession();
        setUserEmail("");
        router.replace(`/portals/${portal}/login`);
      });

    return () => {
      cancelled = true;
    };
  }, [portal, router, loadNotifications, loadStudentBackendAndFirestore, clearPortalSession]);

  useRealtimeSync(
    portal,
    ["batch", "student", "payment", "admission"],
    () => {
      if (portal === "student" && userEmail) {
        void loadStudentBackendAndFirestore(userEmail);
      }
      void loadNotifications();
    }
  );

  const workspace = useMemo(() => {
    if (portal !== "student" || !selectedEnrollment) return null;
    return getCourseWorkspace(
      selectedEnrollment.courseName,
      selectedEnrollment.programType
    );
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
    setProgress((prev) => {
      const next = { ...prev, ...patch };
      if (selectedEnrollment && userEmail) {
        const key = `gg_progress_${userEmail.toLowerCase()}_${selectedEnrollment.courseName}`;
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }

  async function handleMarkAllRead() {
    try {
      await portalFetch(portal, "/notifications/read-all", { method: "POST" });
      await loadNotifications();
    } catch {
      // ignore
    }
  }

  async function handleSignOut(redirectTo: string) {
    try {
      await portalFetch(portal, "/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    clearPortalSession();
    router.push(redirectTo);
  }

  if (!authChecked || !userEmail) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#160F0C] text-sm text-[#B8AAA0]">
        Loading {c.title}...
      </div>
    );
  }

  const isDedicatedBackendTab =
    portal === "student" &&
    [
      "Study Materials",
      "Timetable",
      "Attendance",
      "Examinations & Results",
      "Fees & Payments",
    ].includes(activeTab);

  return (
    <div className="min-h-screen bg-[#160F0C] text-[#F5F0E6] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between border-r border-white/15 bg-[#110A08] p-6">
        <div>
          <Link
            href="/"
            className="flex items-center gap-3 pb-6 border-b border-white/10"
          >
            <img
              src="/logo.jpg"
              alt="GG Educore"
              className="h-9 w-9 rounded-lg border border-white/20 object-cover"
            />
            <div>
              <div className="text-sm font-bold text-white leading-tight">
                GG Educore
              </div>
              <div className="text-[11px] font-semibold text-[#FF553B]">
                {c.title}
              </div>
            </div>
          </Link>

          <nav className="mt-6 space-y-1">
            {c.modules.map((mod) => (
              <button
                key={mod}
                onClick={() => setActiveTab(mod)}
                className={`w-full rounded-xl px-4 py-2 text-left text-xs font-medium transition-colors duration-100 ${
                  activeTab === mod
                    ? "bg-[#FF553B] text-white shadow-md shadow-[#FF553B]/20"
                    : "text-[#B8AAA0] hover:bg-[#24150F] hover:text-white"
                }`}
              >
                {mod}
              </button>
            ))}
          </nav>
        </div>

        <button
          onClick={() => handleSignOut("/login")}
          className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#24150F] px-4 py-2.5 text-xs font-semibold text-[#F5F0E6] transition-colors duration-100 hover:border-[#FF553B] hover:text-[#FF553B]"
        >
          <LogOut className="h-4 w-4" /> Switch Portal / Sign Out
        </button>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/15 bg-[#160F0C]/95 px-4 py-3.5 sm:px-8 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open portal navigation"
              className="inline-flex lg:hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#24150F] text-[#F5F0E6]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <img
              src="/logo.jpg"
              alt="GG Educore"
              className="h-8 w-8 lg:hidden shrink-0 rounded-lg border border-white/20 object-cover"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF553B] truncate">
                {c.title} {userProfile?.accountCode ? `· ${userProfile.accountCode}` : ""}
              </div>
              <h1 className="text-base sm:text-xl font-bold text-white truncate">
                {activeTab}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 relative">
            <button
              type="button"
              onClick={() => setNotifOpen((p) => !p)}
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#24150F] text-[#F5F0E6] hover:border-[#FF553B]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF553B] px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 z-50 w-80 max-w-[90vw] rounded-2xl border border-white/15 bg-[#24150F] p-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="text-xs font-bold text-white">
                    Notifications ({unreadCount} unread)
                  </span>
                  <button
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] text-[#FF553B] hover:underline"
                  >
                    <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                  </button>
                </div>
                <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#B8AAA0]">
                      No notifications yet.
                    </p>
                  ) : (
                    notifications.slice(0, 12).map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-xl border p-2.5 text-xs ${
                          n.isRead
                            ? "border-white/5 bg-[#160F0C]/60 text-[#B8AAA0]"
                            : "border-[#FF553B]/40 bg-[#160F0C] text-[#F5F0E6]"
                        }`}
                      >
                        <div className="font-semibold">{n.title}</div>
                        <div className="mt-0.5 text-[11px] opacity-85">{n.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <button
              onClick={() => setActiveTab(portal === "admin" ? "Settings" : "Profile & Security")}
              title={userEmail}
              className="flex items-center gap-2 rounded-full border border-white/15 bg-[#24150F] px-3 py-1.5 text-xs font-medium text-[#F5F0E6] hover:border-[#FF553B]"
            >
              <UserCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-[#FF553B]" />
              <span className="truncate max-w-[120px] sm:max-w-none">
                {userName || userEmail}
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Slide-Over Portal Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 flex w-72 max-w-[82vw] flex-col justify-between bg-[#110A08] border-r border-white/15 p-5 shadow-2xl">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <img
                      src="/logo.jpg"
                      alt="GG Educore"
                      className="h-8 w-8 rounded-lg border border-white/20 object-cover"
                    />
                    <div>
                      <div className="text-sm font-bold text-white leading-tight">
                        GG Educore
                      </div>
                      <div className="text-[11px] font-semibold text-[#FF553B]">
                        {c.title}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close portal navigation"
                    className="rounded-lg p-1.5 text-[#B8AAA0] hover:bg-[#24150F] hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-3 rounded-xl bg-[#160F0C] border border-white/10 px-3 py-2 text-[11px] text-[#B8AAA0]">
                  Signed in as{" "}
                  <strong className="text-white break-all">{userEmail}</strong>
                </div>

                <nav className="mt-4 space-y-1 max-h-[60vh] overflow-y-auto">
                  {c.modules.map((mod) => (
                    <button
                      key={mod}
                      onClick={() => {
                        setActiveTab(mod);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full rounded-xl px-3.5 py-2 text-left text-xs font-medium transition-colors duration-100 ${
                        activeTab === mod
                          ? "bg-[#FF553B] text-white shadow-md shadow-[#FF553B]/20"
                          : "text-[#B8AAA0] hover:bg-[#24150F] hover:text-white"
                      }`}
                    >
                      {mod}
                    </button>
                  ))}
                </nav>
              </div>

              <button
                onClick={() => handleSignOut("/login")}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#24150F] px-4 py-2.5 text-xs font-semibold text-[#F5F0E6] transition-colors duration-100 hover:border-[#FF553B] hover:text-[#FF553B]"
              >
                <LogOut className="h-4 w-4" /> Switch Portal / Sign Out
              </button>
            </div>
          </div>
        )}

        {/* Mobile Quick Module Bar */}
        <div className="flex gap-2 overflow-x-auto border-b border-white/10 bg-[#110A08] px-4 py-2.5 lg:hidden no-scrollbar">
          {c.modules.map((mod) => (
            <button
              key={mod}
              onClick={() => setActiveTab(mod)}
              className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                activeTab === mod
                  ? "bg-[#FF553B] text-white"
                  : "bg-[#24150F] text-[#B8AAA0]"
              }`}
            >
              {mod}
            </button>
          ))}
        </div>

        {/* Workspace Body */}
        <main className="p-4 sm:p-8 flex-1 space-y-6">
          {userProfile?.mustChangePassword &&
            activeTab !== "Profile & Security" &&
            activeTab !== "Settings" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/50 bg-amber-500/15 px-5 py-3.5 text-xs text-amber-100">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-amber-300 shrink-0" />
                <span>
                  <strong>Security Notice:</strong> You are signed in with a temporary password. Please update your password now.
                </span>
              </div>
              <button
                onClick={() => setActiveTab(portal === "admin" ? "Settings" : "Profile & Security")}
                className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-[#160F0C] hover:bg-amber-400"
              >
                Update Password
              </button>
            </div>
          )}

          {activeTab === "Profile & Security" || activeTab === "Settings" ? (
            <ProfileSecurityPanel
              portal={portal}
              userProfile={userProfile}
              onProfileUpdated={refreshProfile}
              forcePasswordChange={Boolean(userProfile?.mustChangePassword)}
            />
          ) : portal === "student" ? (
            <>
              {(activeTab === "Overview" ||
                activeTab === "Weekly Assignments" ||
                isDedicatedBackendTab) && (
                <StudentLmsPanels
                  activeTab={activeTab}
                  data={studentBackend}
                  selectedCourseTitle={selectedEnrollment?.courseName}
                  onRefresh={() => loadStudentBackendAndFirestore(userEmail)}
                />
              )}

              {!isDedicatedBackendTab && (
                <StudentPortalViews
                  activeTab={activeTab}
                  studentName={
                    studentBackend?.student?.fullName ||
                    selectedEnrollment?.fullName ||
                    userName ||
                    userEmail
                  }
                  studentEmail={userEmail}
                  enrollments={enrollments}
                  selectedEnrollment={selectedEnrollment}
                  onSelectEnrollment={setSelectedEnrollment}
                  workspace={workspace}
                  progress={progress}
                  onUpdateProgress={updateStudentProgress}
                  onNavigateTab={setActiveTab}
                  loadingEnrollments={loadingEnrollments}
                />
              )}
            </>
          ) : (
            <OperationsPortalViews
              portal={portal}
              activeTab={activeTab}
              enrollments={enrollments}
              userEmail={userEmail}
              userProfile={userProfile}
              onSelectTab={setActiveTab}
            />
          )}
        </main>
      </div>
    </div>
  );
}
