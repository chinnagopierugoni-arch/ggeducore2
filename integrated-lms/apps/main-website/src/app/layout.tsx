import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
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
        <Footer />
      </body>
    </html>
  );
}
