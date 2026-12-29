import Link from "next/link";
import { papCourses, internshipCategories } from "@/data/programs";

export default function CoursesPage() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
      <span className="text-xs font-bold uppercase tracking-wider text-royal">GG Educore Academy</span>
      <h1 className="mt-1 text-3xl font-bold text-navy">Programs &amp; Courses</h1>
      <p className="mt-2 text-slate-600">
        Choose between our **Job Assurance (PAP)** software tracks or **Training &amp; Internship** programs.
      </p>

      {/* PAP / Job Assurance Program */}
      <div className="mt-12">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="rounded-full bg-royal/10 px-3 py-1 text-xs font-bold text-royal">Job Assurance Program (PAP)</span>
            <h2 className="mt-2 text-2xl font-bold text-navy">Software Courses — ₹37,000</h2>
          </div>
          <Link href="/register" className="rounded-full bg-royal px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
            Enroll in PAP →
          </Link>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {papCourses.map((c) => (
            <div key={c.id} className="rounded-2xl border border-warmborder bg-white p-6 shadow-sm flex flex-col justify-between">
              <div>
                <span className="rounded-full bg-cream px-3 py-1 text-xs font-semibold text-royal">Job Assurance</span>
                <h3 className="mt-3 text-lg font-bold text-navy">{c.title}</h3>
                <p className="mt-1 text-xs text-slate-500">Duration: {c.duration}</p>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-warmborder pt-4">
                <span className="text-lg font-bold text-navy">₹37,000</span>
                <Link href="/register" className="text-sm font-semibold text-royal hover:underline">Enroll →</Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Training & Internship Program */}
      <div className="mt-16">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="rounded-full bg-teal-600/10 px-3 py-1 text-xs font-bold text-teal-700">Training &amp; Internship Program</span>
            <h2 className="mt-2 text-2xl font-bold text-navy">All Internship Courses — ₹5,999</h2>
          </div>
          <Link href="/register" className="rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">
            Enroll in Internship →
          </Link>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {internshipCategories.map((cat) => (
            <div key={cat.category} className="rounded-2xl border border-warmborder bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between border-b border-warmborder pb-3">
                <h3 className="text-lg font-bold text-navy">{cat.category}</h3>
                <span className="text-sm font-bold text-royal">₹5,999</span>
              </div>
              <ul className="mt-4 grid grid-cols-1 gap-2 text-sm text-slate-700 sm:grid-cols-2">
                {cat.courses.map((course) => (
                  <li key={course} className="flex items-start gap-2">
                    <span className="text-royal">•</span>
                    <span>{course}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
