export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script src="https://cdn.tailwindcss.com"></script>
      </head>
      <body className="bg-[#FAF6EE] text-[#0F172A] antialiased">{children}</body>
    </html>
  );
}
