"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

export function Navbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  if (pathname?.includes("/dashboard")) return null;

  return (
    <header className="sticky top-0 z-50 border-b border-warmborder bg-ivory/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-navy font-bold text-white">
            GE
          </div>
          <div>
            <div className="text-base font-bold leading-tight">GG Educore</div>
            <div className="text-[11px] text-slate-500">Enterprise LMS</div>
          </div>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-slate-700 md:flex">
          <Link href="/" className="hover:text-royal">Home</Link>
          <Link href="/courses" className="hover:text-royal">Courses</Link>
          <Link href="/about" className="hover:text-royal">About Us</Link>
          <Link href="/placements" className="hover:text-royal">Placements</Link>
          <Link href="/contact" className="hover:text-royal">Contact Us</Link>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="hidden sm:inline-flex rounded-full border border-warmborder bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-cream"
          >
            Portal Login
          </Link>
          <Link
            href="/register"
            className="rounded-full bg-royal px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Enroll Now
          </Link>
          <button
            onClick={() => setOpen(!open)}
            className="inline-flex md:hidden items-center justify-center rounded-xl border border-warmborder bg-white p-2 text-navy"
            aria-label="Toggle menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-warmborder bg-ivory px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-3 text-sm font-medium text-slate-700">
            <Link href="/" onClick={() => setOpen(false)} className="hover:text-royal">Home</Link>
            <Link href="/courses" onClick={() => setOpen(false)} className="hover:text-royal">Courses</Link>
            <Link href="/about" onClick={() => setOpen(false)} className="hover:text-royal">About Us</Link>
            <Link href="/placements" onClick={() => setOpen(false)} className="hover:text-royal">Placements</Link>
            <Link href="/contact" onClick={() => setOpen(false)} className="hover:text-royal">Contact Us</Link>
            <Link href="/login" onClick={() => setOpen(false)} className="font-semibold text-royal">Portal Login</Link>
          </nav>
        </div>
      )}
    </header>
  );
}
