"use client";

import { useCallback, useEffect, useState } from "react";
import { portalFetch } from "@/lib/api";
import { broadcastLocalSync } from "@/lib/realtime";

const COURSE_TYPES = [
  "Paid Internship",
  "Free / Demo Internship",
  "Placement-Oriented Course",
  "Certification Course",
  "Training Program",
  "Online Course",
  "Offline Course",
];

const CATEGORIES = [
  "Job Assurance (PAP)",
  "Demo & Sandbox",
  "Tech & Data",
  "Cloud & DevOps",
  "AI & Emerging Tech",
  "Security & Networking",
  "Design & Creative",
  "Business, Finance & Management",
  "Life Sciences & Healthcare",
  "Engineering & Core Tech",
  "Software Tools & Platforms",
  "Specialized / Others",
];

interface Props {
  onMutated?: () => void;
}

export default function AdminCourseManagement({ onMutated }: Props) {
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("non_archived");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [metaCategories, setMetaCategories] = useState<string[]>(CATEGORIES);
  const [metaTypes, setMetaTypes] = useState<string[]>(COURSE_TYPES);

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [feeHistoryModal, setFeeHistoryModal] = useState<{ title: string; rows: any[] } | null>(null);

  const emptyForm = {
    title: "",
    code: "",
    category: "Tech & Data",
    courseType: "Paid Internship",
    description: "",
    duration: "8 Weeks",
    durationMonths: "2",
    originalFeeInRupees: "9999",
    discountInRupees: "4000",
    feeInRupees: "5999",
    feeChangeReason: "Admin catalog pricing update",
    effectiveFrom: "",
    imageUrl: "",
    eligibility: "Open to Graduates, Students & Working Professionals",
    certificateEnabled: true,
    defaultMode: "ONLINE",
    defaultSchedule: "Morning · 9:00 AM – 11:00 AM",
    intakeCapacity: "50",
    enableMonthlyIntake: true,
    isPublicVisible: true,
    isActive: true,
    syllabus: "",
  };
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [searchInput]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 5000);
  };

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        q: debouncedSearch,
        category: categoryFilter,
        courseType: typeFilter,
        status: statusFilter,
        page: String(page),
        limit: "20",
      });
      const res = await portalFetch("admin", `/admin/courses?${qs.toString()}`);
      setCourses(res.courses || []);
      setTotal(res.total || 0);
      if (res.meta?.categories?.length) {
        setMetaCategories(Array.from(new Set([...CATEGORIES, ...res.meta.categories])));
      }
      if (res.meta?.courseTypes?.length) {
        setMetaTypes(Array.from(new Set([...COURSE_TYPES, ...res.meta.courseTypes])));
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load courses");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, categoryFilter, typeFilter, statusFilter, page]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const syncAfterMutation = async (msg: string) => {
    showToast(msg);
    broadcastLocalSync("course");
    onMutated?.();
    await loadCourses();
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setModalMode("create");
  };

  const openEditModal = (c: any) => {
    setEditingId(c.id);
    setForm({
      title: c.title || "",
      code: c.code || "",
      category: c.category || "Tech & Data",
      courseType: c.courseType || "Paid Internship",
      description: c.description || "",
      duration: c.duration || "8 Weeks",
      durationMonths: String(c.durationMonths || 2),
      originalFeeInRupees: String(c.originalFeeInRupees ?? c.feeInRupees ?? 5999),
      discountInRupees: String(c.discountInRupees ?? 0),
      feeInRupees: String(c.feeInRupees ?? 5999),
      feeChangeReason: "Admin fee adjustment",
      effectiveFrom: new Date().toISOString().slice(0, 10),
      imageUrl: c.imageUrl || "",
      eligibility: c.eligibility || "",
      certificateEnabled: Boolean(c.certificateEnabled ?? true),
      defaultMode: c.defaultMode || "ONLINE",
      defaultSchedule: c.defaultSchedule || "Morning · 9:00 AM – 11:00 AM",
      intakeCapacity: String(c.intakeCapacity || 50),
      enableMonthlyIntake: Boolean(c.enableMonthlyIntake),
      isPublicVisible: Boolean(c.isPublicVisible ?? true),
      isActive: Boolean(c.isActive),
      syllabus: typeof c.syllabus === "string" ? c.syllabus : c.syllabus ? JSON.stringify(c.syllabus) : "",
    });
    setModalMode("edit");
  };

  const updatePricingFromOriginalOrDiscount = (origStr: string, discStr: string) => {
    const orig = Math.max(0, Number(origStr) || 0);
    const disc = Math.max(0, Math.min(orig, Number(discStr) || 0));
    setForm((p) => ({
      ...p,
      originalFeeInRupees: origStr,
      discountInRupees: discStr,
      feeInRupees: String(orig - disc),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = {
        title: form.title,
        code: form.code || undefined,
        category: form.category,
        courseType: form.courseType,
        description: form.description,
        duration: form.duration,
        durationMonths: Number(form.durationMonths) || 2,
        originalFeeInRupees: Number(form.originalFeeInRupees) || 0,
        discountInRupees: Number(form.discountInRupees) || 0,
        feeInRupees: Number(form.feeInRupees) || 0,
        feeChangeReason: form.feeChangeReason,
        effectiveFrom: form.effectiveFrom || undefined,
        imageUrl: form.imageUrl || undefined,
        eligibility: form.eligibility,
        certificateEnabled: form.certificateEnabled,
        defaultMode: form.defaultMode,
        defaultSchedule: form.defaultSchedule,
        intakeCapacity: Number(form.intakeCapacity) || 50,
        enableMonthlyIntake: form.enableMonthlyIntake,
        isPublicVisible: form.isPublicVisible,
        isActive: form.isActive,
        syllabus: form.syllabus || undefined,
      };

      if (modalMode === "create") {
        await portalFetch("admin", "/admin/courses", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setModalMode(null);
        await syncAfterMutation(`Created "${form.title}" — synced to CRM, Enrolment & Batch schedulers.`);
      } else if (modalMode === "edit" && editingId) {
        await portalFetch("admin", `/admin/courses/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setModalMode(null);
        await syncAfterMutation(`Updated "${form.title}" across connected portals (existing student invoices preserved).`);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to save course");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (c: any) => {
    try {
      await portalFetch("admin", `/admin/courses/${c.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !c.isActive }),
      });
      await syncAfterMutation(`${c.title} marked ${!c.isActive ? "ACTIVE" : "INACTIVE"}.`);
    } catch (err: any) {
      setError(err?.message || "Toggle failed");
    }
  };

  const handleToggleVisibility = async (c: any) => {
    try {
      await portalFetch("admin", `/admin/courses/${c.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPublicVisible: !c.isPublicVisible }),
      });
      await syncAfterMutation(
        `${c.title} is now ${!c.isPublicVisible ? "PUBLICLY VISIBLE" : "HIDDEN FROM PUBLIC"}.`
      );
    } catch (err: any) {
      setError(err?.message || "Visibility update failed");
    }
  };

  const handleArchiveOrRestore = async (c: any) => {
    try {
      const endpoint = c.archivedAt
        ? `/admin/courses/${c.id}/restore`
        : `/admin/courses/${c.id}/archive`;
      const res = await portalFetch("admin", endpoint, { method: "POST" });
      await syncAfterMutation(res.message || "Course status updated");
    } catch (err: any) {
      setError(err?.message || "Archive/restore failed");
    }
  };

  const handleDeleteCourse = async (c: any) => {
    if (!window.confirm(`Attempt permanent deletion of "${c.title}"? This is blocked automatically if students, batches, or payments exist.`)) {
      return;
    }
    try {
      const res = await portalFetch("admin", `/admin/courses/${c.id}`, { method: "DELETE" });
      await syncAfterMutation(res.message || "Course permanently deleted");
    } catch (err: any) {
      setError(err?.message || "Permanent deletion blocked — archive instead.");
    }
  };

  const handleViewFeeHistory = async (c: any) => {
    try {
      const res = await portalFetch("admin", `/admin/courses/${c.id}/fee-history`);
      setFeeHistoryModal({ title: c.title, rows: res.history || [] });
    } catch (err: any) {
      setError(err?.message || "Could not load fee history");
    }
  };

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

      {/* Header + Filters */}
      <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF553B]">
              Central Source of Truth · Synced to CRM, Enrolment &amp; Public Catalog
            </div>
            <h3 className="text-lg font-bold text-[#F5F0E6]">
              Course Management ({total} courses)
            </h3>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="rounded-xl bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
          >
            + Add New Course
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by Course ID, title, category..."
            className="lg:col-span-2 rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
          />
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
          >
            <option value="All">All Categories</option>
            {metaCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
          >
            <option value="All">All Course Types</option>
            {metaTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-xs text-[#F5F0E6]"
          >
            <option value="non_archived">All Unarchived</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
            <option value="archived">Archived Only</option>
            <option value="all">Include Everything</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-white/15 bg-[#24150F] p-5">
        {loading && courses.length === 0 ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 rounded-xl bg-[#160F0C]" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 uppercase text-[#B8AAA0]">
                <tr>
                  <th className="py-2 pr-3">Course ID</th>
                  <th className="py-2 pr-3">Course Name &amp; Description</th>
                  <th className="py-2 pr-3">Category / Type</th>
                  <th className="py-2 pr-3">Duration &amp; Mode</th>
                  <th className="py-2 pr-3">Fee (Orig / Final / Disc)</th>
                  <th className="py-2 pr-3">Capacity &amp; Batches</th>
                  <th className="py-2 pr-3">Status &amp; Visibility</th>
                  <th className="py-2 pr-3">Created</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {courses.map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-3 font-mono text-[#FF553B] whitespace-nowrap">
                      {c.code || c.id.slice(0, 8)}
                    </td>
                    <td className="py-3 pr-3 max-w-xs">
                      <div className="font-semibold text-[#F5F0E6]">{c.title}</div>
                      <div className="line-clamp-2 text-[11px] text-[#B8AAA0]">
                        {c.description || "—"}
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="text-[#F5F0E6]">{c.category}</div>
                      <div className="text-[11px] text-[#B8AAA0]">{c.courseType}</div>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-[#B8AAA0]">
                      <div>{c.duration}</div>
                      <div className="text-[10px]">
                        {c.defaultMode} · 5th Intake: {c.enableMonthlyIntake ? "ON" : "OFF"}
                      </div>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <div className="font-bold text-[#F5F0E6]">
                        ₹{Number(c.feeInRupees || 0).toLocaleString("en-IN")}
                      </div>
                      {c.discountInRupees > 0 && (
                        <div className="text-[10px] text-emerald-300">
                          Orig ₹{Number(c.originalFeeInRupees).toLocaleString("en-IN")} · -₹
                          {Number(c.discountInRupees).toLocaleString("en-IN")}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-[#B8AAA0]">
                      <div className="text-[#F5F0E6] font-semibold">
                        {c.enrolledStudents} enrolled · {c.availableSeats} open seats
                      </div>
                      <div className="text-[10px]">
                        {c.activeBatchesCount} open / {c.totalBatchesCount} batches (cap{" "}
                        {c.intakeCapacity})
                      </div>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <button
                          onClick={() => handleToggleActive(c)}
                          disabled={Boolean(c.archivedAt)}
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold w-fit ${
                            c.archivedAt
                              ? "bg-zinc-600/30 text-zinc-300"
                              : c.isActive
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-red-500/20 text-red-300"
                          }`}
                        >
                          {c.archivedAt ? "ARCHIVED" : c.isActive ? "ACTIVE" : "INACTIVE"}
                        </button>
                        {!c.archivedAt && (
                          <button
                            onClick={() => handleToggleVisibility(c)}
                            className={`rounded-full px-2 py-0.5 text-[10px] w-fit ${
                              c.isPublicVisible
                                ? "bg-sky-500/20 text-sky-300"
                                : "bg-white/10 text-[#B8AAA0]"
                            }`}
                          >
                            {c.isPublicVisible ? "Public Visible" : "Hidden Public"}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-[11px] text-[#B8AAA0]">
                      {new Date(c.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          onClick={() => openEditModal(c)}
                          className="rounded-lg border border-white/15 px-2 py-1 text-[#F5F0E6] hover:border-[#FF553B]"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleViewFeeHistory(c)}
                          className="rounded-lg border border-white/15 px-2 py-1 text-sky-300"
                        >
                          Fee Log ({c.feeHistoryCount ?? 0})
                        </button>
                        <button
                          onClick={() => handleArchiveOrRestore(c)}
                          className="rounded-lg bg-amber-600/25 px-2 py-1 text-amber-200"
                        >
                          {c.archivedAt ? "Restore" : "Archive"}
                        </button>
                        <button
                          onClick={() => handleDeleteCourse(c)}
                          className="rounded-lg bg-red-600/25 px-2 py-1 text-red-200"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {courses.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-[#B8AAA0]">
                      No courses match the active search/filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {total > 20 && (
          <div className="mt-4 flex items-center justify-between text-xs text-[#B8AAA0]">
            <span>
              Page {page} of {Math.ceil(total / 20)} ({total} total)
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-white/15 px-3 py-1 disabled:opacity-40"
              >
                Prev
              </button>
              <button
                disabled={page * 20 >= total}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-white/15 px-3 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Course Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-3xl space-y-4 rounded-2xl border border-white/15 bg-[#24150F] p-6 my-8"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-lg font-bold text-[#F5F0E6]">
                {modalMode === "create" ? "Add New Course" : `Edit Course · ${form.code || ""}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="text-xs text-[#B8AAA0] hover:text-white"
              >
                Close ✕
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div className="sm:col-span-2">
                <label className="text-[11px] text-[#B8AAA0]">Course Name *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Python Full Stack Development"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#B8AAA0]">Course Code</label>
                <input
                  value={form.code}
                  onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="Auto or e.g. PY-FS-01"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#B8AAA0]">Category *</label>
                <input
                  list="gg-course-categories"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
                <datalist id="gg-course-categories">
                  {metaCategories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="text-[11px] text-[#B8AAA0]">Course Type *</label>
                <input
                  list="gg-course-types"
                  value={form.courseType}
                  onChange={(e) => setForm((p) => ({ ...p, courseType: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
                <datalist id="gg-course-types">
                  {metaTypes.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="text-[11px] text-[#B8AAA0]">Course Mode</label>
                <select
                  value={form.defaultMode}
                  onChange={(e) => setForm((p) => ({ ...p, defaultMode: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                >
                  <option value="ONLINE">Online</option>
                  <option value="OFFLINE">Offline</option>
                  <option value="HYBRID">Hybrid</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-[#B8AAA0]">Original Fee (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={form.originalFeeInRupees}
                  onChange={(e) =>
                    updatePricingFromOriginalOrDiscount(e.target.value, form.discountInRupees)
                  }
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#B8AAA0]">Discount (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={form.discountInRupees}
                  onChange={(e) =>
                    updatePricingFromOriginalOrDiscount(form.originalFeeInRupees, e.target.value)
                  }
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#FF553B] font-semibold">Final Payable Fee (INR) *</label>
                <input
                  required
                  type="number"
                  min={0}
                  value={form.feeInRupees}
                  onChange={(e) => setForm((p) => ({ ...p, feeInRupees: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-[#FF553B]/40 bg-[#160F0C] px-3 py-2 font-bold text-[#F5F0E6]"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#B8AAA0]">Duration Label *</label>
                <input
                  required
                  value={form.duration}
                  onChange={(e) => setForm((p) => ({ ...p, duration: e.target.value }))}
                  placeholder="e.g. 6 Months / 12 Weeks"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#B8AAA0]">Duration (Months)</label>
                <input
                  type="number"
                  min={1}
                  max={48}
                  value={form.durationMonths}
                  onChange={(e) => setForm((p) => ({ ...p, durationMonths: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#B8AAA0]">Default Batch Capacity (50–100+)</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={form.intakeCapacity}
                  onChange={(e) => setForm((p) => ({ ...p, intakeCapacity: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[11px] text-[#B8AAA0]">Eligibility</label>
                <input
                  value={form.eligibility}
                  onChange={(e) => setForm((p) => ({ ...p, eligibility: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#B8AAA0]">Course Image URL</label>
                <input
                  value={form.imageUrl}
                  onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="/hero-student.jpg"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="text-[11px] text-[#B8AAA0]">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="text-[11px] text-[#B8AAA0]">Syllabus Outline</label>
                <textarea
                  rows={2}
                  value={form.syllabus}
                  onChange={(e) => setForm((p) => ({ ...p, syllabus: e.target.value }))}
                  placeholder="Week 1: Core Foundations, Week 2: Projects..."
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                />
              </div>
              {modalMode === "edit" && (
                <>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] text-[#B8AAA0]">Fee Change Reason (Saved in Fee History)</label>
                    <input
                      value={form.feeChangeReason}
                      onChange={(e) => setForm((p) => ({ ...p, feeChangeReason: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#B8AAA0]">Effective Date</label>
                    <input
                      type="date"
                      value={form.effectiveFrom}
                      onChange={(e) => setForm((p) => ({ ...p, effectiveFrom: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#160F0C] px-3 py-2 text-[#F5F0E6]"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-wrap gap-4 border-t border-white/10 pt-3 text-xs text-[#F5F0E6]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                />
                Course Active (Available for Admissions)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.isPublicVisible}
                  onChange={(e) => setForm((p) => ({ ...p, isPublicVisible: e.target.checked }))}
                />
                Public Visibility (Show on /courses &amp; /register)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.enableMonthlyIntake}
                  onChange={(e) => setForm((p) => ({ ...p, enableMonthlyIntake: e.target.checked }))}
                />
                5th-of-Month Auto-Batch
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.certificateEnabled}
                  onChange={(e) => setForm((p) => ({ ...p, certificateEnabled: e.target.checked }))}
                />
                Certificate Enabled
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-xl border border-white/20 px-4 py-2 text-xs text-[#F5F0E6]"
              >
                Cancel
              </button>
              <button
                disabled={saving}
                type="submit"
                className="rounded-xl bg-[#FF553B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B] disabled:opacity-50"
              >
                {saving ? "Saving..." : modalMode === "create" ? "Create & Sync Course" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fee History Modal */}
      {feeHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#24150F] p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold text-[#F5F0E6]">
                Fee Revision History · {feeHistoryModal.title}
              </h4>
              <button
                onClick={() => setFeeHistoryModal(null)}
                className="text-xs text-[#B8AAA0] hover:text-white"
              >
                Close ✕
              </button>
            </div>
            <p className="text-[11px] text-[#B8AAA0]">
              Fee changes apply only to future enrollments. Existing students keep their agreed fee on record.
            </p>
            <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
              {feeHistoryModal.rows.length === 0 ? (
                <p className="text-[#B8AAA0]">No fee revisions logged yet.</p>
              ) : (
                feeHistoryModal.rows.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-white/10 bg-[#160F0C] p-3 flex justify-between"
                  >
                    <div>
                      <div className="font-semibold text-[#F5F0E6]">
                        ₹{Math.round(r.previousFeeInPaise / 100).toLocaleString("en-IN")} → ₹
                        {Math.round(r.newFeeInPaise / 100).toLocaleString("en-IN")}
                      </div>
                      <div className="text-[11px] text-[#B8AAA0]">{r.reason || "Admin update"}</div>
                    </div>
                    <div className="text-right text-[11px] text-[#B8AAA0]">
                      <div>Effective: {new Date(r.effectiveFrom).toLocaleDateString()}</div>
                      <div>{new Date(r.createdAt).toLocaleString()}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
