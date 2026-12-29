import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto max-w-xl px-4 py-24 text-center text-[#F5F0E6]">
      <h1 className="text-5xl font-extrabold text-[#FF553B]">404</h1>
      <p className="mt-3 text-base text-[#B8AAA0]">The page you are looking for could not be found.</p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-lg bg-[#FF553B] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#F46A4B]"
      >
        Back to Home
      </Link>
    </section>
  );
}
