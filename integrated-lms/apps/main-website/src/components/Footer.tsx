"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function Footer() {
  const pathname = usePathname();
  if (pathname?.includes("/dashboard")) return null;

  return (
    <footer className="border-t border-white/15 bg-[#110B09] py-14 text-[#F5F0E6]">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:grid-cols-2 md:grid-cols-4 sm:px-6">
        <div>
          <div className="flex items-center gap-2.5">
            <img src="/logo.jpg" alt="GG Educore" className="h-9 w-9 rounded-xl border border-white/20 object-cover" />
            <span className="text-lg font-bold text-white">GG Educore</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[#B8AAA0]">
            Enterprise Learning Management System, isolated coding labs, ATS resume scoring, and verified placement ecosystem.
          </p>
        </div>

        <div>
          <h4 className="text-sm font-bold uppercase tracking-wider text-white">Quick Links</h4>
          <ul className="mt-3 space-y-2 text-sm text-[#B8AAA0]">
            <li><Link href="/" className="hover:text-[#FF553B] transition">Home</Link></li>
            <li><Link href="/courses" className="hover:text-[#FF553B] transition">Courses &amp; Programs</Link></li>
            <li><Link href="/placements" className="hover:text-[#FF553B] transition">Placements</Link></li>
            <li><Link href="/about" className="hover:text-[#FF553B] transition">About Us</Link></li>
            <li><Link href="/register" className="hover:text-[#FF553B] transition">Student Enrollment</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-bold uppercase tracking-wider text-white">Portals</h4>
          <ul className="mt-3 space-y-2 text-sm text-[#B8AAA0]">
            <li><Link href="/portals/student/login" className="hover:text-[#FF553B] transition">Student Portal</Link></li>
            <li><Link href="/portals/crm/login" className="hover:text-[#FF553B] transition">CRM Portal</Link></li>
            <li><Link href="/portals/hrm/login" className="hover:text-[#FF553B] transition">HRM Portal</Link></li>
            <li><Link href="/portals/admin/login" className="hover:text-[#FF553B] transition">Super Admin Portal</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-bold uppercase tracking-wider text-white">Contact &amp; Legal</h4>
          <p className="mt-3 text-sm text-[#B8AAA0]">chinnagopierugoni@gmail.com</p>
          <p className="mt-1 text-sm text-[#B8AAA0]">Bangalore, Karnataka, India</p>
          <ul className="mt-3 space-y-2 text-sm text-[#B8AAA0]">
            <li><Link href="/contact" className="hover:text-[#FF553B] transition">Contact Us</Link></li>
            <li><Link href="/terms" className="hover:text-[#FF553B] transition">Terms &amp; Conditions</Link></li>
            <li><Link href="/refunds" className="hover:text-[#FF553B] transition">Refunds &amp; Cancellations</Link></li>
          </ul>
        </div>
      </div>

      <div className="mx-auto mt-10 flex max-w-7xl flex-col items-center justify-between gap-3 border-t border-white/15 px-4 pt-6 text-xs text-[#B8AAA0] sm:flex-row sm:px-6">
        <p>© 2026 GG Educore. All rights reserved.</p>
        <p>Innovate · Intelligently · Empower Globally</p>
      </div>
    </footer>
  );
}
