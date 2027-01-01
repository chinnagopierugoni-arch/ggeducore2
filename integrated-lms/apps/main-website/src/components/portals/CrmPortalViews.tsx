"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { portalFetch } from "@/lib/api";
import { broadcastLocalSync, useRealtimeSync } from "@/lib/realtime";

const LEAD_STAGES = [
  "NEW_ENQUIRY",
  "CONTACTED",
  "INTERESTED",
  "COUNSELLING",
  "ADMISSION_PENDING",
  "ADMITTED",
  "LOST",
  "NOT_INTERESTED",
];

export default function CrmPortalViews({
  activeTab,
  userProfile,
  onSelectTab,
}: {
  activeTab: string;
  userProfile?: any;
  onSelectTab?: (tab: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [kpis, setKpis] = useState<any>({});
  const [courses, setCourses] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [stageFilter, setStageFilter] = useState("");

  const hasAutoApprovePerm = Boolean(
    userProfile?.employee?.canApproveAdmissions ||
      userProfile?.roles?.some((r: string) => ["SUPER_ADMIN", "INSTITUTION_ADMIN"].includes(r))
  );

  const [leadForm, setLeadForm] = useState({
    fullName: "",
    email: "",
    mobile: "",
    city: "",
    interestedCourseId: "",
    preferredBatchId: "",
    qualification: "B.Tech",
    source: "Website",
    priority: "HIGH",
    notes: "",
  });

  const [followUpLeadId, setFollowUpLeadId] = useState("");
  const [followUpForm, setFollowUpForm] = useState({
    channel: "Call",
    summary: "",
    outcome: "Interested",
  });

  const [admForm, setAdmForm] = useState({
    leadId: "",
    fullName: "",
    email: "",
    mobile: "",
    address: "",
    qualification: "B.Tech",
    college: "GG EduCore Partner",
    courseId: "",
    batchId: "",
    feeInRupees: "5999",
    paidInRupees: "5999",
    documentsNote: "ID & Marksheets Verified",
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 5500);
  };

  const loadedStageRef = useRef<string | null>(null);

  const loadAll = useCallback(async (force = false) => {
    if (!force && loadedStageRef.current === stageFilter) {
      setLoading(false);
      return;
    }
    if (loadedStageRef.current === null) setLoading(true);
    setError("");
    try {
      const [metaRes, dashRes, leadsRes, admRes] = await Promise.all([
        portalFetch("crm", "/crm/meta"),
        portalFetch("crm", "/crm/dashboard"),
        portalFetch(
          "crm",
          stageFilter ? `/crm/leads?stage=${encodeURIComponent(stageFilter)}` : "/crm/leads"
        ),
        portalFetch("crm", "/crm/admissions"),
      ]);
      const cList = metaRes.courses || [];
      const bList = metaRes.batches || [];
      setCourses(cList);
      setBatches(bList);
      setKpis(dashRes.kpis || {});
      setLeads(leadsRes.leads || []);
      setAdmissions(admRes.admissions || []);
      if (cList.length > 0) {
        setLeadForm((p) => ({ ...p, interestedCourseId: p.interestedCourseId || cList[0].id }));
        setAdmForm((p) => ({
          ...p,
          courseId: p.courseId || cList[0].id,
          feeInRupees:
            !p.courseId && cList[0].feeInPaise !== undefined
              ? String(Math.round(cList[0].feeInPaise / 100))
              : p.feeInRupees,
        }));
      }
      if (bList.length > 0) {
        setLeadForm((p) => ({ ...p, preferredBatchId: p.preferredBatchId || bList[0].id }));
      }
      loadedStageRef.current = stageFilter;
    } catch (err: any) {
      setError(err?.message || "Failed to load CRM data");
    } finally {
      setLoading(false);
    }
  }, [stageFilter]);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  useRealtimeSync("crm", ["course", "batch", "admission", "student"], () => {
    void loadAll(true);
  });

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await portalFetch("crm", "/crm/leads", {
        method: "POST",
        body: JSON.stringify({
          ...leadForm,
          interestedCourseId: leadForm.interestedCourseId || undefined,
          preferredBatchId: leadForm.preferredBatchId || undefined,
        }),
      });
      showToast(`Lead registered for ${leadForm.fullName}`);
      setLeadForm((p) => ({ ...p, fullName: "", email: "", mobile: "", notes: "" }));
      await loadAll(true);
    } catch (err: any) {
      setError(err?.message || "Lead creation failed");
    }
  };

  const handleStageChange = async (leadId: string, stage: string) => {
    try {
      await portalFetch("crm", `/crm/leads/${leadId}`, {
        method: "PATCH",
        body: JSON.stringify({ stage }),
      });
      showToast(`Lead moved to ${stage}`);
      await loadAll(true);
    } catch (err: any) {
      setError(err?.message || "Stage update failed");
    }
  };

  const handleLogFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpLeadId) return;
    try {
      await portalFetch("crm", `/crm/leads/${followUpLeadId}/follow-ups`, {
        method: "POST",
        body: JSON.stringify(followUpForm),
      });
      showToast("Follow-up logged cleanly.");
      setFollowUpLeadId("");
      setFollowUpForm({ channel: "Call", summary: "", outcome: "Interested" });
      await loadAll(true);
    } catch (err: any) {
      setError(err?.message || "Failed to save follow-up");
    }
  };

  const handleSubmitAdmission = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await portalFetch("crm", "/crm/admissions", {
        method: "POST",
        body: JSON.stringify({
          ...admForm,
          leadId: admForm.leadId || undefined,
          batchId: admForm.batchId || undefined,
          feeInRupees: Number(admForm.feeInRupees) || 5999,
          paidInRupees: Number(admForm.paidInRupees) || 0,
        }),
      });
      showToast(
        `Admission submitted for ${admForm.fullName}! Sent to Admin Approval Queue to generate Student ID & credentials.`
      );
      broadcastLocalSync("admission");
      setAdmForm((p) => ({ ...p, leadId: "", fullName: "", email: "", mobile: "", address: "" }));
      await loadAll(true);
    } catch (err: any) {
      setError(err?.message || "Admission submission failed");
    }
  };

  if (loading && leads.length === 0 && !kpis.totalLeads) {
    return (
      <div className="rounded-2xl border border-white/15 bg-[#24150F] p-8 text-sm text-[#B8AAA0]">
        Loading CRM Portal workspace...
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

      {/* OVERVIEW */}
      {activeTab === "Overview" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Total Enquiries", kpis.totalLeads],
            ["New Enquiries", kpis.newEnquiries],
            ["Contacted / Follow-up", kpis.contactedLeads],
            ["Counselling Scheduled", kpis.counsellingScheduled],
            ["Admission Pending", kpis.admissionPending],
            ["Approved Admissions", kpis.admissionsConfirmed],
            ["Follow-ups Today", kpis.followUpsToday],
            ["Admin Approval Queue", kpis.pendingAdmissionsApproval],
            ["Lost / Rejected", kpis.lostLeads],
            ["Conversion Rate", `${kpis.conversionRate || 0}%`],
          ].map(([label, val]) => (
            <div
              key={String(label)}
              className="rounded-2xl border border-white/15 bg-[#24150F] p-5"
            >
              <div className="text-xs uppercase tracking-wider text-[#B8AAA0]">{label}</div>
              <div className="mt-2 text-2xl font-bold text-[#F5F0E6]">{val ?? 0}</div>
            </div>
          ))}
        </div>
      )}

      {/* LEAD PIPELINE */}
      {activeTab === "Lead Pipeline" && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateLead}
            className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#F5F0E6]">Register New Student Enquiry</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                required
                placeholder="Student Name"
                value={leadForm.fullName}
                onChange={(e) => setLeadForm((p) => ({ ...p, fullName: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                required
                type="email"
                placeholder="Email Address"
                value={leadForm.email}
                onChange={(e) => setLeadForm((p) => ({ ...p, email: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                required
                placeholder="Mobile Number"
                value={leadForm.mobile}
                onChange={(e) => setLeadForm((p) => ({ ...p, mobile: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <select
                value={leadForm.source}
                onChange={(e) => setLeadForm((p) => ({ ...p, source: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {["Website", "Instagram", "WhatsApp", "Referral", "Walk-in", "Google Ads"].map((s) => (
                  <option key={s} value={s}>
                    Source: {s}
                  </option>
                ))}
              </select>
              <select
                value={leadForm.interestedCourseId}
                onChange={(e) => setLeadForm((p) => ({ ...p, interestedCourseId: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <select
                value={leadForm.preferredBatchId}
                onChange={(e) => setLeadForm((p) => ({ ...p, preferredBatchId: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.course?.title} — {b.name} ({new Date(b.startDate).toLocaleDateString()})
                  </option>
                ))}
              </select>
              <input
                placeholder="City / Counselling Notes"
                value={leadForm.notes}
                onChange={(e) => setLeadForm((p) => ({ ...p, notes: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
              >
                Create Lead
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-[#F5F0E6]">
                Enquiry &amp; Counselling Pipeline ({leads.length})
              </h3>
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="">All Pipeline Stages</option>
                {LEAD_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-3">
              {leads.map((l) => (
                <div
                  key={l.id}
                  className="rounded-xl border border-white/10 bg-[#160F0C] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="font-mono text-[#FF553B]">{l.leadCode}</span> ·{" "}
                      <span className="text-sm font-bold text-[#F5F0E6]">{l.fullName}</span> (
                      {l.email} · {l.mobile})
                      <div className="mt-1 text-[#B8AAA0]">
                        Course: {l.interestedCourse?.title || "General"} · Batch:{" "}
                        {l.preferredBatch?.name || "Flexible"} · Source: {l.source}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={l.stage}
                        onChange={(e) => handleStageChange(l.id, e.target.value)}
                        className="rounded-lg border border-white/15 bg-[#24150F] px-2.5 py-1.5 text-xs text-[#F5F0E6]"
                      >
                        {LEAD_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => setFollowUpLeadId(l.id)}
                        className="rounded-lg border border-white/20 px-3 py-1.5 text-[#F5F0E6]"
                      >
                        + Follow-up
                      </button>
                      {l.stage !== "ADMITTED" && (
                        <button
                          onClick={() => {
                            setAdmForm((p) => ({
                              ...p,
                              leadId: l.id,
                              fullName: l.fullName,
                              email: l.email,
                              mobile: l.mobile,
                              courseId: l.interestedCourseId || p.courseId,
                              batchId: l.preferredBatchId || p.batchId,
                            }));
                            onSelectTab?.("Admissions");
                          }}
                          className="rounded-lg bg-[#FF553B] px-3 py-1.5 font-semibold text-white"
                        >
                          Submit Admission →
                        </button>
                      )}
                    </div>
                  </div>
                  {l.followUps?.length > 0 && (
                    <div className="mt-2 border-t border-white/10 pt-2 text-[#B8AAA0]">
                      Latest follow-up ({l.followUps[0].channel}): {l.followUps[0].summary} —{" "}
                      <strong className="text-[#F5F0E6]">{l.followUps[0].outcome}</strong>
                    </div>
                  )}
                </div>
              ))}
              {leads.length === 0 && (
                <p className="text-sm text-[#B8AAA0]">No leads in this pipeline stage yet.</p>
              )}
            </div>
          </div>

          {followUpLeadId && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <form
                onSubmit={handleLogFollowUp}
                className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#24150F] p-6"
              >
                <h4 className="text-lg font-bold text-[#F5F0E6]">Log Counselling Follow-up</h4>
                <select
                  value={followUpForm.channel}
                  onChange={(e) => setFollowUpForm((p) => ({ ...p, channel: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                >
                  <option value="Call">Phone Call</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Counselling Session">Counselling Session</option>
                  <option value="Email">Email</option>
                </select>
                <textarea
                  required
                  rows={3}
                  placeholder="Call summary & next steps..."
                  value={followUpForm.summary}
                  onChange={(e) => setFollowUpForm((p) => ({ ...p, summary: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <input
                  required
                  placeholder="Outcome (e.g., Interested, Ready for Admission)"
                  value={followUpForm.outcome}
                  onChange={(e) => setFollowUpForm((p) => ({ ...p, outcome: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setFollowUpLeadId("")}
                    className="rounded-xl border border-white/20 px-4 py-2 text-xs text-[#F5F0E6]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Save Follow-up
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* ADMISSIONS */}
      {activeTab === "Admissions" && (
        <div className="space-y-6">
          <form
            onSubmit={handleSubmitAdmission}
            className="rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-4"
          >
            <div>
              <h3 className="text-lg font-bold text-[#F5F0E6]">
                Submit Student Admission to Admin Approval Queue
              </h3>
              <p className="text-xs text-[#B8AAA0]">
                {hasAutoApprovePerm
                  ? "Note: Super Admin granted your account admission approval rights."
                  : "Security Policy: CRM submits admissions to Admin Approval Queue. Student portal access activates only after Admin approves the enrolment."}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                required
                placeholder="Student Full Name"
                value={admForm.fullName}
                onChange={(e) => setAdmForm((p) => ({ ...p, fullName: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                required
                type="email"
                placeholder="Student Email"
                value={admForm.email}
                onChange={(e) => setAdmForm((p) => ({ ...p, email: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                required
                placeholder="Mobile"
                value={admForm.mobile}
                onChange={(e) => setAdmForm((p) => ({ ...p, mobile: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Address"
                value={admForm.address}
                onChange={(e) => setAdmForm((p) => ({ ...p, address: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <select
                value={admForm.courseId}
                onChange={(e) => {
                  const chosen = courses.find((c) => c.id === e.target.value);
                  setAdmForm((p) => ({
                    ...p,
                    courseId: e.target.value,
                    batchId: "",
                    feeInRupees:
                      chosen?.feeInPaise !== undefined
                        ? String(Math.round(chosen.feeInPaise / 100))
                        : p.feeInRupees,
                  }));
                }}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} (₹{Math.round((c.feeInPaise || 0) / 100).toLocaleString("en-IN")})
                  </option>
                ))}
              </select>
              <select
                value={admForm.batchId}
                onChange={(e) => setAdmForm((p) => ({ ...p, batchId: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              >
                <option value="">Auto-Allocate Earliest Open Batch (Recommended)</option>
                {batches
                  .filter((b) => !admForm.courseId || b.courseId === admForm.courseId)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code || b.name} ({b.enrolledCount ?? 0}/{b.capacity} seats · {b.status})
                    </option>
                  ))}
              </select>
              <input
                type="number"
                placeholder="Fee (INR)"
                value={admForm.feeInRupees}
                onChange={(e) => setAdmForm((p) => ({ ...p, feeInRupees: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                type="number"
                placeholder="Paid Amount (INR)"
                value={admForm.paidInRupees}
                onChange={(e) => setAdmForm((p) => ({ ...p, paidInRupees: e.target.value }))}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <input
                placeholder="Documents Verified (ID / Marksheets)"
                value={admForm.documentsNote}
                onChange={(e) => setAdmForm((p) => ({ ...p, documentsNote: e.target.value }))}
                className="sm:col-span-3 rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
              >
                Submit for Admin Approval
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-white/15 bg-[#24150F] p-6">
            <h3 className="mb-3 text-lg font-bold text-[#F5F0E6]">
              Admission Records ({admissions.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                  <tr>
                    <th className="py-2 pr-3">Applicant</th>
                    <th className="py-2 pr-3">Course &amp; Batch</th>
                    <th className="py-2 pr-3">Paid / Fee</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {admissions.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#F5F0E6]">{a.fullName}</div>
                        <div className="text-[#B8AAA0]">{a.email}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[#F5F0E6]">
                        {a.course?.title} — {a.batch?.name || "Unassigned"}
                      </td>
                      <td className="py-2.5 pr-3 text-[#F5F0E6]">
                        ₹{Math.round((a.paidInPaise || 0) / 100)} / ₹
                        {Math.round((a.feeInPaise || 0) / 100)}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold ${
                            a.status === "APPROVED"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
