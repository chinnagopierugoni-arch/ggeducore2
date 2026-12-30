import Link from "next/link";
import { Play, Sparkles, ArrowRight, BookOpen, Code2, Award, Briefcase } from "lucide-react";
import { ScrollReveal } from "@/components/ScrollReveal";

const courses = [
  { title: "Full-Stack Engineering (PAP)", duration: "24 Weeks", fee: "₹37,000", tag: "Job Assurance" },
  { title: "Applied AI & Machine Learning", duration: "20 Weeks", fee: "₹5,999", tag: "Internship" },
  { title: "Cloud & DevOps Architecture", duration: "16 Weeks", fee: "₹5,999", tag: "Internship" }
];

const benefits = [
  { num: "01", title: "Structured Learning", desc: "Industry-aligned modules, live cohorts, and weekly milestones." },
  { num: "02", title: "Expert Instruction", desc: "Learn directly from practicing engineers and domain mentors." },
  { num: "03", title: "Flexible Schedule", desc: "Self-paced recordings plus live doubt-clearing sessions." },
  { num: "04", title: "ATS Resume Checker", desc: "Built-in resume scoring and keyword optimization." },
  { num: "05", title: "Practical Projects", desc: "Hands-on coding labs and GitHub-ready capstone builds." },
  { num: "06", title: "Verified Placements", desc: "QR-verified certificates and 320+ hiring partner referrals." }
];

const testimonials = [
  { quote: "GG Educore transformed how our batch practiced coding and prepared for technical interviews.", name: "Ananya Reddy", role: "Software Engineer · ₹12 LPA" },
  { quote: "The ATS resume checker and live mentorship helped me transition straight into Data Science.", name: "Karthik Nair", role: "Data Scientist · ₹10.5 LPA" }
];

export default function HomePage() {
  return (
    <div className="bg-[#160F0C] text-[#F5F0E6]">
      {/* Celebration Offer Banner */}
      <div className="bg-[#FF553B] px-3 py-1.5 sm:px-4 sm:py-2 text-center text-[11px] font-semibold text-white sm:text-sm">
        🎉 New Year Offer: Internships <span className="underline">₹5,999</span> · PAP{" "}
        <span className="underline">₹37,000</span>{" "}
        <Link href="/register" className="ml-1 font-bold underline whitespace-nowrap">Enroll →</Link>
      </div>

      {/* 1. Reference-Matched Educore Hero (Mobile-First Order, Desktop Exact Reference) */}
      <section className="relative overflow-hidden border-b border-white/15 bg-[radial-gradient(circle_at_60%_35%,#321B12_0%,#24150F_45%,#160F0C_100%)]">
        {/* Decorative subtle curve */}
        <div className="pointer-events-none absolute -right-40 top-10 h-[520px] w-[520px] rounded-full border border-white/10" />

        <div className="mx-auto grid max-w-7xl lg:grid-cols-12">
          {/* Left Rail (25% on desktop; crisp 2-card row below hero on mobile) */}
          <div className="order-2 grid grid-cols-2 border-t border-white/15 lg:order-1 lg:col-span-3 lg:flex lg:flex-col lg:justify-between lg:border-t-0 lg:border-r">
            <div className="flex flex-col items-center justify-center border-r border-white/15 px-4 py-6 text-center lg:border-r-0 lg:px-6 lg:py-20">
              <div className="grid h-10 w-10 sm:h-12 sm:w-12 place-items-center rounded-full bg-[#FF553B] text-white shadow-lg">
                <Sparkles className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="mt-3 sm:mt-5 space-y-0.5 sm:space-y-1 text-sm sm:text-lg font-medium text-[#F5F0E6]">
                <div>Empower</div>
                <div>Evolve</div>
                <div>Excel</div>
              </div>
              <Link href="/about" className="mt-3 sm:mt-5 inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[#B8AAA0] underline underline-offset-4 hover:text-[#FF553B]">
                Our Story <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              </Link>
            </div>

            {/* Coral Impact Card */}
            <div className="flex flex-col justify-between bg-[#FF553B] p-4 sm:p-6 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded border border-white/50 px-2.5 py-0.5 sm:px-3 sm:py-1 text-[10px] sm:text-xs font-semibold">
                  Our Impact
                </span>
                <div className="flex gap-1">
                  <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-white" />
                  <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-white/50" />
                  <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-white/50" />
                </div>
              </div>
              <div className="mt-4 sm:mt-6 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <div className="text-2xl sm:text-4xl font-extrabold leading-none">50k<sup className="text-sm sm:text-xl">+</sup></div>
                  <div className="mt-1 text-[11px] sm:text-xs text-white/85">Learners &amp; Alumni</div>
                </div>
                <div className="flex -space-x-2">
                  <span className="grid h-6 w-6 sm:h-8 sm:w-8 place-items-center rounded-full border-2 border-[#FF553B] bg-[#160F0C] text-[9px] sm:text-[10px] font-bold">EG</span>
                  <span className="grid h-6 w-6 sm:h-8 sm:w-8 place-items-center rounded-full border-2 border-[#FF553B] bg-[#F5F0E6] text-[9px] sm:text-[10px] font-bold text-[#160F0C]">GV</span>
                  <span className="grid h-6 w-6 sm:h-8 sm:w-8 place-items-center rounded-full border-2 border-[#FF553B] bg-[#321B12] text-[9px] sm:text-[10px] font-bold">AR</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Main Hero Content (First above-the-fold on Mobile, 75% on Desktop) */}
          <div className="relative order-1 flex flex-col justify-between lg:order-2 lg:col-span-9">
            {/* Glowing dot on divider line */}
            <div className="hidden lg:grid absolute -left-3 top-1/3 z-20 h-6 w-6 place-items-center rounded-full border border-white/25 bg-[#160F0C]">
              <span className="h-2 w-2 rounded-full bg-[#FF553B]" />
            </div>

            <div className="relative overflow-hidden min-h-[550px] sm:min-h-[590px] lg:min-h-[480px] flex flex-col justify-end lg:justify-center">
              {/* Full-bleed Hero Background Image (for Hero banner only) */}
              <img
                src="/hero-student.jpg"
                alt="GG Educore Female Student Studying Online with Laptop and Books"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_22%] lg:w-[60%] lg:object-[center_30%]"
              />
              {/* Seamless Dark Espresso Scrims for Contrast & Edge Blending */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#160F0C] via-[#160F0C]/65 to-[#160F0C]/15 lg:bg-[linear-gradient(90deg,rgba(22,15,12,0.55)_0%,rgba(22,15,12,0)_14%,rgba(22,15,12,0.12)_35%,rgba(22,15,12,0.88)_52%,rgba(22,15,12,0.98)_65%,#160F0C_100%)]" />
              <div className="pointer-events-none absolute inset-0 hidden lg:block bg-gradient-to-t from-[#160F0C]/75 via-transparent to-[#160F0C]/20" />

              {/* Large Headline + CTAs */}
              <div className="relative z-10 px-5 pt-56 pb-7 sm:px-10 sm:pt-64 lg:ml-auto lg:w-[55%] lg:py-12 lg:pl-6 lg:pr-10">
                <span className="mb-3 inline-block rounded-full border border-[#FF553B]/50 bg-[#160F0C]/80 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FF553B] backdrop-blur-sm lg:hidden">
                  GG Educore LMS
                </span>
                <h1 className="text-[34px] font-bold leading-[1.08] tracking-tight text-white drop-shadow-sm sm:text-5xl lg:text-[54px]">
                  Learn Faster<br />
                  Grow Smarter<br />
                  <span className="text-[#F5F0E6]">Towards Future</span>
                </h1>
                <p className="mt-3.5 max-w-lg text-sm leading-relaxed text-[#E3D8CF] sm:mt-4 sm:text-base lg:text-[#B8AAA0]">
                  GG Educore unifies 50+ industry courses, isolated coding labs, ATS resume scoring,
                  and verified placements into one connected platform.
                </p>
                <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-7 sm:flex sm:flex-wrap">
                  <Link
                    href="/register"
                    className="rounded-xl bg-[#FF553B] px-4 py-3 text-center text-xs sm:px-6 sm:text-sm font-semibold text-white shadow-lg transition hover:bg-[#F46A4B]"
                  >
                    Register Now
                  </Link>
                  <Link
                    href="/courses"
                    className="rounded-xl border border-white/30 bg-[#160F0C]/50 px-4 py-3 text-center text-xs sm:px-6 sm:text-sm font-semibold text-white backdrop-blur-sm transition hover:border-[#FF553B] hover:bg-white/10"
                  >
                    Explore Courses
                  </Link>
                </div>
              </div>
            </div>

            {/* Bottom Contrasting Cream Step Card + Video Intro */}
            <div className="grid items-stretch lg:grid-cols-12">
              <div className="bg-[#F5F0E6] p-5 text-[#160F0C] sm:p-8 lg:col-span-8">
                <div className="grid gap-4 sm:grid-cols-2 sm:items-center sm:gap-6">
                  <div>
                    <h2 className="text-lg font-bold leading-snug text-[#160F0C] sm:text-2xl">
                      Ready To Master<br />Your Own Future?
                    </h2>
                    <Link
                      href="/register"
                      className="mt-3.5 inline-block rounded-lg bg-[#FF553B] px-5 py-2.5 text-xs font-semibold text-white shadow transition hover:bg-[#F46A4B]"
                    >
                      Join Our Community
                    </Link>
                  </div>
                  <div className="border-t border-[#160F0C]/15 pt-3.5 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
                    <div className="text-xs font-bold text-[#160F0C]">/ Step 1</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5A4A42]">
                      Access expert training, hands-on coding labs, and verified placements to build a solid foundation starting today.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-row items-center justify-between gap-4 border-t border-white/15 bg-[#1C120E] px-5 py-4 text-left lg:col-span-4 lg:flex-col lg:justify-center lg:border-l lg:border-t-0 lg:p-6 lg:text-center">
                <div className="flex items-center gap-2 shrink-0">
                  <Link href="/courses" className="grid h-10 w-10 place-items-center rounded-full bg-[#FF553B] text-white transition hover:scale-105">
                    <Play className="h-4 w-4 fill-current" />
                  </Link>
                  <img src="/logo.jpg" alt="Faculty" className="h-10 w-10 rounded-full border border-white/20 object-cover" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-[#F5F0E6]">
                    Perfect your learning with expert faculties
                  </p>
                  <Link href="/about" className="mt-1 inline-block text-xs font-semibold text-[#B8AAA0] underline underline-offset-4 hover:text-[#FF553B]">
                    View Demo →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Ecosystem Modules (Dark Espresso + Coral Orange + Staggered Step Animations) */}
      <section className="border-b border-white/15 bg-[#1D120D] py-16 text-[#F5F0E6]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <ScrollReveal direction="left">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">One Connected Platform</span>
                <h2 className="mt-1 text-3xl font-extrabold text-white">GG Educore Ecosystem</h2>
              </div>
              <Link href="/login" className="rounded-lg bg-[#FF553B] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#F46A4B]">
                Open Portals →
              </Link>
            </div>
          </ScrollReveal>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: BookOpen, title: "Interactive LMS", desc: "Structured modules, live cohorts & assignments" },
              { icon: Code2, title: "Coding Sandbox", desc: "Isolated execution across multiple languages" },
              { icon: Award, title: "QR Certificates", desc: "Tamper-proof credentials upon completion" },
              { icon: Briefcase, title: "ATS & Placements", desc: "Resume scoring & 320+ hiring partners" }
            ].map((item, i) => (
              <ScrollReveal key={item.title} direction={i % 2 === 0 ? "left" : "right"} delay={i * 100}>
                <div className="card-hover h-full rounded-2xl border border-white/15 bg-[#24150F] p-6">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#FF553B]/15 text-[#FF553B]">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-white">{item.title}</h3>
                  <p className="mt-1 text-sm text-[#B8AAA0]">{item.desc}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Benefits 01-06 */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <ScrollReveal direction="right">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">Why Choose Us</span>
              <h2 className="mt-1 text-3xl font-extrabold text-white">Learning Benefits</h2>
            </div>
            <Link href="/about" className="rounded-lg border border-white/20 px-5 py-2.5 text-xs font-semibold text-white hover:border-[#FF553B]">
              About GG Educore
            </Link>
          </div>
        </ScrollReveal>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {benefits.map((b, i) => (
            <ScrollReveal key={b.num} direction="up" delay={i * 90}>
              <div className="card-hover h-full rounded-2xl border border-white/15 bg-[#24150F] p-6">
                <div className="text-2xl font-extrabold text-[#FF553B]">{b.num}</div>
                <h3 className="mt-2 text-lg font-bold text-white">{b.title}</h3>
                <p className="mt-1 text-sm text-[#B8AAA0]">{b.desc}</p>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* 4. Popular Courses */}
      <section className="border-t border-white/15 bg-[#24150F]/60 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <ScrollReveal direction="left">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">Featured Tracks</span>
                <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-white">Popular Courses</h2>
              </div>
              <Link href="/courses" className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#FF553B]">
                View all 50+ courses <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </ScrollReveal>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {courses.map((c, i) => (
              <ScrollReveal key={c.title} direction="up" delay={i * 110}>
                <div className="card-hover flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-[#160F0C] p-6">
                  <div>
                    <span className="rounded-full bg-[#FF553B]/15 px-3 py-1 text-xs font-semibold text-[#FF553B]">{c.tag}</span>
                    <h3 className="mt-4 text-xl font-bold text-white">{c.title}</h3>
                    <p className="mt-1 text-sm text-[#B8AAA0]">Duration: {c.duration}</p>
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t border-white/15 pt-4">
                    <span className="text-xl font-extrabold text-[#F5F0E6]">{c.fee}</span>
                    <Link href="/register" className="rounded-lg bg-[#FF553B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F46A4B]">
                      Enroll Now
                    </Link>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Testimonials & Final CTA */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <ScrollReveal direction="left">
          <div className="grid gap-6 md:grid-cols-2">
            {testimonials.map((t) => (
              <div key={t.name} className="card-hover rounded-2xl border border-white/15 bg-[#24150F] p-6">
                <p className="text-base italic text-[#F5F0E6]">“{t.quote}”</p>
                <div className="mt-4 text-sm font-bold text-white">{t.name}</div>
                <div className="text-xs text-[#FF553B]">{t.role}</div>
              </div>
            ))}
          </div>

          <div className="mt-12 rounded-3xl border border-[#FF553B]/40 bg-gradient-to-r from-[#321B12] via-[#24150F] to-[#321B12] p-8 text-center sm:p-12">
            <h2 className="text-3xl font-extrabold text-white">Ready to Start Your Learning Journey?</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-[#B8AAA0]">
              Enroll in our ₹5,999 Internship Programs or ₹37,000 PAP Job Assurance tracks with instant Cashfree Checkout.
            </p>
            <Link href="/register" className="mt-6 inline-block rounded-lg bg-[#FF553B] px-8 py-3.5 text-sm font-semibold text-white shadow-lg hover:bg-[#F46A4B]">
              Register Now →
            </Link>
          </div>
        </ScrollReveal>
      </section>
    </div>
  );
}
