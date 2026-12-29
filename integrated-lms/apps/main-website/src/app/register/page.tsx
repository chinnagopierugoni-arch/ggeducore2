"use client";
import { useState, useEffect } from "react";
import Script from "next/script";
import Link from "next/link";
import { collection, addDoc, getDocs, query, where, serverTimestamp } from "firebase/firestore";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { ScrollReveal } from "@/components/ScrollReveal";
import { db } from "@/lib/firebase";
import { papCourses, internshipCategories } from "@/data/programs";

const allInternshipCourses = ["₹1 Demo Test (Internship)", ...internshipCategories.flatMap((c) => c.courses)];

export default function StudentRegisterPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [basic, setBasic] = useState({
    fullName: "",
    email: "",
    mobile: "",
    dob: "",
    qualification: "",
    college: "",
    password: ""
  });
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [programType, setProgramType] = useState<"internship" | "pap">("internship");
  const [selectedCourse, setSelectedCourse] = useState(allInternshipCourses[0]);
  const [orderId, setOrderId] = useState("");
  const [paidFee, setPaidFee] = useState(0);
  const [status, setStatus] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const isDemo = programType === "internship" && selectedCourse === "₹1 Demo Test (Internship)";
  const fee = programType === "pap" ? 37000 : isDemo ? 1 : 5999;
  const courseList = programType === "pap" ? papCourses.map((c) => c.title) : allInternshipCourses;

  // Verify Cashfree payment ONLY after returning from Cashfree gateway (?order_id=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const returnedOrderId = params.get("order_id");
    if (!returnedOrderId) return;

    const cachedRaw = sessionStorage.getItem(`gg_pending_${returnedOrderId}`);
    const cached = cachedRaw ? JSON.parse(cachedRaw) : null;
    if (cached) {
      setBasic(cached.basic);
      setProgramType(cached.programType);
      setSelectedCourse(cached.selectedCourse);
    }
    setOrderId(returnedOrderId);
    setStatus("Verifying Cashfree payment...");

    fetch("https://ggeducore2.onrender.com/api/v1/payments/cashfree/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: returnedOrderId,
        courseName: cached?.selectedCourse
      })
    })
      .then((r) => r.json())
      .then(async (verifyData) => {
        if (!verifyData.verified) {
          setErrorMsg(verifyData.error || "Payment not completed. Account was not activated.");
          setStatus("");
          return;
        }
        setPaidFee(verifyData.amount || cached?.fee || 0);

        // Save to Firebase Firestore ONLY AFTER verified PAID
        if (cached) {
          const existingSnap = await getDocs(
            query(collection(db, "enrollments"), where("orderId", "==", returnedOrderId))
          );
          if (existingSnap.empty) {
            await addDoc(collection(db, "enrollments"), {
              fullName: cached.basic.fullName,
              email: cached.basic.email.toLowerCase(),
              mobile: cached.basic.mobile,
              dob: cached.basic.dob,
              qualification: cached.basic.qualification,
              college: cached.basic.college,
              programType: cached.programType,
              courseName: cached.selectedCourse,
              fee: verifyData.amount || cached.fee,
              orderId: returnedOrderId,
              status: "ACTIVE",
              paid: true,
              createdAt: serverTimestamp()
            });
          }
          sessionStorage.removeItem(`gg_pending_${returnedOrderId}`);
        }
        setStatus("");
        setStep(3);
      })
      .catch(() => {
        setErrorMsg("Unable to verify payment right now. Please contact support with your Order ID.");
        setStatus("");
      });
  }, []);

  function handleProgramChange(type: "internship" | "pap") {
    setProgramType(type);
    setSelectedCourse(type === "pap" ? papCourses[0].title : allInternshipCourses[0]);
  }

  function handleStep1(e: React.FormEvent) {
    e.preventDefault();
    if (!acceptedTerms) return;
    setErrorMsg("");
    setStep(2);
  }

  async function handlePayment() {
    setErrorMsg("");
    setStatus("Creating pending order...");
    try {
      const res = await fetch("https://ggeducore2.onrender.com/api/v1/payments/register-student", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...basic,
          email: basic.email.toLowerCase(),
          courseId: "11111111-1111-1111-1111-111111111111",
          courseName: `${programType.toUpperCase()}: ${selectedCourse}`,
          amountInPaise: fee * 100,
          idempotencyKey: crypto.randomUUID()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("");
        return setErrorMsg(data.error || "Registration failed");
      }

      // Cache locally until Cashfree confirms PAID (do NOT save to Firebase before payment!)
      sessionStorage.setItem(
        `gg_pending_${data.orderId}`,
        JSON.stringify({ basic, programType, selectedCourse, fee })
      );

      setStatus("Opening Cashfree Payment Gateway...");
      const cfRes = await fetch("https://ggeducore2.onrender.com/api/v1/payments/cashfree/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: data.orderId,
          amountInPaise: fee * 100,
          courseName: selectedCourse,
          customerName: basic.fullName,
          customerEmail: basic.email.toLowerCase(),
          customerPhone: basic.mobile
        })
      });
      const cfData = await cfRes.json();
      const sessionId = cfData.payment_session_id || cfData.paymentSessionId;

      if (sessionId && typeof (window as any).Cashfree === "function") {
        const cashfree = (window as any).Cashfree({ mode: "production" });
        cashfree.checkout({ paymentSessionId: sessionId, redirectTarget: "_self" });
      } else {
        setStatus("");
        setErrorMsg(cfData.message || "Could not initialize Cashfree checkout session.");
      }
    } catch {
      setStatus("");
      setErrorMsg("Backend API is offline or unreachable.");
    }
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <Script src="https://sdk.cashfree.com/js/v3/cashfree.js" strategy="afterInteractive" />
      <ScrollReveal direction="up">
        <div className="rounded-3xl border border-white/15 bg-[#24150F] p-6 sm:p-10 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">
                Step {step} of 3 · Student Enrollment
              </span>
              <h1 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">Enroll in GG Educore</h1>
            </div>
            <span className="rounded-full bg-[#FF553B]/15 px-3.5 py-1.5 text-xs font-bold text-[#FF553B]">
              {step === 1 ? "Basic Details" : step === 2 ? "Course & Cashfree Checkout" : "Enrollment Receipt"}
            </span>
          </div>

          {errorMsg && (
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {step === 1 && !status && (
            <form onSubmit={handleStep1} className="mt-6 grid gap-4 sm:grid-cols-2">
              <input placeholder="Full Name" value={basic.fullName} onChange={(e) => setBasic({ ...basic, fullName: e.target.value })} required className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none sm:col-span-2" />
              <input type="email" placeholder="Email Address" value={basic.email} onChange={(e) => setBasic({ ...basic, email: e.target.value })} required className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none" />
              <input placeholder="Mobile Number" value={basic.mobile} onChange={(e) => setBasic({ ...basic, mobile: e.target.value })} required className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none" />
              <input type="date" value={basic.dob} onChange={(e) => setBasic({ ...basic, dob: e.target.value })} required className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white focus:border-[#FF553B] focus:outline-none" />
              <input placeholder="Qualification (e.g. B.Tech)" value={basic.qualification} onChange={(e) => setBasic({ ...basic, qualification: e.target.value })} required className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none" />
              <input placeholder="College / University" value={basic.college} onChange={(e) => setBasic({ ...basic, college: e.target.value })} required className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none sm:col-span-2" />
              <input type="password" placeholder="Create Password (min 8 chars)" value={basic.password} onChange={(e) => setBasic({ ...basic, password: e.target.value })} required minLength={8} className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none sm:col-span-2" />
              <label className="flex items-center gap-2 text-xs text-[#B8AAA0] sm:col-span-2">
                <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} required className="accent-[#FF553B]" />
                I accept the <Link href="/terms" className="text-[#FF553B] underline">Terms &amp; Conditions</Link> and <Link href="/refunds" className="text-[#FF553B] underline">Refund Policy</Link>.
              </label>
              <button type="submit" className="rounded-xl bg-[#FF553B] py-3.5 text-sm font-semibold text-white transition hover:bg-[#F46A4B] sm:col-span-2">
                Continue to Course Selection →
              </button>
            </form>
          )}

          {step === 2 && (
            <div className="mt-6 space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button type="button" onClick={() => handleProgramChange("internship")} className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${programType === "internship" ? "border-[#FF553B] bg-[#FF553B] text-white" : "border-white/15 bg-[#160F0C] text-[#F5F0E6]"}`}>
                  Internship (₹5,999)
                </button>
                <button type="button" onClick={() => handleProgramChange("pap")} className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${programType === "pap" ? "border-[#FF553B] bg-[#FF553B] text-white" : "border-white/15 bg-[#160F0C] text-[#F5F0E6]"}`}>
                  PAP / Job Assurance (₹37,000)
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <select value={selectedCourse} onChange={(e) => setSelectedCourse(e.target.value)} className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white focus:border-[#FF553B] focus:outline-none">
                  {courseList.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input value={`₹${fee.toLocaleString("en-IN")}`} readOnly className="rounded-xl border border-white/15 bg-[#321B12] px-4 py-3 text-sm font-bold text-white" />
              </div>

              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => setStep(1)} className="rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white hover:bg-white/5">
                  ← Back
                </button>
                <button type="button" onClick={handlePayment} className="flex-1 rounded-xl bg-[#FF553B] py-3 text-sm font-semibold text-white transition hover:bg-[#F46A4B]">
                  Proceed to Cashfree Checkout (₹{fee.toLocaleString("en-IN")})
                </button>
              </div>
            </div>
          )}

          {status && <p className="mt-5 text-sm font-medium text-[#FF553B]">{status}</p>}

          {step === 3 && (
            <div className="mt-6 space-y-4 rounded-2xl border border-[#FF553B]/40 bg-[#160F0C] p-6">
              <div className="flex items-center gap-2 text-base font-bold text-[#FF553B]">
                <CheckCircle2 className="h-5 w-5" /> Payment Verified · Enrollment Receipt
              </div>
              <div className="space-y-1.5 text-sm text-[#F5F0E6]">
                <p><strong>Student:</strong> {basic.fullName} ({basic.email})</p>
                <p><strong>Course:</strong> {selectedCourse}</p>
                <p><strong>Rate Paid:</strong> ₹{(paidFee || fee).toLocaleString("en-IN")}</p>
                <p><strong>Order ID:</strong> {orderId}</p>
                <p className="text-xs text-[#B8AAA0]">Confirmation &amp; credentials have been sent to your email and saved to Firebase.</p>
              </div>
              <Link href="/portals/student/login" className="inline-block rounded-xl bg-[#FF553B] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#F46A4B]">
                Go to Student Portal Login →
              </Link>
            </div>
          )}
        </div>
      </ScrollReveal>
    </section>
  );
}
