"use client";
import { useState } from "react";
import Script from "next/script";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { papCourses, internshipCategories } from "@/data/programs";

const allInternshipCourses = ["₹1 Demo Test (Internship)", ...internshipCategories.flatMap((c) => c.courses)];

export default function StudentRegisterPage() {
  const [programType, setProgramType] = useState<"internship" | "pap">("internship");
  const [selectedCourse, setSelectedCourse] = useState(allInternshipCourses[0]);
  const [status, setStatus] = useState("");

  const isDemo = programType === "internship" && selectedCourse === "₹1 Demo Test (Internship)";
  const fee = programType === "pap" ? 37000 : isDemo ? 1 : 5999;
  const courseList = programType === "pap" ? papCourses.map((c) => c.title) : allInternshipCourses;

  function handleProgramChange(type: "internship" | "pap") {
    setProgramType(type);
    setSelectedCourse(type === "pap" ? papCourses[0].title : allInternshipCourses[0]);
  }

  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("Creating pending enrollment...");
    const form = new FormData(e.currentTarget);
    const fullName = String(form.get("fullName") || "");
    const email = String(form.get("email") || "").toLowerCase();
    const mobile = String(form.get("mobile") || "");

    try {
      const res = await fetch("https://ggeducore2.onrender.com/api/v1/payments/register-student", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          mobile,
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

      // Save to Firestore without blocking Cashfree checkout
      addDoc(collection(db, "enrollments"), {
        fullName,
        email,
        mobile,
        dob: String(form.get("dob") || ""),
        qualification: String(form.get("qualification") || ""),
        college: String(form.get("college") || ""),
        programType,
        courseName: selectedCourse,
        fee,
        orderId: data.orderId,
        status: "PENDING",
        createdAt: serverTimestamp()
      }).catch(() => {});

      setStatus("Opening Cashfree Payment Gateway...");
      const cfRes = await fetch("https://ggeducore2.onrender.com/api/v1/payments/cashfree/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: data.orderId,
          amountInPaise: fee * 100,
          customerName: fullName,
          customerEmail: email,
          customerPhone: mobile
        })
      });
      const cfData = await cfRes.json();
      const sessionId = cfData.payment_session_id || cfData.paymentSessionId;

      if (sessionId && typeof (window as any).Cashfree === "function") {
        const cashfree = (window as any).Cashfree({ mode: "production" });
        cashfree.checkout({ paymentSessionId: sessionId, redirectTarget: "_self" });
      } else {
        setStatus(`Order ${data.orderId} created (₹${fee}). Cashfree session: ${sessionId || "pending"}`);
      }
    } catch {
      setStatus("Backend API is offline or unreachable.");
    }
  }

  return (
    <section className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <Script src="https://sdk.cashfree.com/js/v3/cashfree.js" strategy="afterInteractive" />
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
            Internship (₹5,999)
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
            Proceed to Cashfree Checkout (₹{fee.toLocaleString("en-IN")})
          </button>
        </form>
        {status && <p className="mt-4 text-sm font-medium text-royal">{status}</p>}
      </div>
    </section>
  );
}
