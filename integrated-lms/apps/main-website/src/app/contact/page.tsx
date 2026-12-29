"use client";
import { useState } from "react";

export default function ContactPage() {
  const [sent, setSent] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSent(true);
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
      <div className="grid gap-10 md:grid-cols-2">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-royal">Contact Us</span>
          <h1 className="mt-1 text-3xl font-bold text-navy">Get in touch with GG Educore</h1>
          <p className="mt-3 text-sm text-slate-600">
            Have questions about courses, college partnerships, or enterprise training? Send us a message.
          </p>
          <div className="mt-6 space-y-2 text-sm text-slate-700">
            <div><strong>Email:</strong> chinnagopierugoni@gmail.com</div>
            <div><strong>Location:</strong> Bangalore, Karnataka, India</div>
          </div>
        </div>

        <div className="rounded-2xl border border-warmborder bg-white p-6 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <input type="text" placeholder="Your Full Name" required className="w-full rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
            <input type="email" placeholder="Email Address" required className="w-full rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
            <textarea rows={4} placeholder="Your message or enquiry..." required className="w-full rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
            <button type="submit" className="w-full rounded-xl bg-royal py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
              Send Message
            </button>
          </form>
          {sent && <p className="mt-3 text-sm font-medium text-royal">Thank you! Our team will reach out shortly.</p>}
        </div>
      </div>
    </section>
  );
}
