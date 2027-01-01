"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import Script from "next/script";
import Link from "next/link";
import { CheckCircle2, AlertCircle, Loader2, RotateCcw } from "lucide-react";
import { ScrollReveal } from "@/components/ScrollReveal";
import { API_BASE } from "@/lib/api";
import { useRealtimeSync } from "@/lib/realtime";

interface CatalogCourse {
  id: string;
  code?: string | null;
  title: string;
  category: string;
  courseType: string;
  duration: string;
  feeInPaise: number;
  feeInRupees: number;
  nextBatch?: { code: string; name: string; availableSeats: number } | null;
}

export default function StudentRegisterPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [verifying, setVerifying] = useState(false);
  const [catalog, setCatalog] = useState<CatalogCourse[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [requestedCourseId, setRequestedCourseId] = useState("");

  const [basic, setBasic] = useState({
    fullName: "",
    email: "",
    mobile: "",
    dob: "",
    qualification: "",
    college: "",
    password: "",
  });
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [programFilter, setProgramFilter] = useState<"all" | "internship" | "pap">("all");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [orderId, setOrderId] = useState("");
  const [paidFee, setPaidFee] = useState(0);
  const [verifiedCourseTitle, setVerifiedCourseTitle] = useState("");
  const [status, setStatus] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const loadCatalog = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/public/courses`);
      if (!res.ok) throw new Error("Failed to load courses");
      const data = await res.json();
      const list: CatalogCourse[] = data.courses || [];
      setCatalog(list);
      if (list.length > 0) {
        setSelectedCourseId((prev) => {
          if (requestedCourseId) {
            const match = list.find((c) => c.id === requestedCourseId);
            if (match) return match.id;
          }
          if (prev && list.some((c) => c.id === prev)) return prev;
          const demo = list.find((c) => c.title.includes("₹1 Demo"));
          return demo?.id || list[0].id;
        });
      }
    } catch {
      setErrorMsg("Unable to fetch live course catalog right now. Please refresh.");
    } finally {
      setCatalogLoading(false);
    }
  }, [requestedCourseId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cid = params.get("courseId");
    if (cid) setRequestedCourseId(cid);
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useRealtimeSync(null, ["course", "batch", "student", "payment"], () => {
    void loadCatalog();
  });

  const filteredCatalog = useMemo(() => {
    if (programFilter === "pap") {
      return catalog.filter(
        (c) => c.courseType === "Placement-Oriented Course" || c.category === "Job Assurance (PAP)"
      );
    }
    if (programFilter === "internship") {
      return catalog.filter(
        (c) => c.courseType !== "Placement-Oriented Course" && c.category !== "Job Assurance (PAP)"
      );
    }
    return catalog;
  }, [catalog, programFilter]);

  const selectedCourseObj = useMemo(
    () =>
      filteredCatalog.find((c) => c.id === selectedCourseId) ||
      catalog.find((c) => c.id === selectedCourseId) ||
      filteredCatalog[0] ||
      null,
    [filteredCatalog, catalog, selectedCourseId]
  );

  const fee = selectedCourseObj ? selectedCourseObj.feeInRupees : 5999;

  const verifyOrder = useCallback(async (returnedOrderId: string) => {
    const cachedRaw = sessionStorage.getItem(`gg_pending_${returnedOrderId}`);
    const cached = cachedRaw ? JSON.parse(cachedRaw) : null;
    if (cached) {
      setBasic(cached.basic);
      if (cached.selectedCourse) setVerifiedCourseTitle(cached.selectedCourse);
    }

    setStep(3);
    setVerifying(true);
    setErrorMsg("");
    setOrderId(returnedOrderId);
    setStatus("Verifying Cashfree payment... (usually 2–5 seconds)");

    const fetchWithTimeout = async (timeoutMs: number) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        return await fetch(`${API_BASE}/payments/cashfree/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: returnedOrderId,
            courseName: cached?.selectedCourse,
          }),
          signal: ctrl.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      let r: Response;
      try {
        r = await fetchWithTimeout(25000);
      } catch {
        setStatus("Backend waking up & confirming Cashfree payment...");
        r = await fetchWithTimeout(45000);
      }

      const verifyData = await r.json();
      if (!verifyData.verified) {
        setErrorMsg(verifyData.error || "Payment not completed. Account was not activated.");
        setStatus("");
        setVerifying(false);
        return;
      }

      const studentInfo = cached?.basic || verifyData.student;
      if (!cached && verifyData.student) {
        setBasic((prev) => ({
          ...prev,
          fullName: verifyData.student.fullName || prev.fullName,
          email: verifyData.student.email || prev.email,
          mobile: verifyData.student.mobile || prev.mobile,
          dob: verifyData.student.dob || prev.dob,
          qualification: verifyData.student.qualification || prev.qualification,
          college: verifyData.student.college || prev.college,
        }));
      }

      const finalAmount = Number(verifyData.amount || cached?.fee || 0);
      setPaidFee(finalAmount);
      if (cached?.selectedCourse) setVerifiedCourseTitle(cached.selectedCourse);

      if (studentInfo?.email) {
        try {
          const [{ collection, addDoc, getDocs, query, where, serverTimestamp }, { db }] =
            await Promise.all([import("firebase/firestore"), import("@/lib/firebase")]);
          const existingSnap = await getDocs(
            query(collection(db, "enrollments"), where("orderId", "==", returnedOrderId))
          );
          if (existingSnap.empty) {
            await addDoc(collection(db, "enrollments"), {
              fullName: studentInfo.fullName,
              email: studentInfo.email.toLowerCase(),
              mobile: studentInfo.mobile || "",
              dob: studentInfo.dob || "",
              qualification: studentInfo.qualification || "",
              college: studentInfo.college || "",
              programType: cached?.programType || (finalAmount >= 37000 ? "pap" : "internship"),
              courseName:
                cached?.selectedCourse ||
                (finalAmount === 1 ? "₹1 Demo Test (Internship)" : "GG Educore Program"),
              fee: finalAmount,
              orderId: returnedOrderId,
              status: "ACTIVE",
              paid: true,
              createdAt: serverTimestamp(),
            });
          }
          sessionStorage.removeItem(`gg_pending_${returnedOrderId}`);
        } catch (fsErr) {
          console.error("Firestore enrollment write failed:", fsErr);
        }
      }

      setStatus("");
      setVerifying(false);
      setStep(3);
    } catch {
      setErrorMsg(
        "Unable to reach verification server right now. Click Retry below or contact support with your Order ID."
      );
      setStatus("");
      setVerifying(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const returnedOrderId = params.get("order_id");
    if (!returnedOrderId) return;
    void verifyOrder(returnedOrderId);
  }, [verifyOrder]);

  function handleProgramChange(type: "all" | "internship" | "pap") {
    setProgramFilter(type);
    const list =
      type === "pap"
        ? catalog.filter(
            (c) => c.courseType === "Placement-Oriented Course" || c.category === "Job Assurance (PAP)"
          )
        : type === "internship"
        ? catalog.filter(
            (c) => c.courseType !== "Placement-Oriented Course" && c.category !== "Job Assurance (PAP)"
          )
        : catalog;
    if (list.length > 0) setSelectedCourseId(list[0].id);
  }

  function handleStep1(e: React.FormEvent) {
    e.preventDefault();
    if (!acceptedTerms) return;
    setErrorMsg("");
    setStep(2);
  }

  async function handlePayment() {
    if (!selectedCourseObj) {
      return setErrorMsg("Please select an active course from the catalog.");
    }
    setErrorMsg("");
    setStatus("Creating pending order...");
    try {
      const res = await fetch(`${API_BASE}/payments/register-student`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...basic,
          email: basic.email.toLowerCase(),
          courseId: selectedCourseObj.id,
          courseName: selectedCourseObj.title,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("");
        return setErrorMsg(data.error || "Registration failed");
      }

      const serverFeeInr = Math.round(Number(data.amountInPaise || selectedCourseObj.feeInPaise) / 100);
      sessionStorage.setItem(
        `gg_pending_${data.orderId}`,
        JSON.stringify({
          basic,
          programType:
            selectedCourseObj.courseType === "Placement-Oriented Course" ? "pap" : "internship",
          selectedCourse: selectedCourseObj.title,
          fee: serverFeeInr,
        })
      );

      setStatus("Opening Cashfree Payment Gateway...");
      const cfRes = await fetch(`${API_BASE}/payments/cashfree/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: data.orderId,
          amountInPaise: Number(data.amountInPaise || selectedCourseObj.feeInPaise),
          courseName: selectedCourseObj.title,
          customerName: basic.fullName,
          customerEmail: basic.email.toLowerCase(),
          customerPhone: basic.mobile,
        }),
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
                Step {step} of 3 · Live Database Student Enrollment
              </span>
              <h1 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
                Enroll in GG Educore
              </h1>
            </div>
            <span className="rounded-full bg-[#FF553B]/15 px-3.5 py-1.5 text-xs font-bold text-[#FF553B]">
              {verifying
                ? "Verifying Payment"
                : step === 1
                ? "Basic Details"
                : step === 2
                ? "Course & Cashfree Checkout"
                : "Enrollment Receipt"}
            </span>
          </div>

          {errorMsg && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-300">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              {orderId && (
                <button
                  type="button"
                  onClick={() => void verifyOrder(orderId)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF553B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#F46A4B]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Retry Verification
                </button>
              )}
            </div>
          )}

          {step === 1 && !status && !verifying && (
            <form onSubmit={handleStep1} className="mt-6 grid gap-4 sm:grid-cols-2">
              <input
                placeholder="Full Name"
                value={basic.fullName}
                onChange={(e) => setBasic({ ...basic, fullName: e.target.value })}
                required
                className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none sm:col-span-2"
              />
              <input
                type="email"
                placeholder="Email Address"
                value={basic.email}
                onChange={(e) => setBasic({ ...basic, email: e.target.value })}
                required
                className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
              />
              <input
                placeholder="Mobile Number"
                value={basic.mobile}
                onChange={(e) => setBasic({ ...basic, mobile: e.target.value })}
                required
                className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
              />
              <input
                type="date"
                value={basic.dob}
                onChange={(e) => setBasic({ ...basic, dob: e.target.value })}
                required
                className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white focus:border-[#FF553B] focus:outline-none"
              />
              <input
                placeholder="Qualification (e.g. B.Tech)"
                value={basic.qualification}
                onChange={(e) => setBasic({ ...basic, qualification: e.target.value })}
                required
                className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none"
              />
              <input
                placeholder="College / University"
                value={basic.college}
                onChange={(e) => setBasic({ ...basic, college: e.target.value })}
                required
                className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none sm:col-span-2"
              />
              <input
                type="password"
                placeholder="Create Password (min 8 chars)"
                value={basic.password}
                onChange={(e) => setBasic({ ...basic, password: e.target.value })}
                required
                minLength={8}
                className="rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none sm:col-span-2"
              />
              <label className="flex items-center gap-2 text-xs text-[#B8AAA0] sm:col-span-2">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  required
                  className="accent-[#FF553B]"
                />
                I accept the{" "}
                <Link href="/terms" className="text-[#FF553B] underline">
                  Terms &amp; Conditions
                </Link>{" "}
                and{" "}
                <Link href="/refunds" className="text-[#FF553B] underline">
                  Refund Policy
                </Link>
                .
              </label>
              <button
                type="submit"
                className="rounded-xl bg-[#FF553B] py-3.5 text-sm font-semibold text-white transition hover:bg-[#F46A4B] sm:col-span-2"
              >
                Continue to Course Selection →
              </button>
            </form>
          )}

          {step === 2 && !verifying && (
            <div className="mt-6 space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => handleProgramChange("all")}
                  className={`rounded-xl border px-4 py-3 text-xs font-semibold transition ${
                    programFilter === "all"
                      ? "border-[#FF553B] bg-[#FF553B] text-white"
                      : "border-white/15 bg-[#160F0C] text-[#F5F0E6]"
                  }`}
                >
                  All Active Programs ({catalog.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleProgramChange("internship")}
                  className={`rounded-xl border px-4 py-3 text-xs font-semibold transition ${
                    programFilter === "internship"
                      ? "border-[#FF553B] bg-[#FF553B] text-white"
                      : "border-white/15 bg-[#160F0C] text-[#F5F0E6]"
                  }`}
                >
                  Internships
                </button>
                <button
                  type="button"
                  onClick={() => handleProgramChange("pap")}
                  className={`rounded-xl border px-4 py-3 text-xs font-semibold transition ${
                    programFilter === "pap"
                      ? "border-[#FF553B] bg-[#FF553B] text-white"
                      : "border-white/15 bg-[#160F0C] text-[#F5F0E6]"
                  }`}
                >
                  PAP / Job Assurance
                </button>
              </div>

              {catalogLoading ? (
                <div className="rounded-xl bg-[#160F0C] p-4 text-xs text-[#B8AAA0] animate-pulse">
                  Loading active courses from GG EduCore database...
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-3">
                  <select
                    value={selectedCourseObj?.id || ""}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    className="sm:col-span-2 rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white focus:border-[#FF553B] focus:outline-none"
                  >
                    {filteredCatalog.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} — ₹{Number(c.feeInRupees).toLocaleString("en-IN")} ({c.duration})
                      </option>
                    ))}
                  </select>
                  <input
                    value={`₹${fee.toLocaleString("en-IN")}`}
                    readOnly
                    className="rounded-xl border border-white/15 bg-[#321B12] px-4 py-3 text-sm font-bold text-white"
                  />
                </div>
              )}

              {selectedCourseObj?.nextBatch && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
                  Auto-Batch Placement Ready: <strong>{selectedCourseObj.nextBatch.code}</strong> (
                  {selectedCourseObj.nextBatch.availableSeats} seats available)
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white hover:bg-white/5"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  disabled={!selectedCourseObj}
                  onClick={handlePayment}
                  className="flex-1 rounded-xl bg-[#FF553B] py-3 text-sm font-semibold text-white transition hover:bg-[#F46A4B] disabled:opacity-40"
                >
                  Proceed to Cashfree Checkout (₹{fee.toLocaleString("en-IN")})
                </button>
              </div>
            </div>
          )}

          {status && (
            <div className="mt-6 flex items-center gap-3 rounded-2xl border border-[#FF553B]/30 bg-[#160F0C] p-5 text-sm font-medium text-[#FF553B]">
              <Loader2 className="h-5 w-5 animate-spin shrink-0" />
              <div>
                <div>{status}</div>
                {orderId && (
                  <div className="mt-1 text-xs text-[#B8AAA0]">Order Reference: {orderId}</div>
                )}
              </div>
            </div>
          )}

          {step === 3 && !verifying && !errorMsg && (
            <div className="mt-6 space-y-4 rounded-2xl border border-[#FF553B]/40 bg-[#160F0C] p-6">
              <div className="flex items-center gap-2 text-base font-bold text-[#FF553B]">
                <CheckCircle2 className="h-5 w-5" /> Payment Verified · Enrollment Receipt
              </div>
              <div className="space-y-1.5 text-sm text-[#F5F0E6]">
                <p>
                  <strong>Student:</strong> {basic.fullName} ({basic.email})
                </p>
                <p>
                  <strong>Course:</strong> {verifiedCourseTitle || selectedCourseObj?.title}
                </p>
                <p>
                  <strong>Rate Paid:</strong> ₹{(paidFee || fee).toLocaleString("en-IN")}
                </p>
                <p>
                  <strong>Order ID:</strong> {orderId}
                </p>
                <p className="text-xs text-[#B8AAA0]">
                  Your student portal access &amp; batch allocation are now active.
                </p>
              </div>
              <Link
                href="/portals/student/login"
                className="inline-block rounded-xl bg-[#FF553B] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#F46A4B]"
              >
                Go to Student Portal Login →
              </Link>
            </div>
          )}
        </div>
      </ScrollReveal>
    </section>
  );
}
