import Link from "next/link";
import { GraduationCap, Briefcase, Users, ShieldCheck, BookOpenCheck } from "lucide-react";
import { ScrollReveal } from "@/components/ScrollReveal";

const portals = [
  { name: "Student Portal", desc: "Courses, batch assignments, submissions, marks, coding lab & jobs", href: "/student/login", icon: GraduationCap, tag: "Learners" },
  { name: "Teacher Portal", desc: "Assigned courses & monthly batches, study materials, publish assignments & evaluate students", href: "/teacher/login", icon: BookOpenCheck, tag: "Faculty" },
  { name: "CRM Portal", desc: "Student enquiries, lead pipeline, follow-ups & admissions", href: "/crm/login", icon: Briefcase, tag: "Admissions Team" },
  { name: "HRM Portal", desc: "Staff & teacher registration, attendance, leaves & payroll", href: "/hrm/login", icon: Users, tag: "Human Resources" },
  { name: "Super Admin Portal", desc: "Platform control, HRM/CRM credentials, 5th-of-month batches, teacher allocations & audit logs", href: "/admin/login", icon: ShieldCheck, tag: "Leadership" }
];

export default function LoginSelectionPage() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <ScrollReveal direction="up">
        <div className="text-center">
          <span className="inline-block rounded-full border border-[#FF553B]/40 bg-[#FF553B]/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#FF553B]">
            GG Educore Ecosystem
          </span>
          <h1 className="mt-4 text-4xl font-extrabold text-white">Select Your Portal</h1>
          <p className="mt-2 text-sm text-[#B8AAA0]">Centralized role-based authentication across the GG Educore EMS platform.</p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {portals.map((p, i) => (
            <ScrollReveal key={p.name} direction={i % 2 === 0 ? "left" : "right"} delay={i * 80}>
              <Link
                href={p.href}
                className="card-hover block h-full rounded-3xl border border-white/15 bg-[#24150F] p-7"
              >
                <div className="flex items-center justify-between">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#FF553B]/15 text-[#FF553B]">
                    <p.icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full border border-white/15 bg-[#160F0C] px-3 py-1 text-xs font-semibold text-[#B8AAA0]">
                    {p.tag}
                  </span>
                </div>
                <h2 className="mt-5 text-xl font-bold text-white">{p.name}</h2>
                <p className="mt-1 text-sm text-[#B8AAA0]">{p.desc}</p>
                <span className="mt-5 inline-block text-sm font-semibold text-[#FF553B]">Continue to Login →</span>
              </Link>
            </ScrollReveal>
          ))}
        </div>
      </ScrollReveal>
    </section>
  );
}
