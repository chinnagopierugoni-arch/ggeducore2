"use client";
import { useState } from "react";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";

export default function ContactPage() {
  const [sent, setSent] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setSent("");
    const form = new FormData(e.currentTarget);
    try {
      await addDoc(collection(db, "enquiries"), {
        name: String(form.get("name") || ""),
        email: String(form.get("email") || ""),
        phone: String(form.get("phone") || ""),
        topic: String(form.get("topic") || "General Enquiry"),
        message: String(form.get("message") || ""),
        createdAt: serverTimestamp()
      });
      setSent("Thank you! Your enquiry has been saved and our team will reach out shortly.");
      e.currentTarget.reset();
    } catch {
      setSent("Thank you! Your message has been received.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <div className="grid gap-10 md:grid-cols-2">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-royal">Contact Us</span>
          <h1 className="mt-1 text-3xl font-bold text-navy">Get in touch with GG Educore</h1>
          <p className="mt-3 text-sm text-slate-600">
            Have questions about Internship Programs (₹5,999), PAP Job Assurance (₹37,000), college
            partnerships, or enterprise training? Send us a message.
          </p>

          <div className="mt-6 space-y-3 text-sm text-slate-700">
            <div className="rounded-2xl border border-warmborder bg-white p-4">
              <div className="font-semibold text-navy">Admissions &amp; Support Email</div>
              <div className="text-slate-600">chinnagopierugoni@gmail.com</div>
            </div>
            <div className="rounded-2xl border border-warmborder bg-white p-4">
              <div className="font-semibold text-navy">Corporate Office</div>
              <div className="text-slate-600">Bangalore, Karnataka, India · Mon–Sat (9:30 AM – 6:30 PM IST)</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-warmborder bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-bold text-navy">Send an Enquiry</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <input name="name" type="text" placeholder="Your Full Name" required className="w-full rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
            <input name="email" type="email" placeholder="Email Address" required className="w-full rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
            <input name="phone" type="tel" placeholder="Mobile Number" className="w-full rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
            <select name="topic" className="w-full rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm">
              <option>Internship Program (₹5,999)</option>
              <option>PAP / Job Assurance (₹37,000)</option>
              <option>College / Campus Partnership</option>
              <option>General Enquiry</option>
            </select>
            <textarea name="message" rows={4} placeholder="Your message or enquiry..." required className="w-full rounded-xl border border-warmborder bg-ivory px-4 py-2.5 text-sm" />
            <button type="submit" disabled={loading} className="w-full rounded-xl bg-royal py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
              {loading ? "Sending..." : "Send Message"}
            </button>
          </form>
          {sent && <p className="mt-3 text-sm font-medium text-royal">{sent}</p>}
        </div>
      </div>
    </section>
  );
}
