import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "GG Educore — Enterprise Learning & Skill Ecosystem",
  description: "Next-generation LMS, live cohorts, hands-on labs, and placement ecosystem."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-cream text-navy antialiased">
        <Navbar />

        <main>{children}</main>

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
              <h4 className="font-semibold">Contact</h4>
              <p className="mt-2 text-sm text-slate-600">chinnagopierugoni@gmail.com</p>
              <p className="text-sm text-slate-600">Bangalore, India</p>
            </div>
          </div>
          <div className="mx-auto mt-8 max-w-7xl border-t border-warmborder px-4 pt-6 text-xs text-slate-500 sm:px-6">
            © 2026 GG Educore. All rights reserved.
          </div>
        </footer>
      </body>
    </html>
  );
}
