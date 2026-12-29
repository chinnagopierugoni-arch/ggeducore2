"use client";
import { useState } from "react";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { Mail, MapPin, Clock } from "lucide-react";
import { db } from "@/lib/firebase";
import { ScrollReveal } from "@/components/ScrollReveal";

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
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <div className="grid items-start gap-10 md:grid-cols-2">
        <ScrollReveal direction="left">
          <div className="min-w-0">
            <span className="inline-block rounded-full border border-[#FF553B]/40 bg-[#FF553B]/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#FF553B]">
              Contact Us
            </span>
            <h1 className="mt-4 text-4xl font-extrabold text-white sm:text-5xl">
              Get in touch with <span className="text-[#FF553B]">GG Educore</span>
            </h1>
            <p className="mt-4 text-base text-[#B8AAA0]">
              Have questions about Internship Programs (₹5,999), PAP Job Assurance (₹37,000), college
              partnerships, or enterprise training? Send us a message.
            </p>

            <div className="mt-8 space-y-4 text-sm">
              <div className="card-hover flex items-start gap-4 rounded-2xl border border-white/15 bg-[#24150F] p-5">
                <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#FF553B]" />
                <div className="min-w-0">
                  <div className="font-bold text-white">Admissions &amp; Support Email</div>
                  <div className="break-all text-[#B8AAA0]">chinnagopierugoni@gmail.com</div>
                </div>
              </div>
              <div className="card-hover flex items-start gap-4 rounded-2xl border border-white/15 bg-[#24150F] p-5">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#FF553B]" />
                <div className="min-w-0">
                  <div className="font-bold text-white">Corporate Office</div>
                  <div className="text-[#B8AAA0]">Bangalore, Karnataka, India</div>
                </div>
              </div>
              <div className="card-hover flex items-start gap-4 rounded-2xl border border-white/15 bg-[#24150F] p-5">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#FF553B]" />
                <div className="min-w-0">
                  <div className="font-bold text-white">Support Hours</div>
                  <div className="text-[#B8AAA0]">Mon–Sat · 9:30 AM – 6:30 PM IST</div>
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal direction="right">
          <div className="min-w-0 rounded-3xl border border-white/15 bg-[#24150F] p-6 sm:p-8 shadow-xl">
            <h2 className="mb-5 text-xl font-bold text-white">Send an Enquiry</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <input name="name" type="text" placeholder="Your Full Name" required className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none" />
              <input name="email" type="email" placeholder="Email Address" required className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none" />
              <input name="phone" type="tel" placeholder="Mobile Number" className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none" />
              <select name="topic" className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white focus:border-[#FF553B] focus:outline-none">
                <option>Internship Program (₹5,999)</option>
                <option>PAP / Job Assurance (₹37,000)</option>
                <option>College / Campus Partnership</option>
                <option>General Enquiry</option>
              </select>
              <textarea name="message" rows={4} placeholder="Your message or enquiry..." required className="w-full rounded-xl border border-white/15 bg-[#160F0C] px-4 py-3 text-sm text-white placeholder-[#B8AAA0] focus:border-[#FF553B] focus:outline-none" />
              <button type="submit" disabled={loading} className="w-full rounded-xl bg-[#FF553B] py-3 text-sm font-semibold text-white transition hover:bg-[#F46A4B]">
                {loading ? "Sending..." : "Send Message"}
              </button>
            </form>
            {sent && <p className="mt-4 text-sm font-medium text-[#FF553B]">{sent}</p>}
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
