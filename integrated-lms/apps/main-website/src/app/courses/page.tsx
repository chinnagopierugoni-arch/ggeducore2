"use client";
import { useState } from "react";
import Link from "next/link";
import { Search, Clock, Award, ArrowRight } from "lucide-react";
import { papCourses, internshipCategories } from "@/data/programs";
import { ScrollReveal } from "@/components/ScrollReveal";

export default function CoursesPage() {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  const categories = ["All", ...internshipCategories.map((c) => c.category)];

  const filteredPap = papCourses.filter((c) =>
    c.title.toLowerCase().includes(search.toLowerCase())
  );

  const filteredCategories = internshipCategories
    .filter((cat) => selectedCategory === "All" || cat.category === selectedCategory)
    .map((cat) => ({
      ...cat,
      courses: cat.courses.filter((course) =>
        course.toLowerCase().includes(search.toLowerCase()) ||
        cat.category.toLowerCase().includes(search.toLowerCase())
      )
    }))
    .filter((cat) => cat.courses.length > 0);

  return (
    <div className="bg-[#160F0C] text-[#F5F0E6]">
      {/* Header Banner */}
      <section className="border-b border-white/15 bg-gradient-to-br from-[#24150F] via-[#160F0C] to-[#321B12] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <ScrollReveal direction="up">
            <span className="inline-block rounded-full border border-[#FF553B]/40 bg-[#FF553B]/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#FF553B]">
              GG Educore Academy
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              Programs &amp; <span className="text-[#FF553B]">Courses</span>
            </h1>
            <p className="mt-3 max-w-2xl text-base text-[#B8AAA0]">
              Choose between our <strong>Job Assurance (PAP)</strong> software engineering tracks (₹37,000) or{" "}
              <strong>Training &amp; Internship</strong> programs (₹5,999) across 10 specialized domains.
            </p>

            {/* Search & Category Filter */}
            <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#B8AAA0]" />
                <input
                  type="text"
                  placeholder="Search courses (e.g. Data Science, AI, Cloud, VLSI)..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#160F0C] py-2.5 pl-10 pr-4 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {categories.slice(0, 6).map((cat) => (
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

      {/* PAP / Job Assurance Program */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <ScrollReveal direction="left">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/15 pb-6">
            <div>
              <span className="inline-block rounded-full bg-[#FF553B]/20 px-3 py-1 text-xs font-bold text-[#FF553B]">
                Job Assurance Program (PAP)
              </span>
              <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Software Engineering Tracks — ₹37,000</h2>
              <p className="mt-1 text-sm text-[#B8AAA0]">Mentored by Erugoni Chinna Gopi &amp; Grohit Varma Dandu · Placement Support Included</p>
            </div>
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-lg bg-[#FF553B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#F46A4B]"
            >
              Enroll in PAP <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {filteredPap.map((c, i) => (
              <ScrollReveal key={c.id} direction="up" delay={i * 90}>
                <div className="card-hover flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-[#24150F] p-6">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-[#FF553B]/15 px-3 py-1 text-xs font-semibold text-[#FF553B]">
                        Job Assurance
                      </span>
                      <span className="flex items-center gap-1 text-xs text-[#B8AAA0]">
                        <Clock className="h-3.5 w-3.5" /> {c.duration}
                      </span>
                    </div>
                    <h3 className="mt-4 text-xl font-bold text-white">{c.title}</h3>
                    <p className="mt-2 text-sm text-[#B8AAA0]">
                      Full curriculum, live cohort mentorship, coding sandbox, ATS resume optimization &amp; placement drives.
                    </p>
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t border-white/15 pt-4">
                    <span className="text-xl font-extrabold text-[#F5F0E6]">₹37,000</span>
                    <Link
                      href="/register"
                      className="rounded-lg bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                    >
                      Enroll Now
                    </Link>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* Training & Internship Program (Dark Espresso + Coral Orange) */}
      <section className="border-t border-white/15 bg-[#1D120D] py-16 text-[#F5F0E6]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <ScrollReveal direction="right">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/15 pb-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF553B] px-3 py-1 text-xs font-bold text-white">
                  <Award className="h-3.5 w-3.5" /> Training &amp; Internship Program
                </span>
                <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                  All Internship Domains — ₹5,999
                </h2>
                <p className="mt-1 text-sm text-[#B8AAA0]">
                  Filter by domain above or enroll directly with instant Cashfree checkout (₹1 Demo Test also available).
                </p>
              </div>
              <Link
                href="/register"
                className="rounded-lg bg-[#FF553B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#F46A4B]"
              >
                Enroll in Internship →
              </Link>
            </div>
          </ScrollReveal>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {filteredCategories.map((cat, i) => (
              <ScrollReveal key={cat.category} direction={i % 2 === 0 ? "left" : "right"} delay={(i % 4) * 90}>
                <div className="card-hover h-full rounded-2xl border border-white/15 bg-[#24150F] p-6">
                  <div className="flex items-center justify-between border-b border-white/15 pb-3">
                    <h3 className="text-lg font-bold text-white">{cat.category}</h3>
                    <span className="rounded-full bg-[#FF553B]/20 px-3 py-1 text-xs font-bold text-[#FF553B]">
                      ₹5,999
                    </span>
                  </div>
                  <ul className="mt-4 grid grid-cols-1 gap-2 text-sm text-[#F5F0E6] sm:grid-cols-2">
                    {cat.courses.map((course) => (
                      <li key={course} className="flex items-start gap-2">
                        <span className="font-bold text-[#FF553B]">•</span>
                        <span>{course}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
