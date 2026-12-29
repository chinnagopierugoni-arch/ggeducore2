import Link from "next/link";

const stats = [
  { label: "Placement Rate", value: "92%" },
  { label: "Hiring Partners", value: "320+" },
  { label: "Highest Package", value: "₹24 LPA" },
  { label: "Average Package", value: "₹8.4 LPA" }
];

export default function PlacementsPage() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <span className="text-xs font-bold uppercase tracking-wider text-royal">Career Outcomes</span>
      <h1 className="mt-1 text-3xl font-bold text-navy">GG Educore Placements</h1>
      <p className="mt-2 text-slate-600">
        Dedicated ATS resume optimization, mock interviews, and direct referrals to 320+ hiring partners.
      </p>

      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-warmborder bg-white p-6 text-center">
            <div className="text-3xl font-extrabold text-royal">{s.value}</div>
            <div className="mt-1 text-sm text-slate-600">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="mt-10 rounded-2xl border border-warmborder bg-ivory p-8 text-center">
        <h2 className="text-xl font-bold text-navy">Ready to launch your tech career?</h2>
        <p className="mt-2 text-sm text-slate-600">Enroll in a cohort and unlock the Student Portal &amp; Job Board.</p>
        <Link href="/register" className="mt-5 inline-block rounded-full bg-royal px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700">
          Register Now
        </Link>
      </div>
    </section>
  );
}
