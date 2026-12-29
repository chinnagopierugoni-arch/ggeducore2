import { ScrollReveal } from "@/components/ScrollReveal";

export default function TermsPage() {
  return (
    <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 text-[#F5F0E6]">
      <ScrollReveal direction="up">
      <span className="text-xs font-bold uppercase tracking-wider text-[#FF553B]">Legal</span>
      <h1 className="mt-2 text-3xl font-extrabold text-white">Terms &amp; Conditions</h1>
      <p className="mt-4 text-sm leading-relaxed text-[#B8AAA0]">
        Welcome to GG Educore. By enrolling in our Training &amp; Internship Programs (₹5,999 INR) or
        PAP / Job Assurance Programs (₹37,000 INR), you agree to abide by our academic integrity,
        portal usage, and payment policies.
      </p>
      <div className="mt-8 space-y-4 rounded-2xl border border-white/15 bg-[#24150F] p-6 text-sm text-[#F5F0E6]">
        <p><strong className="text-white">1. Enrollment &amp; Access:</strong> Portal access is activated upon successful payment verification via Cashfree.</p>
        <p><strong className="text-white">2. Pricing:</strong> All course and program fees are listed in Indian Rupees (INR).</p>
        <p><strong className="text-white">3. Intellectual Property:</strong> Course videos, labs, and materials are for personal learning only.</p>
        <p><strong className="text-white">4. Contact:</strong> For support, email chinnagopierugoni@gmail.com.</p>
      </div>
      </ScrollReveal>
    </section>
  );
}
