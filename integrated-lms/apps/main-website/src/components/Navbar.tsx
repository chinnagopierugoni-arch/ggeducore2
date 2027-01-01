"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

const navItems = [
  { label: "Home", href: "/" },
  { label: "Courses", href: "/courses" },
  { label: "Placements", href: "/placements" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" }
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Pre-warm Render backend once per browser tab session while user browses public pages
  useEffect(() => {
    try {
      if (!sessionStorage.getItem("gg_api_warm")) {
        sessionStorage.setItem("gg_api_warm", "1");
        fetch("https://ggeducore2.onrender.com/health", { mode: "cors", keepalive: true }).catch(() => {});
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  if (pathname?.includes("/dashboard")) return null;

  return (
    <header className="sticky top-0 z-50 border-b border-white/15 bg-[#160F0C]/90 backdrop-blur-md">
      <div className="mx-auto flex h-[64px] sm:h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 sm:gap-3 group min-w-0">
          <img
            src="/logo.jpg"
            alt="GG Educore"
            className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl border border-white/20 object-cover transition group-hover:scale-105 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-base sm:text-lg font-bold tracking-tight text-white truncate">GG Educore</div>
            <div className="text-[10px] sm:text-[11px] font-medium text-[#B8AAA0]">Enterprise LMS</div>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium md:flex">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative py-1 transition-colors duration-150 ${
                  active ? "text-[#FF553B] font-semibold" : "text-[#F5F0E6]/85 hover:text-[#FF553B]"
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-1 h-0.5 rounded-full bg-[#FF553B]" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/register"
            className="hidden sm:inline-flex rounded-lg border border-white/20 px-4 py-2 text-sm font-semibold text-[#F5F0E6] transition hover:border-[#FF553B] hover:text-[#FF553B]"
          >
            Enroll Now
          </Link>
          <Link
            href="/login"
            className="rounded-lg bg-[#FF553B] px-3.5 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-[#F46A4B]"
          >
            Login
          </Link>
          <button
            onClick={() => setOpen(!open)}
            className="inline-flex md:hidden items-center justify-center rounded-lg border border-white/20 bg-[#24150F] p-2 text-white"
            aria-label="Toggle menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-white/15 bg-[#24150F] px-4 py-5 md:hidden">
          <nav className="flex flex-col gap-3 text-sm font-medium">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`py-1 ${
                  pathname === item.href ? "text-[#FF553B] font-semibold" : "text-[#F5F0E6]"
                }`}
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/register"
              onClick={() => setOpen(false)}
              className="mt-2 rounded-lg border border-white/20 py-2.5 text-center font-semibold text-[#F5F0E6]"
            >
              Enroll Now
            </Link>
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="rounded-lg bg-[#FF553B] py-2.5 text-center font-semibold text-white"
            >
              Portal Login
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
