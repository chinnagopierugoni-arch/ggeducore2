export default function AboutPage() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <span className="text-xs font-bold uppercase tracking-wider text-royal">About GG Educore</span>
      <h1 className="mt-1 text-3xl font-bold text-navy">Bridging Education &amp; Industry Readiness</h1>
      <p className="mt-4 text-slate-600 leading-relaxed">
        GG Educore is an enterprise Learning Management System (LMS) and skill-development ecosystem
        designed for students, colleges, and modern engineering teams. We combine structured
        curriculum, isolated coding labs, ATS resume scoring, and verified placement support.
      </p>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        <div className="rounded-2xl border border-warmborder bg-white p-6">
          <h2 className="text-lg font-bold text-navy">Our Mission</h2>
          <p className="mt-2 text-sm text-slate-600">
            Empower every learner with practical, job-ready skills and transparent, verifiable credentials.
          </p>
        </div>
        <div className="rounded-2xl border border-warmborder bg-white p-6">
          <h2 className="text-lg font-bold text-navy">Leadership</h2>
          <p className="mt-2 text-sm text-slate-600">
            Led by <strong>Erugoni Chinna Gopi</strong> and <strong>Grohit Varma Dandu</strong>, building
            scalable ed-tech infrastructure from Bangalore, India.
          </p>
        </div>
      </div>
    </section>
  );
}
