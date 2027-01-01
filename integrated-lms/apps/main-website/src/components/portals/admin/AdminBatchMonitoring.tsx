"use client";

import { useCallback, useEffect, useState } from "react";
import { portalFetch } from "@/lib/api";
import { broadcastLocalSync } from "@/lib/realtime";

interface Props {
  courses: any[];
  teachers: any[];
  onMutated?: () => void;
}

export default function AdminBatchMonitoring({ courses, teachers, onMutated }: Props) {
  const [monitoring, setMonitoring] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // Filters
  const [courseFilter, setCourseFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("all");

  // Monthly Intake Preview
  const [intakeMonth, setIntakeMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [intakeDay, setIntakeDay] = useState("5");
  const [monthlyPreview, setMonthlyPreview] = useState<any>(null);

  // Manual Batch Form
  const [newBatch, setNewBatch] = useState({
    courseId: "",
    name: "",
    schedule: "Morning · 9:00 AM – 11:00 AM",
    mode: "ONLINE",
    capacity: "100",
    intakeMonth: new Date().toISOString().slice(0, 7),
    startDate: "",
  });

  useEffect(() => {
    if (courses.length > 0 && !newBatch.courseId) {
      setNewBatch((p) => ({
        ...p,
        courseId: courses[0].id,
        capacity: String(courses[0].intakeCapacity || 100),
      }));
    }
  }, [courses, newBatch.courseId]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 5000);
  };

  const loadMonitoring = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (courseFilter) qs.set("courseId", courseFilter);
      if (monthFilter) qs.set("month", monthFilter);
      if (yearFilter) qs.set("year", yearFilter);
      if (statusFilter) qs.set("status", statusFilter);
      if (teacherFilter) qs.set("teacherId", teacherFilter);
      if (availabilityFilter !== "all") qs.set("availability", availabilityFilter);
      const res = await portalFetch("admin", `/admin/batches/monitoring?${qs.toString()}`);
      setMonitoring(res);
    } catch (err: any) {
      setError(err?.message || "Failed to load Batch Monitoring");
    } finally {
      setLoading(false);
    }
  }, [courseFilter, monthFilter, yearFilter, statusFilter, teacherFilter, availabilityFilter]);

  useEffect(() => {
    loadMonitoring();
  }, [loadMonitoring]);

  const handleLoadPreview = async () => {
    try {
      const prev = await portalFetch(
        "admin",
        `/admin/batches/monthly-preview?month=${encodeURIComponent(intakeMonth)}&day=${encodeURIComponent(intakeDay)}`
      );
      setMonthlyPreview(prev);
    } catch (err: any) {
      setError(err?.message || "Failed to preview monthly intake");
    }
  };

  const handleGenerateMonthly = async () => {
    try {
      const res = await portalFetch("admin", "/admin/batches/generate-monthly", {
        method: "POST",
        body: JSON.stringify({ monthLabel: intakeMonth, dayOverride: Number(intakeDay) || 5 }),
      });
      showToast(
        `Monthly intake (${res.monthLabel}): ${res.createdCount} created, ${res.skippedCount} skipped.`
      );
      broadcastLocalSync("batch");
      onMutated?.();
      await Promise.all([loadMonitoring(), handleLoadPreview()]);
    } catch (err: any) {
      setError(err?.message || "Monthly batch generation failed");
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await portalFetch("admin", "/admin/batches", {
        method: "POST",
        body: JSON.stringify({
          courseId: newBatch.courseId,
          name: newBatch.name || undefined,
          schedule: newBatch.schedule,
          mode: newBatch.mode,
          capacity: Number(newBatch.capacity) || 50,
          intakeMonth: newBatch.intakeMonth || undefined,
          startDate: newBatch.startDate || undefined,
        }),
      });
      showToast(`Created batch ${res.batch?.code} (${res.batch?.name}) cleanly.`);
      setNewBatch((p) => ({ ...p, name: "" }));
      broadcastLocalSync("batch");
      onMutated?.();
      await loadMonitoring();
    } catch (err: any) {
      setError(err?.message || "Failed to create batch");
    }
  };

  const handleStatusUpdate = async (batchId: string, status: string, isPaused: boolean) => {
    try {
      await portalFetch("admin", `/admin/batches/${batchId}`, {
        method: "PATCH",
        body: JSON.stringify({ status, isPaused }),
      });
      showToast(`Batch updated -> ${status}`);
      broadcastLocalSync("batch");
      onMutated?.();
      await loadMonitoring();
    } catch (err: any) {
      setError(err?.message || "Failed to update batch status");
    }
  };

  const summary = monitoring?.summary || {};
  const grouped = monitoring?.groupedByCourse || [];

  return (
    <div className="space-y-6">
      {toast && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-200">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-[#FF553B]/50 bg-[#FF553B]/15 px-4 py-3 text-xs text-[#FFB4A8]">
          {error}
        </div>
      )}

      {/* Live Batch KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Total Batches", summary.totalBatches ?? 0],
          ["Open Batches", summary.openBatches ?? 0],
          ["Full Batches", summary.fullBatches ?? 0],
          ["Enrolled / Capacity", `${summary.totalEnrolled ?? 0} / ${summary.totalCapacity ?? 0}`],
          ["Available Seats", summary.availableSeats ?? 0],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-2xl border border-white/15 bg-[#24150F] p-5">
            <div className="text-[11px] uppercase tracking-wider text-[#B8AAA0]">{label}</div>
            <div className="mt-2 text-2xl font-bold text-[#F5F0E6]">{val}</div>
          </div>
        ))}
      </div>

      {/* Filters Bar */}
      <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">
          Academic Management → Live Batch Monitoring Filters
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 text-xs">
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
          >
            <option value="">All Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
          >
            <option value="">All Intake Months</option>
            {["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"].map((m) => (
              <option key={m} value={m}>
                Month {m}
              </option>
            ))}
          </select>
          <input
            placeholder="Year (e.g. 2027)"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
          >
            <option value="">All Statuses</option>
            {["OPEN", "ACTIVE", "FULL", "UPCOMING", "PAUSED", "CLOSED", "CANCELLED"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
          >
            <option value="">All Teachers</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.user?.fullName}
              </option>
            ))}
          </select>
          <select
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
          >
            <option value="all">Full &amp; Available</option>
            <option value="available">Available Seats Only</option>
            <option value="full">Full Batches Only</option>
          </select>
        </div>
      </div>

      {/* Course-Grouped Progress Bars */}
      {loading && !monitoring ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-[#24150F]" />
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <div className="rounded-2xl border border-white/15 bg-[#24150F] p-8 text-xs text-[#B8AAA0]">
          No batches match these filters. Generate monthly intake batches or create a batch below.
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((g: any) => (
            <div
              key={g.courseId}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <span className="font-mono text-xs text-[#FF553B]">{g.courseCode || "COURSE"}</span>
                  <h4 className="text-base font-bold text-[#F5F0E6]">{g.courseTitle}</h4>
                </div>
                <div className="text-xs text-[#B8AAA0]">
                  Total Enrolled:{" "}
                  <strong className="text-[#F5F0E6]">
                    {g.totalEnrolled}/{g.totalCapacity}
                  </strong>{" "}
                  ({g.availableSeats} open seats)
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {g.batches.map((b: any) => {
                  const isFull = b.status === "FULL" || b.availableSeats === 0;
                  const barColor =
                    b.occupancyPercent >= 100
                      ? "bg-[#FF553B]"
                      : b.occupancyPercent >= 75
                      ? "bg-amber-400"
                      : "bg-emerald-400";
                  return (
                    <div
                      key={b.id}
                      className="rounded-xl border border-white/10 bg-[#160F0C] p-4 text-xs space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-bold text-[#FF553B]">{b.code}</span>{" "}
                          <span className="font-semibold text-[#F5F0E6]">· {b.name}</span>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            isFull
                              ? "bg-[#FF553B]/25 text-[#FF553B]"
                              : b.isPaused
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {b.enrolledCount}/{b.capacity} · {b.status}
                        </span>
                      </div>

                      {/* Occupancy Progress Bar */}
                      <div>
                        <div className="flex justify-between text-[10px] text-[#B8AAA0] mb-1">
                          <span>
                            Capacity Fill: {b.occupancyPercent}% ({b.availableSeats} seats left)
                          </span>
                          <span>Pending Admissions: {b.pendingAdmissions}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${b.occupancyPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="text-[11px] text-[#B8AAA0]">
                        Intake: {b.intakeMonth || "Custom"} · Start:{" "}
                        {new Date(b.startDate).toLocaleDateString()} ·{" "}
                        {b.endDate ? `End: ${new Date(b.endDate).toLocaleDateString()} · ` : ""}
                        {b.mode}
                      </div>
                      <div className="text-[11px] text-[#B8AAA0]">
                        Teachers:{" "}
                        {(b.assignedTeachers || [])
                          .map((t: any) => `${t.fullName} (${t.designation}${t.approved ? " ✓" : ""})`)
                          .join(", ") || "Unassigned"}
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {b.status !== "ACTIVE" && b.status !== "FULL" && (
                          <button
                            onClick={() => handleStatusUpdate(b.id, "ACTIVE", false)}
                            className="rounded bg-emerald-600/30 px-2.5 py-1 text-emerald-200"
                          >
                            Activate / Open
                          </button>
                        )}
                        {!b.isPaused && b.status !== "PAUSED" && (
                          <button
                            onClick={() => handleStatusUpdate(b.id, "PAUSED", true)}
                            className="rounded bg-amber-600/30 px-2.5 py-1 text-amber-200"
                          >
                            Pause
                          </button>
                        )}
                        {b.status !== "CLOSED" && (
                          <button
                            onClick={() => handleStatusUpdate(b.id, "CLOSED", false)}
                            className="rounded border border-white/15 px-2.5 py-1 text-[#B8AAA0]"
                          >
                            Close Admissions
                          </button>
                        )}
                        {b.status !== "CANCELLED" && (
                          <button
                            onClick={() => handleStatusUpdate(b.id, "CANCELLED", true)}
                            className="rounded bg-red-600/25 px-2.5 py-1 text-red-200"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Monthly Intake Automation + Manual Batch Creation */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#FF553B]/40 bg-[#24150F] p-6 space-y-3 text-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF553B]">
            Monthly 5th Intake Automation (Asia/Kolkata)
          </div>
          <h3 className="text-base font-bold text-[#F5F0E6]">Preview &amp; Generate Intake Batches</h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="month"
              value={intakeMonth}
              onChange={(e) => setIntakeMonth(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
            />
            <input
              type="number"
              min={1}
              max={28}
              value={intakeDay}
              onChange={(e) => setIntakeDay(e.target.value)}
              className="w-16 rounded-xl border border-white/15 bg-[#160F0C] px-2.5 py-2 text-[#F5F0E6]"
            />
            <button
              type="button"
              onClick={handleLoadPreview}
              className="rounded-xl border border-white/20 px-3 py-2 font-semibold text-[#F5F0E6]"
            >
              Preview
            </button>
            <button
              type="button"
              onClick={handleGenerateMonthly}
              className="rounded-xl bg-[#FF553B] px-4 py-2 font-semibold text-white hover:bg-[#F46A4B]"
            >
              Generate Intake Batches
            </button>
          </div>
          {monthlyPreview?.preview && (
            <div className="max-h-48 overflow-y-auto space-y-1.5 pt-2">
              {monthlyPreview.preview.map((item: any) => (
                <div
                  key={item.courseId}
                  className="flex justify-between rounded-lg bg-[#160F0C] px-3 py-2"
                >
                  <span className="text-[#F5F0E6]">
                    {item.courseTitle} ({item.proposedCode})
                  </span>
                  <span className={item.alreadyExists ? "text-emerald-300" : "text-amber-300"}>
                    {item.alreadyExists ? "Exists" : "Ready"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={handleCreateBatch}
          className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3 text-xs"
        >
          <h3 className="text-base font-bold text-[#F5F0E6]">Create Custom / Overflow Batch</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              required
              value={newBatch.courseId}
              onChange={(e) => {
                const c = courses.find((x) => x.id === e.target.value);
                setNewBatch((p) => ({
                  ...p,
                  courseId: e.target.value,
                  capacity: String(c?.intakeCapacity || p.capacity || 50),
                }));
              }}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <input
              placeholder="Custom Batch Name (or auto sequential)"
              value={newBatch.name}
              onChange={(e) => setNewBatch((p) => ({ ...p, name: e.target.value }))}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
            />
            <input
              type="number"
              min={1}
              max={500}
              placeholder="Capacity (50-100)"
              value={newBatch.capacity}
              onChange={(e) => setNewBatch((p) => ({ ...p, capacity: e.target.value }))}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
            />
            <input
              type="month"
              value={newBatch.intakeMonth}
              onChange={(e) => setNewBatch((p) => ({ ...p, intakeMonth: e.target.value }))}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
            />
            <input
              placeholder="Schedule"
              value={newBatch.schedule}
              onChange={(e) => setNewBatch((p) => ({ ...p, schedule: e.target.value }))}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
            />
            <select
              value={newBatch.mode}
              onChange={(e) => setNewBatch((p) => ({ ...p, mode: e.target.value }))}
              className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
            >
              <option value="ONLINE">ONLINE</option>
              <option value="OFFLINE">OFFLINE</option>
              <option value="HYBRID">HYBRID</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#FF553B] px-4 py-2 font-semibold text-white hover:bg-[#F46A4B]"
          >
            Create Sequential Batch
          </button>
        </form>
      </div>
    </div>
  );
}
