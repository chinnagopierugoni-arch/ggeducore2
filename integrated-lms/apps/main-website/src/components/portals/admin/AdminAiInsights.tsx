"use client";

import { useCallback, useEffect, useState } from "react";
import { portalFetch } from "@/lib/api";

interface Props {
  onNavigateTab?: (tab: string) => void;
}

export default function AdminAiInsights({ onNavigateTab }: Props) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAi = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await portalFetch("admin", "/admin/ai-insights");
      setData(res);
    } catch (err: any) {
      setError(err?.message || "Failed to load AI Insights & Predictions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAi();
  }, [loadAi]);

  if (loading && !data) {
    return (
      <div className="space-y-4 animate-pulse">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-32 rounded-2xl bg-[#24150F]" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-[#FF553B]/50 bg-[#FF553B]/15 px-4 py-3 text-xs text-[#FFB4A8]">
        {error}
      </div>
    );
  }

  const forecast = data?.admissionForecasting || {};
  const suff = data?.dataSufficiency || {};

  return (
    <div className="space-y-6">
      {/* Governance & Confidence Notice */}
      <div className="rounded-2xl border border-[#FF553B]/40 bg-gradient-to-br from-[#321B12]/70 to-[#24150F] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#FF553B]">
            <span>AI Insights &amp; Predictions · Advisory Only</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[#F5F0E6]">
              Confidence: {suff.confidence || "LIVE"}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#B8AAA0]">{suff.note}</p>
        </div>
        <button
          onClick={loadAi}
          className="rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-[#F5F0E6] hover:border-[#FF553B]"
        >
          Refresh Telemetry
        </button>
      </div>

      {/* A. Admission Forecasting */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Admissions (Last 30d)", forecast.admissionsLast30Days ?? 0],
          ["Admissions (Prev 30d)", forecast.admissionsPrev30Days ?? 0],
          ["Active CRM Pipeline Leads", forecast.activePipelineLeads ?? 0],
          ["Lead Conversion Rate", `${forecast.historicalConversionRatePct ?? 0}%`],
          ["Projected Next Month", forecast.projectedNextMonthAdmissions ?? 0],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-2xl border border-white/15 bg-[#24150F] p-5">
            <div className="text-[11px] uppercase tracking-wider text-[#B8AAA0]">{label}</div>
            <div className="mt-2 text-2xl font-bold text-[#F5F0E6]">{val}</div>
          </div>
        ))}
      </div>

      {/* B. Batch Capacity Prediction Alerts */}
      <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#F5F0E6]">
            B. Batch Capacity Alerts (Advisory — Admin Approves All Batch Creations)
          </h3>
          {onNavigateTab && (
            <button
              onClick={() => onNavigateTab("Batch Management")}
              className="rounded-lg bg-[#FF553B] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Open Batch Management →
            </button>
          )}
        </div>
        {(data?.capacityAlerts || []).length === 0 ? (
          <p className="text-xs text-[#B8AAA0]">
            No batches are currently approaching or exceeding capacity thresholds (&ge;75%).
          </p>
        ) : (
          <div className="space-y-2 text-xs">
            {data.capacityAlerts.map((a: any) => (
              <div
                key={a.batchId}
                className={`rounded-xl border px-4 py-3 flex flex-wrap justify-between gap-2 ${
                  a.severity === "CRITICAL"
                    ? "border-red-500/40 bg-red-500/10 text-red-200"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-200"
                }`}
              >
                <span>{a.advisoryMessage}</span>
                <span className="font-mono font-bold">
                  {a.enrolled}/{a.capacity} ({a.occupancyPct}%)
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* C. Course Performance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3">
          <h3 className="text-base font-bold text-[#F5F0E6]">
            C. Top Enrolled &amp; Revenue Courses
          </h3>
          <div className="space-y-2 text-xs">
            {(data?.coursePerformance?.mostEnrolled || []).map((c: any) => (
              <div
                key={c.courseId}
                className="rounded-xl bg-[#160F0C] p-3 flex justify-between items-center"
              >
                <div>
                  <div className="font-semibold text-[#F5F0E6]">{c.title}</div>
                  <div className="text-[11px] text-[#B8AAA0]">
                    Occupancy: {c.occupancyPct}% · Conversion: {c.conversionPct}% · Est. Demand Next Mo:{" "}
                    {c.projectedNextMonthDemand}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-[#FF553B]">{c.enrolledCount} students</div>
                  <div className="text-[11px] text-emerald-300">
                    ₹{Number(c.revenueInr || 0).toLocaleString("en-IN")}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3">
          <h3 className="text-base font-bold text-[#F5F0E6]">
            Least Enrolled Active Courses (Demand Focus)
          </h3>
          <div className="space-y-2 text-xs">
            {(data?.coursePerformance?.leastEnrolledActive || []).map((c: any) => (
              <div
                key={c.courseId}
                className="rounded-xl bg-[#160F0C] p-3 flex justify-between items-center"
              >
                <div>
                  <div className="font-semibold text-[#F5F0E6]">{c.title}</div>
                  <div className="text-[11px] text-[#B8AAA0]">
                    {c.category} · Open CRM Leads: {c.openLeads}
                  </div>
                </div>
                <div className="font-bold text-[#B8AAA0]">{c.enrolledCount} enrolled</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* D. Student Academic Risk Insights */}
      <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3">
        <h3 className="text-base font-bold text-[#F5F0E6]">
          D. Student Support &amp; Retention Signals ({(data?.studentInsights || []).length})
        </h3>
        {(data?.studentInsights || []).length === 0 ? (
          <p className="text-xs text-[#B8AAA0]">
            No students currently flagged with attendance &lt;75%, overdue assignments, or &lt;50% evaluation marks.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                <tr>
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Course &amp; Batch</th>
                  <th className="py-2 pr-3">Attendance</th>
                  <th className="py-2 pr-3">Pending / Overdue</th>
                  <th className="py-2">Risk Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {data.studentInsights.map((s: any) => (
                  <tr key={`${s.studentId}-${s.batchCode}`}>
                    <td className="py-2 pr-3 font-semibold text-[#F5F0E6]">
                      {s.fullName}{" "}
                      <span className="font-mono text-[10px] text-[#FF553B]">{s.studentCode}</span>
                    </td>
                    <td className="py-2 pr-3 text-[#B8AAA0]">
                      {s.courseTitle} ({s.batchCode || "—"})
                    </td>
                    <td className="py-2 pr-3">
                      {s.attendancePct !== null ? `${s.attendancePct}%` : "No records"}
                    </td>
                    <td className="py-2 pr-3">
                      {s.pendingAssignments} pending / {s.overdueAssignments} overdue
                    </td>
                    <td className="py-2 text-amber-300">{(s.riskFlags || []).join(" · ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* E. Teacher Evaluation & Workload Insights */}
      <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3">
        <h3 className="text-base font-bold text-[#F5F0E6]">
          E. Faculty Workload &amp; Evaluation Insights
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
              <tr>
                <th className="py-2 pr-3">Teacher</th>
                <th className="py-2 pr-3">Batches</th>
                <th className="py-2 pr-3">Students Assigned</th>
                <th className="py-2 pr-3">Awaiting Review</th>
                <th className="py-2">Eval Completion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {(data?.teacherInsights || []).map((t: any) => (
                <tr key={t.teacherId}>
                  <td className="py-2 pr-3 font-semibold text-[#F5F0E6]">
                    {t.fullName}{" "}
                    <span className="font-mono text-[10px] text-[#FF553B]">{t.teacherCode}</span>
                  </td>
                  <td className="py-2 pr-3">{t.assignedBatches}</td>
                  <td className="py-2 pr-3">{t.assignedStudents}</td>
                  <td className="py-2 pr-3 text-amber-300">{t.awaitingEvaluation}</td>
                  <td className="py-2 text-emerald-300 font-semibold">
                    {t.evaluationCompletionPct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
