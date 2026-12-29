import { ScrollReveal } from "@/components/ScrollReveal";

export default function RefundsPage() {
  return (
    <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 text-[#F5F0E6]">
      <ScrollReveal direction="up">
      <span className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">Policy</span>
      <h1 className="mt-2 text-3xl font-extrabold text-white">Refunds &amp; Cancellations Policy</h1>
      <p className="mt-4 text-sm leading-relaxed text-[#B8AAA0]">
        At GG Educore, we strive to provide transparent and fair refund and cancellation terms for
        all learners.
      </p>
      <div className="mt-8 space-y-4 rounded-2xl border border-white/15 bg-[#24150F] p-6 text-sm text-[#F5F0E6]">
        <p><strong className="text-white">1. Cancellation Window:</strong> Enrollment cancellations requested within 7 days of payment (before accessing live cohorts/materials) are eligible for review.</p>
        <p><strong className="text-white">2. Refund Processing:</strong> Approved refunds are processed back to the original payment method via Cashfree within 5–7 business days.</p>
        <p><strong className="text-white">3. How to Request:</strong> Email your Order ID and registered email to <strong className="text-[#FF553B]">chinnagopierugoni@gmail.com</strong>.</p>
      </div>
      </ScrollReveal>
    </section>
  );
}
