import Link from "next/link";
import { ScrollReveal } from "@/components/ScrollReveal";

const methodology = [
  { step: "01", title: "Structured Learning", desc: "Industry-curated video modules, live cohorts, and clear weekly milestones." },
  { step: "02", title: "Hands-On Coding Labs", desc: "Practice in isolated cloud sandboxes with real-world assignments and projects." },
  { step: "03", title: "1-on-1 Mentorship", desc: "Dedicated code reviews, doubt-clearing sessions, and career guidance." },
  { step: "04", title: "Verified Placements", desc: "ATS resume optimization, mock interviews, and direct hiring partner referrals." }
];

const values = [
  { title: "Outcome-Driven Curriculum", desc: "Every course is mapped to current hiring requirements across software, AI, cloud, and core engineering." },
  { title: "Transparent Credentials", desc: "QR-verified certificates backed by completed projects and proctored assessments." },
  { title: "Institutional Scale", desc: "Built for both individual learners and college/university cohorts with unified analytics." }
];

const timeline = [
  { year: "Foundation", title: "GG Empire Technology & Intelligence Pvt Ltd", desc: "Established to build intelligent, unified software and education infrastructure from Bangalore, India." },
  { year: "GG Educore", title: "Enterprise LMS Launch", desc: "Launched GG Educore with integrated Student, CRM, HRM, and Super Admin portals." },
  { year: "Today", title: "50+ Programs & 320+ Hiring Partners", desc: "Empowering learners nationwide through ₹5,999 Internship tracks and ₹37,000 PAP Job Assurance cohorts." }
];

export default function AboutPage() {
  return (
    <div className="bg-[#160F0C] text-[#F5F0E6]">
      <section className="border-b border-white/15 bg-gradient-to-br from-[#24150F] via-[#160F0C] to-[#321B12] py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <ScrollReveal direction="up">
            <span className="inline-block rounded-full border border-[#FF553B]/40 bg-[#FF553B]/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#FF553B]">
              About GG Educore
            </span>
            <h1 className="mt-4 text-4xl font-extrabold text-white sm:text-5xl">
              Bridging Education &amp; <span className="text-[#FF553B]">Industry Readiness</span>
            </h1>
            <p className="mt-4 max-w-3xl text-base leading-relaxed text-[#B8AAA0]">
              GG Educore is the flagship EdTech platform built by <strong>GG Empire Technology and Intelligence Private Limited</strong>.
              We empower students, colleges, and modern engineering teams with structured learning, isolated coding labs,
              ATS resume optimization, and verified placement pathways.
            </p>
          </ScrollReveal>

          <ScrollReveal direction="left">
            <div className="mt-10 grid gap-6 sm:grid-cols-2">
              <div className="card-hover rounded-2xl border border-white/15 bg-[#24150F] p-7">
                <span className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">Our Mission &amp; Vision</span>
                <h2 className="mt-2 text-xl font-bold text-white">Innovate · Intelligently · Empower Globally</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#B8AAA0]">
                  Empower every learner with practical, job-ready skills and transparent, verifiable credentials—eliminating
                  the gap between classroom theory and enterprise execution.
                </p>
              </div>
              <div className="card-hover rounded-2xl border border-white/15 bg-[#24150F] p-7">
                <span className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">Leadership</span>
                <h2 className="mt-2 text-xl font-bold text-white">Founding Team</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#B8AAA0]">
                  Led by <strong className="text-white">Erugoni Chinna Gopi</strong> and{" "}
                  <strong className="text-white">Grohit Varma Dandu</strong>, architecting scalable learning and
                  intelligence infrastructure from Bangalore, India.
                </p>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Dark Espresso Methodology Section */}
      <section className="border-b border-white/15 bg-[#1D120D] py-16 text-[#F5F0E6]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <ScrollReveal direction="right">
            <span className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">How We Train</span>
            <h2 className="mt-1 text-3xl font-extrabold text-white">Our 4-Step Learning Methodology</h2>
          </ScrollReveal>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {methodology.map((m, i) => (
              <ScrollReveal key={m.step} direction="up" delay={i * 100}>
                <div className="card-hover h-full rounded-2xl border border-white/15 bg-[#24150F] p-6">
                  <div className="text-2xl font-extrabold text-[#FF553B]">{m.step}</div>
                  <h3 className="mt-2 text-lg font-bold text-white">{m.title}</h3>
                  <p className="mt-2 text-sm text-[#B8AAA0]">{m.desc}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Journey Timeline & Trust Pillars */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <ScrollReveal direction="left">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">Our Journey &amp; Pillars</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {timeline.map((t) => (
              <div key={t.year} className="card-hover rounded-2xl border border-white/15 bg-[#24150F] p-6">
                <span className="rounded-full bg-[#FF553B]/15 px-3 py-1 text-xs font-bold text-[#FF553B]">{t.year}</span>
                <h3 className="mt-3 text-lg font-bold text-white">{t.title}</h3>
                <p className="mt-2 text-sm text-[#B8AAA0]">{t.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {values.map((v) => (
              <div key={v.title} className="rounded-2xl border border-white/15 bg-[#321B12]/50 p-6">
                <h3 className="font-bold text-white">{v.title}</h3>
                <p className="mt-2 text-sm text-[#B8AAA0]">{v.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 rounded-3xl border border-white/15 bg-gradient-to-r from-[#321B12] to-[#24150F] p-8 text-center">
            <h2 className="text-2xl font-bold text-white">Start Learning with GG Educore</h2>
            <p className="mt-2 text-sm text-[#B8AAA0]">Explore our ₹5,999 Internship Programs or ₹37,000 PAP Job Assurance tracks.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href="/courses" className="rounded-lg border border-white/25 px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/10">
                View Courses
              </Link>
              <Link href="/register" className="rounded-lg bg-[#FF553B] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#F46A4B]">
                Enroll Now
              </Link>
            </div>
          </div>
        </ScrollReveal>
      </section>
    </div>
  );
}
