"use client";
import { useState } from "react";
import { papCourses, internshipCategories } from "@/data/programs";

const allInternshipCourses = internshipCategories.flatMap((c) => c.courses);

export default function StudentRegisterPage() {
  const [programType, setProgramType] = useState<"internship" | "pap">("internship");
  const [selectedCourse, setSelectedCourse] = useState(allInternshipCourses[0]);
  const [status, setStatus] = useState("");

  const fee = programType === "pap" ? 37000 : 3999;
  const courseList = programType === "pap" ? papCourses.map((c) => c.title) : allInternshipCourses;

  function handleProgramChange(type: "internship" | "pap") {
    setProgramType(type);
    setSelectedCourse(type === "pap" ? papCourses[0].title : allInternshipCourses[0]);
  }

  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("Creating pending enrollment...");
    const form = new FormData(e.currentTarget);
    try {
      const res = await fetch("https://ggeducore2.onrender.com/api/v1/payments/register-student", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.get("fullName"),
          email: form.get("email"),
          mobile: form.get("mobile"),
          dob: form.get("dob"),
          qualification: form.get("qualification"),
          college: form.get("college"),
          courseId: "11111111-1111-1111-1111-111111111111",
          courseName: `${programType.toUpperCase()}: ${selectedCourse}`,
          password: form.get("password"),
          idempotencyKey: crypto.randomUUID()
        })
      });
      const data = await res.json();
      if (!res.ok) return setStatus(data.error || "Registration failed");
      setStatus(`Order ${data.orderId} created for ${selectedCourse} (₹${fee.toLocaleString("en-IN")}). Proceed to Cashfree / Razorpay checkout.`);
    } catch {
      setStatus("Backend API (port 4000) is offline or database is not connected yet.");
    }
  }

  return (
    <section className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <div className="rounded-3xl border border-warmborder bg-white p-8 shadow-sm">
        <span className="text-xs font-bold uppercase tracking-wider text-royal">Student Registration</span>
        <h1 className="mt-1 text-2xl font-bold text-navy">Enroll in GG Educore</h1>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleProgramChange("internship")}
            className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
              programType === "internship" ? "border-royal bg-royal text-white" : "border-warmborder bg-ivory text-navy"
            }`}
          >
            Internship Program (₹3,999)
          </button>
          <button
            type="button"
            onClick={() => handleProgramChange("pap")}
            className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
              programType === "pap" ? "border-royal bg-royal text-white" : "border-warmborder bg-ivory text-navy"
            }`}
          >
            PAP / Job Assurance (₹37,000)
          </button>
        </div>

        <form onSubmit={handleRegister} className="mt-5 grid gap-4 sm:grid-cols-2">
          <input name="fullName" placeholder="Full Name" required className="rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm sm:col-span-2" />
          <input name="email" type="email" placeholder="Email Address" required className="rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
          <input name="mobile" placeholder="Mobile Number" required className="rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
          <input name="dob" type="date" required className="rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
          <input name="qualification" placeholder="Qualification (e.g. B.Tech)" required className="rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
          <input name="college" placeholder="College / University" required className="rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm sm:col-span-2" />
          <select value={selectedCourse} onChange={(e) => setSelectedCourse(e.target.value)} className="rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm">
            {courseList.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input value={`₹${fee.toLocaleString("en-IN")}`} readOnly className="rounded-xl border border-warmborder bg-cream px-4 py-2.5 text-sm font-bold text-navy" />
          <input name="password" type="password" placeholder="Create Password (min 8 chars)" required className="rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm sm:col-span-2" />
          <button type="submit" className="rounded-xl bg-royal py-3 text-sm font-semibold text-white hover:bg-blue-700 sm:col-span-2">
            Proceed to Cashfree / Razorpay Checkout (₹{fee.toLocaleString("en-IN")})
          </button>
        </form>
        {status && <p className="mt-4 text-sm font-medium text-royal">{status}</p>}
      </div>
    </section>
  );
}
