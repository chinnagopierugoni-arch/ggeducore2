"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function Footer() {
  const pathname = usePathname();
  if (pathname?.includes("/dashboard")) return null;

  return (
    <footer className="border-t border-warmborder bg-ivory py-12">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:grid-cols-2 md:grid-cols-4 sm:px-6">
        <div>
          <div className="text-lg font-bold">GG Educore</div>
          <p className="mt-2 text-sm text-slate-600">
            Enterprise Learning Management System, Coding Labs, and Placement Ecosystem.
          </p>
        </div>
        <div>
          <h4 className="font-semibold">Academy</h4>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
            <li><Link href="/courses">Popular Courses</Link></li>
            <li><Link href="/placements">Placements</Link></li>
            <li><Link href="/about">About Us</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-semibold">Portals</h4>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
            <li><Link href="/login">Student Portal</Link></li>
            <li><Link href="/login">CRM Portal</Link></li>
            <li><Link href="/login">HRM Portal</Link></li>
            <li><Link href="/login">Super Admin</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-semibold">Contact &amp; Policies</h4>
          <p className="mt-2 text-sm text-slate-600">chinnagopierugoni@gmail.com</p>
          <p className="text-sm text-slate-600">Bangalore, India</p>
          <ul className="mt-2 space-y-1 text-sm text-slate-600">
            <li><Link href="/contact">Contact Us</Link></li>
            <li><Link href="/terms">Terms &amp; Conditions</Link></li>
            <li><Link href="/refunds">Refunds &amp; Cancellations</Link></li>
          </ul>
        </div>
      </div>
      <div className="mx-auto mt-8 max-w-7xl border-t border-warmborder px-4 pt-6 text-xs text-slate-500 sm:px-6">
        © 2026 GG Educore. All rights reserved.
      </div>
    </footer>
  );
}
