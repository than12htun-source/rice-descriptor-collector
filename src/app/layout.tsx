import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Oryza Descriptor Data Collector",
  description: "Wild & cultivated rice field data collection with multi-accession, replications, photo capture, and Supabase sync.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
