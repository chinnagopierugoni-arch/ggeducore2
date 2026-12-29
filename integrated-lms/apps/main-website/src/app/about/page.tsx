import Link from "next/link";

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

export default function AboutPage() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <span className="text-xs font-bold uppercase tracking-wider text-royal">About GG Educore</span>
      <h1 className="mt-1 text-3xl font-bold text-navy sm:text-4xl">Bridging Education &amp; Industry Readiness</h1>
      <p className="mt-4 max-w-3xl text-slate-600 leading-relaxed">
        GG Educore is an enterprise Learning Management System (LMS) and skill-development ecosystem
        designed for students, colleges, and modern engineering teams. We combine structured
        curriculum, isolated coding labs, ATS resume scoring, and verified placement support.
      </p>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        <div className="rounded-2xl border border-warmborder bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-navy">Our Mission</h2>
          <p className="mt-2 text-sm text-slate-600">
            Empower every learner with practical, job-ready skills and transparent, verifiable credentials.
          </p>
        </div>
        <div className="rounded-2xl border border-warmborder bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-navy">Leadership</h2>
          <p className="mt-2 text-sm text-slate-600">
            Led by <strong>Erugoni Chinna Gopi</strong> and <strong>Grohit Varma Dandu</strong>, building
            scalable ed-tech infrastructure from Bangalore, India.
          </p>
        </div>
      </div>

      <div className="mt-14">
        <h2 className="text-2xl font-bold text-navy">Our 4-Step Learning Methodology</h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {methodology.map((m) => (
            <div key={m.step} className="rounded-2xl border border-warmborder bg-white p-5 shadow-sm">
              <div className="text-xs font-extrabold text-royal">{m.step}</div>
              <h3 className="mt-2 font-bold text-navy">{m.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{m.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-14">
        <h2 className="text-2xl font-bold text-navy">Why Institutions &amp; Students Trust Us</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {values.map((v) => (
            <div key={v.title} className="rounded-2xl border border-warmborder bg-ivory p-6">
              <h3 className="font-bold text-navy">{v.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{v.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-12 rounded-2xl border border-warmborder bg-white p-8 text-center shadow-sm">
        <h2 className="text-xl font-bold text-navy">Start Learning with GG Educore</h2>
        <p className="mt-2 text-sm text-slate-600">Explore our ₹5,999 Internship Programs or ₹37,000 PAP Job Assurance tracks.</p>
        <div className="mt-5 flex justify-center gap-3">
          <Link href="/courses" className="rounded-full border border-warmborder bg-ivory px-6 py-2.5 text-sm font-semibold text-navy">View Courses</Link>
          <Link href="/register" className="rounded-full bg-royal px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">Enroll Now</Link>
        </div>
      </div>
    </section>
  );
}
