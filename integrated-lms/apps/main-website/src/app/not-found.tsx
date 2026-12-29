import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-4xl font-bold text-navy">404</h1>
      <p className="mt-2 text-slate-600">Page not found.</p>
      <Link href="/" className="mt-6 inline-block rounded-full bg-royal px-6 py-2.5 text-sm font-semibold text-white">
        Back to Home
      </Link>
    </section>
  );
}
