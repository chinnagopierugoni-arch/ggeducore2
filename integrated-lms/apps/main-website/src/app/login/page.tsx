import Link from "next/link";

const portals = [
  { name: "Student Portal", desc: "Courses, assignments, ATS resume, coding lab & jobs", href: "/portals/student/login", color: "border-royal" },
  { name: "CRM Portal", desc: "Employee-only leads, calls, targets & incentives", href: "/portals/crm/login", color: "border-teal-600" },
  { name: "HRM Portal", desc: "Employees, attendance, leaves, payroll & access", href: "/portals/hrm/login", color: "border-orange-600" },
  { name: "Super Admin Portal", desc: "Platform governance, RBAC, payments & audit logs", href: "/portals/admin/login", color: "border-purple-700" }
];

export default function LoginSelectionPage() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold">Select Your Portal</h1>
        <p className="mt-2 text-slate-600">Centralized authentication across the GG Educore ecosystem.</p>
      </div>
      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        {portals.map((p) => (
          <Link
            key={p.name}
            href={p.href}
            className={`rounded-2xl border-l-4 ${p.color} border border-warmborder bg-white p-6 shadow-sm transition hover:-translate-y-0.5`}
          >
            <h2 className="text-xl font-bold">{p.name}</h2>
            <p className="mt-1 text-sm text-slate-600">{p.desc}</p>
            <span className="mt-4 inline-block text-sm font-semibold text-royal">Continue to Login →</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
