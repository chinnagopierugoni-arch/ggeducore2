"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, Clock, Award, ArrowRight, Users, Sparkles } from "lucide-react";
import { API_BASE } from "@/lib/api";
import { useRealtimeSync } from "@/lib/realtime";
import { papCourses, internshipCategories } from "@/data/programs";
import { ScrollReveal } from "@/components/ScrollReveal";

interface PublicCourse {
  id: string;
  code?: string | null;
  title: string;
  category: string;
  courseType: string;
  description?: string | null;
  duration: string;
  feeInPaise: number;
  feeInRupees: number;
  originalFeeInRupees?: number;
  discountInRupees?: number;
  defaultMode?: string;
  certificateEnabled?: boolean;
  enrolledStudents?: number;
  availableSeats?: number;
  nextBatch?: {
    code: string;
    name: string;
    availableSeats: number;
  } | null;
}

function buildFallbackCatalog(): PublicCourse[] {
  const pap: PublicCourse[] = papCourses.map((c) => ({
    id: c.id,
    title: c.title,
    category: "Job Assurance (PAP)",
    courseType: "Placement-Oriented Course",
    description:
      "Full curriculum, live cohort mentorship, coding sandbox, ATS resume optimization & placement drives.",
    duration: c.duration,
    feeInPaise: c.fee * 100,
    feeInRupees: c.fee,
    defaultMode: "HYBRID",
    certificateEnabled: true,
  }));
  const interns: PublicCourse[] = internshipCategories.flatMap((cat) =>
    cat.courses.map((name, i) => ({
      id: `fallback-${cat.category}-${i}`,
      title: name,
      category: cat.category,
      courseType: "Paid Internship",
      description: `Hands-on ${name} training & internship project certification.`,
      duration: "8 Weeks",
      feeInPaise: 599900,
      feeInRupees: 5999,
      defaultMode: "ONLINE",
      certificateEnabled: true,
    }))
  );
  return [...pap, ...interns];
}

export default function CoursesPage() {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedType, setSelectedType] = useState("All");
  const [courses, setCourses] = useState<PublicCourse[]>([]);
  const [loading, setLoading] = useState(true);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/public/courses`);
      if (!res.ok) throw new Error("Catalog offline");
      const data = await res.json();
      if (Array.isArray(data.courses)) {
        setCourses(data.courses);
        setLoading(false);
        return;
      }
    } catch {
      setCourses((prev) => (prev.length ? prev : buildFallbackCatalog()));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useRealtimeSync(null, ["course", "batch", "student", "payment"], () => {
    void loadCatalog();
  });

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(courses.map((c) => c.category))).sort()],
    [courses]
  );

  const courseTypes = useMemo(
    () => ["All", ...Array.from(new Set(courses.map((c) => c.courseType)))],
    [courses]
  );

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (selectedCategory !== "All" && c.category !== selectedCategory) return false;
      if (selectedType !== "All" && c.courseType !== selectedType) return false;
      if (
        q &&
        !c.title.toLowerCase().includes(q) &&
        !c.category.toLowerCase().includes(q) &&
        !(c.code || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [courses, search, selectedCategory, selectedType]);

  const placementCourses = useMemo(
    () =>
      filteredCourses.filter(
        (c) =>
          c.courseType === "Placement-Oriented Course" || c.category === "Job Assurance (PAP)"
      ),
    [filteredCourses]
  );

  const groupedOtherCategories = useMemo(() => {
    const others = filteredCourses.filter(
      (c) =>
        c.courseType !== "Placement-Oriented Course" && c.category !== "Job Assurance (PAP)"
    );
    const map = new Map<string, PublicCourse[]>();
    for (const c of others) {
      const list = map.get(c.category) || [];
      list.push(c);
      map.set(c.category, list);
    }
    return Array.from(map.entries());
  }, [filteredCourses]);

  return (
    <div className="bg-[#160F0C] text-[#F5F0E6]">
      {/* Header Banner */}
      <section className="border-b border-white/15 bg-gradient-to-br from-[#24150F] via-[#160F0C] to-[#321B12] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <ScrollReveal direction="up">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF553B]/40 bg-[#FF553B]/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#FF553B]">
              <Sparkles className="h-3.5 w-3.5" /> Live Central Database Catalog
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              Programs &amp; <span className="text-[#FF553B]">Courses</span>
            </h1>
            <p className="mt-3 max-w-2xl text-base text-[#B8AAA0]">
              Dynamically synchronized with GG EduCore Admin Course &amp; Batch Management — real-time
              fees, open batch seats, and instant Cashfree enrollment.
            </p>

            {/* Search & Filters */}
            <div className="mt-8 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#B8AAA0]" />
                  <input
                    type="text"
                    placeholder="Search courses (e.g. Data Science, AI, Cloud, VLSI, Python)..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#160F0C] py-2.5 pl-10 pr-4 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
                  />
                </div>
                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#24150F] px-3.5 py-2.5 text-xs font-semibold text-[#F5F0E6]"
                >
                  {courseTypes.map((t) => (
                    <option key={t} value={t}>
                      {t === "All" ? "All Program Types" : t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      selectedCategory === cat
                        ? "bg-[#FF553B] text-white"
                        : "border border-white/15 bg-[#24150F] text-[#F5F0E6] hover:border-[#FF553B]"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {loading ? (
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 grid gap-6 md:grid-cols-3 animate-pulse">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-56 rounded-2xl bg-[#24150F]" />
          ))}
        </section>
      ) : (
        <>
          {/* PAP / Placement-Oriented Programs */}
          {placementCourses.length > 0 && (
            <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/15 pb-6">
                <div>
                  <span className="inline-block rounded-full bg-[#FF553B]/20 px-3 py-1 text-xs font-bold text-[#FF553B]">
                    Job Assurance Program (PAP)
                  </span>
                  <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                    Placement-Oriented Engineering Tracks
                  </h2>
                </div>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#FF553B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#F46A4B]"
                >
                  Enroll in PAP <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-8 grid gap-6 md:grid-cols-3">
                {placementCourses.map((c) => (
                  <div
                    key={c.id}
                    className="card-hover flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-[#24150F] p-6"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[#FF553B]/15 px-3 py-1 text-xs font-semibold text-[#FF553B]">
                          {c.code || c.courseType}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-[#B8AAA0]">
                          <Clock className="h-3.5 w-3.5" /> {c.duration}
                        </span>
                      </div>
                      <h3 className="mt-4 text-xl font-bold text-white">{c.title}</h3>
                      <p className="mt-2 text-sm text-[#B8AAA0]">
                        {c.description ||
                          "Full curriculum, live cohort mentorship, coding sandbox, ATS resume optimization & placement drives."}
                      </p>
                      {c.nextBatch && (
                        <div className="mt-3 flex items-center gap-1.5 text-xs text-emerald-300">
                          <Users className="h-3.5 w-3.5" />
                          <span>
                            Next Batch: {c.nextBatch.code} ({c.nextBatch.availableSeats} seats left)
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="mt-6 flex items-center justify-between border-t border-white/15 pt-4">
                      <div>
                        <span className="text-xl font-extrabold text-[#F5F0E6]">
                          ₹{Number(c.feeInRupees).toLocaleString("en-IN")}
                        </span>
                        {c.originalFeeInRupees && c.originalFeeInRupees > c.feeInRupees && (
                          <span className="ml-2 text-xs line-through text-[#B8AAA0]">
                            ₹{Number(c.originalFeeInRupees).toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>
                      <Link
                        href={`/register?courseId=${encodeURIComponent(c.id)}`}
                        className="rounded-lg bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                      >
                        Enroll Now
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Internship & Domain Courses Grouped Dynamically */}
          {groupedOtherCategories.length > 0 && (
            <section className="border-t border-white/15 bg-[#1D120D] py-16 text-[#F5F0E6]">
              <div className="mx-auto max-w-7xl px-4 sm:px-6">
                <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/15 pb-6">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF553B] px-3 py-1 text-xs font-bold text-white">
                      <Award className="h-3.5 w-3.5" /> Training &amp; Internship Programs
                    </span>
                    <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                      All Live Active Programs ({filteredCourses.length - placementCourses.length})
                    </h2>
                  </div>
                  <Link
                    href="/register"
                    className="rounded-lg bg-[#FF553B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#F46A4B]"
                  >
                    Enroll in Internship →
                  </Link>
                </div>

                <div className="mt-8 grid gap-6 md:grid-cols-2">
                  {groupedOtherCategories.map(([catName, catCourses]) => (
                    <div
                      key={catName}
                      className="card-hover h-full rounded-2xl border border-white/15 bg-[#24150F] p-6"
                    >
                      <div className="flex items-center justify-between border-b border-white/15 pb-3">
                        <h3 className="text-lg font-bold text-white">{catName}</h3>
                        <span className="rounded-full bg-[#FF553B]/20 px-3 py-1 text-xs font-bold text-[#FF553B]">
                          {catCourses.length} Tracks
                        </span>
                      </div>
                      <ul className="mt-4 space-y-2.5 text-sm text-[#F5F0E6]">
                        {catCourses.map((c) => (
                          <li
                            key={c.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#160F0C]/60 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white">{c.title}</div>
                              <div className="text-[11px] text-[#B8AAA0]">
                                {c.duration} · {c.defaultMode || "ONLINE"}
                                {c.nextBatch ? ` · Batch ${c.nextBatch.code} (${c.nextBatch.availableSeats} open)` : ""}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-bold text-[#FF553B]">
                                ₹{Number(c.feeInRupees).toLocaleString("en-IN")}
                              </span>
                              <Link
                                href={`/register?courseId=${encodeURIComponent(c.id)}`}
                                className="rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold text-white hover:border-[#FF553B]"
                              >
                                Enroll
                              </Link>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
