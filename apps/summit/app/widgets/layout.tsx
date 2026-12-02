import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./widgets.css";

const inter = Inter({
  subsets: ["latin"],
  display: "optional",
  adjustFontFallback: true,
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Dashboard Widget · Launchpad EMEA",
  description: "Contentstack Venus Dashboard Extension widget",
};

export default function WidgetsLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.className} ${inter.variable}`}>
      <body className="min-h-screen bg-white text-[#222222] antialiased">{children}</body>
    </html>
  );
}
