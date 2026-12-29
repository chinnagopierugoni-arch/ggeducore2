import Link from "next/link";

const stats = [
  { label: "Placement Rate", value: "92%" },
  { label: "Hiring Partners", value: "320+" },
  { label: "Highest Package", value: "₹24 LPA" },
  { label: "Average Package", value: "₹8.4 LPA" }
];

const steps = [
  { title: "1. ATS Resume Optimization", desc: "Built-in ATS checker scores your resume out of 100 and highlights missing technical keywords." },
  { title: "2. Technical Mock Interviews", desc: "1-on-1 DSA, system design, and domain interviews with industry mentors." },
  { title: "3. Portfolio & GitHub Review", desc: "Showcase verified capstone projects and QR-authenticated certificates." },
  { title: "4. Direct Partner Referrals", desc: "Apply directly to 320+ hiring partners through the Student Portal job board." }
];

const stories = [
  { name: "Ananya Reddy", role: "Software Engineer", package: "₹12 LPA", course: "Full-Stack Engineering (PAP)" },
  { name: "Karthik Nair", role: "Data Scientist", package: "₹10.5 LPA", course: "Applied AI & ML" },
  { name: "Priya Sharma", role: "Cloud DevOps Engineer", package: "₹9.2 LPA", course: "Cloud & DevOps" }
];

export default function PlacementsPage() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <span className="text-xs font-bold uppercase tracking-wider text-royal">Career Outcomes</span>
      <h1 className="mt-1 text-3xl font-bold text-navy sm:text-4xl">GG Educore Placements</h1>
      <p className="mt-2 max-w-2xl text-slate-600">
        Dedicated ATS resume optimization, mock interviews, and direct referrals to 320+ hiring partners.
      </p>

      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-warmborder bg-white p-6 text-center shadow-sm">
            <div className="text-3xl font-extrabold text-royal">{s.value}</div>
            <div className="mt-1 text-sm text-slate-600">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="mt-14">
        <h2 className="text-2xl font-bold text-navy">How Our Placement Cell Works</h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          {steps.map((st) => (
            <div key={st.title} className="rounded-2xl border border-warmborder bg-white p-6 shadow-sm">
              <h3 className="font-bold text-navy">{st.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{st.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-14">
        <h2 className="text-2xl font-bold text-navy">Recent Student Outcomes</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {stories.map((s) => (
            <div key={s.name} className="rounded-2xl border border-warmborder bg-ivory p-6">
              <div className="text-lg font-bold text-navy">{s.name}</div>
              <div className="text-sm font-semibold text-royal">{s.role} · {s.package}</div>
              <div className="mt-2 text-xs text-slate-500">Program: {s.course}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-12 rounded-2xl border border-warmborder bg-white p-8 text-center shadow-sm">
        <h2 className="text-xl font-bold text-navy">Ready to launch your tech career?</h2>
        <p className="mt-2 text-sm text-slate-600">Enroll in a cohort and unlock the Student Portal &amp; Job Board.</p>
        <Link href="/register" className="mt-5 inline-block rounded-full bg-royal px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700">
          Register Now
        </Link>
      </div>
    </section>
  );
}
