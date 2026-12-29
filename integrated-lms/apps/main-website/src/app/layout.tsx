import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Inter } from "next/font/google";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "GG Educore — Learn Faster, Grow Smarter, Build Your Future",
  description: "Enterprise Learning Management System, live cohorts, hands-on coding labs, ATS resume scoring, and verified placements."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${inter.variable}`}>
      <body className="min-h-screen bg-[#160F0C] text-[#F5F0E6] antialiased overflow-x-hidden">
        <Navbar />
        <main className="min-h-[75vh]">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
