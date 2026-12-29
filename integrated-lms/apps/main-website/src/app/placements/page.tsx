import Link from "next/link";
import { ScrollReveal } from "@/components/ScrollReveal";

const stats = [
  { label: "Placement Rate", value: "92%" },
  { label: "Hiring Partners", value: "320+" },
  { label: "Highest Package", value: "₹24 LPA" },
  { label: "Average Package", value: "₹8.4 LPA" }
];

const steps = [
  { title: "01. ATS Resume Optimization", desc: "Built-in ATS checker scores your resume out of 100 and highlights missing technical keywords." },
  { title: "02. Technical Mock Interviews", desc: "1-on-1 DSA, system design, and domain interviews with industry mentors." },
  { title: "03. Portfolio & GitHub Review", desc: "Showcase verified capstone projects and QR-authenticated certificates." },
  { title: "04. Direct Partner Referrals", desc: "Apply directly to 320+ hiring partners through the Student Portal job board." }
];

const stories = [
  { name: "Ananya Reddy", role: "Software Engineer", package: "₹12 LPA", course: "Full-Stack Engineering (PAP)" },
  { name: "Karthik Nair", role: "Data Scientist", package: "₹10.5 LPA", course: "Applied AI & ML" },
  { name: "Priya Sharma", role: "Cloud DevOps Engineer", package: "₹9.2 LPA", course: "Cloud & DevOps" }
];

export default function PlacementsPage() {
  return (
    <div className="bg-[#160F0C] text-[#F5F0E6]">
      <section className="border-b border-white/15 bg-gradient-to-br from-[#24150F] via-[#160F0C] to-[#321B12] py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <ScrollReveal direction="up">
            <span className="inline-block rounded-full border border-[#FF553B]/40 bg-[#FF553B]/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#FF553B]">
              Career Outcomes
            </span>
            <h1 className="mt-4 text-4xl font-extrabold text-white sm:text-5xl">
              GG Educore <span className="text-[#FF553B]">Placements</span>
            </h1>
            <p className="mt-3 max-w-2xl text-base text-[#B8AAA0]">
              Dedicated ATS resume optimization, mock interviews, and direct referrals to 320+ hiring partners.
            </p>
          </ScrollReveal>

          <ScrollReveal direction="left">
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {stats.map((s) => (
                <div key={s.label} className="card-hover rounded-2xl border border-white/15 bg-[#24150F] p-6 text-center">
                  <div className="text-3xl font-extrabold text-[#FF553B]">{s.value}</div>
                  <div className="mt-1 text-sm text-[#B8AAA0]">{s.label}</div>
                </div>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      <section className="border-b border-white/15 bg-[#1D120D] py-16 text-[#F5F0E6]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <ScrollReveal direction="right">
            <h2 className="text-2xl font-extrabold text-white sm:text-3xl">How Our Placement Cell Works</h2>
          </ScrollReveal>
          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            {steps.map((st, i) => (
              <ScrollReveal key={st.title} direction={i % 2 === 0 ? "left" : "right"} delay={i * 100}>
                <div className="card-hover h-full rounded-2xl border border-white/15 bg-[#24150F] p-6">
                  <h3 className="text-lg font-bold text-[#FF553B]">{st.title}</h3>
                  <p className="mt-2 text-sm text-[#B8AAA0]">{st.desc}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <ScrollReveal direction="up">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">Recent Student Outcomes</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {stories.map((s) => (
              <div key={s.name} className="card-hover rounded-2xl border border-white/15 bg-[#24150F] p-6">
                <div className="text-lg font-bold text-white">{s.name}</div>
                <div className="mt-1 text-sm font-semibold text-[#FF553B]">{s.role} · {s.package}</div>
                <div className="mt-3 text-xs text-[#B8AAA0]">Program: {s.course}</div>
              </div>
            ))}
          </div>

          <div className="mt-12 rounded-3xl border border-white/15 bg-gradient-to-r from-[#321B12] to-[#24150F] p-8 text-center">
            <h2 className="text-2xl font-bold text-white">Ready to launch your tech career?</h2>
            <p className="mt-2 text-sm text-[#B8AAA0]">Enroll in a cohort and unlock the Student Portal &amp; Job Board.</p>
            <Link href="/register" className="mt-5 inline-block rounded-lg bg-[#FF553B] px-6 py-3 text-sm font-semibold text-white hover:bg-[#F46A4B]">
              Register Now
            </Link>
          </div>
        </ScrollReveal>
      </section>
    </div>
  );
}
