import Link from "next/link";
import { BookOpen, Award, Code2, Briefcase, CheckCircle2, ArrowRight } from "lucide-react";

const courses = [
  { title: "Full-Stack Engineering", duration: "24 Weeks", fee: "₹24,999", tag: "Most Popular" },
  { title: "Applied AI & Machine Learning", duration: "20 Weeks", fee: "₹29,999", tag: "Trending" },
  { title: "Cloud & DevOps Architecture", duration: "16 Weeks", fee: "₹21,999", tag: "Job Ready" }
];

const faqs = [
  { q: "How does enrollment work?", a: "Select a course, complete registration, and pay securely via Razorpay. Your Student Portal activates automatically." },
  { q: "Are certificates verifiable?", a: "Yes, every GG Educore certificate includes a unique ID and QR verification URL." }
];

export default function HomePage() {
  return (
    <div>
      {/* 1. Hero */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-warmborder bg-white px-3.5 py-1 text-xs font-semibold text-royal">
              Creamy &amp; White Enterprise LMS
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-navy sm:text-5xl">
              Learn Smarter. <span className="text-royal">Build Your Career.</span>
            </h1>
            <p className="mt-4 text-lg text-slate-600">
              GG Educore unifies structured courses, live mentorship, hands-on coding labs, ATS resume
              scoring, and verified placements in one connected ecosystem.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="rounded-full bg-royal px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700">
                Register &amp; Enroll
              </Link>
              <Link href="/courses" className="rounded-full border border-warmborder bg-white px-6 py-3 text-sm font-semibold text-navy hover:bg-ivory">
                Explore Courses
              </Link>
            </div>
          </div>

          <div className="rounded-3xl border border-warmborder bg-white p-6 shadow-sm">
            <h3 className="text-lg font-bold">GG Educore Ecosystem</h3>
            <p className="text-sm text-slate-500">Everything learners &amp; institutions need</p>
            <div className="mt-5 grid grid-cols-2 gap-3.5">
              <div className="rounded-2xl border border-warmborder bg-cream p-4">
                <BookOpen className="h-5 w-5 text-royal" />
                <div className="mt-2 font-semibold">Interactive LMS</div>
                <div className="text-xs text-slate-600">Structured modules &amp; videos</div>
              </div>
              <div className="rounded-2xl border border-warmborder bg-cream p-4">
                <Code2 className="h-5 w-5 text-royal" />
                <div className="mt-2 font-semibold">Coding Sandbox</div>
                <div className="text-xs text-slate-600">Isolated Monaco execution</div>
              </div>
              <div className="rounded-2xl border border-warmborder bg-cream p-4">
                <Award className="h-5 w-5 text-royal" />
                <div className="mt-2 font-semibold">QR Certificates</div>
                <div className="text-xs text-slate-600">Verified skill credentials</div>
              </div>
              <div className="rounded-2xl border border-warmborder bg-cream p-4">
                <Briefcase className="h-5 w-5 text-royal" />
                <div className="mt-2 font-semibold">Placements</div>
                <div className="text-xs text-slate-600">ATS score &amp; job board</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Placement Stats */}
      <section className="border-y border-warmborder bg-ivory py-10">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 text-center sm:grid-cols-4 sm:px-6">
          <div><div className="text-3xl font-extrabold text-royal">1,540+</div><div className="text-sm text-slate-600">Active Learners</div></div>
          <div><div className="text-3xl font-extrabold text-royal">94.2%</div><div className="text-sm text-slate-600">Completion Rate</div></div>
          <div><div className="text-3xl font-extrabold text-royal">320+</div><div className="text-sm text-slate-600">Hiring Partners</div></div>
          <div><div className="text-3xl font-extrabold text-royal">1,120+</div><div className="text-sm text-slate-600">Verified Certs</div></div>
        </div>
      </section>

      {/* 3. Popular Courses */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-3xl font-bold">Popular Courses</h2>
            <p className="mt-1 text-slate-600">Industry-aligned programs with live mentorship.</p>
          </div>
          <Link href="/courses" className="hidden items-center gap-1 text-sm font-semibold text-royal sm:inline-flex">
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {courses.map((c) => (
            <div key={c.title} className="rounded-2xl border border-warmborder bg-white p-6 shadow-sm">
              <span className="rounded-full bg-cream px-3 py-1 text-xs font-semibold text-royal">{c.tag}</span>
              <h3 className="mt-4 text-xl font-bold">{c.title}</h3>
              <p className="mt-1 text-sm text-slate-600">Duration: {c.duration}</p>
              <div className="mt-6 flex items-center justify-between border-t border-warmborder pt-4">
                <span className="text-lg font-bold text-navy">{c.fee}</span>
                <Link href="/register" className="text-sm font-semibold text-royal hover:underline">Enroll →</Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Why Choose GG Educore & FAQ */}
      <section className="border-t border-warmborder bg-ivory py-16">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 md:grid-cols-2 sm:px-6">
          <div>
            <h2 className="text-2xl font-bold">Why Choose GG Educore?</h2>
            <ul className="mt-4 space-y-3 text-slate-700">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-royal" /> Live cohorts &amp; 1-on-1 mentorship</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-royal" /> Integrated ATS resume scoring &amp; job board</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-royal" /> Secure Razorpay enrollment &amp; instant portal access</li>
            </ul>
          </div>
          <div>
            <h2 className="text-2xl font-bold">Frequently Asked Questions</h2>
            <div className="mt-4 space-y-4">
              {faqs.map((f) => (
                <div key={f.q} className="rounded-2xl border border-warmborder bg-white p-4">
                  <div className="font-semibold">{f.q}</div>
                  <p className="mt-1 text-sm text-slate-600">{f.a}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
