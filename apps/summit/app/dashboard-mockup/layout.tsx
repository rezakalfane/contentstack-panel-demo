import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./mockup.css";

const inter = Inter({
  subsets: ["latin"],
  display: "optional",
  adjustFontFallback: true,
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Dashboard Extensions Mockup · summit-experience · Contentstack",
  description: "Contentstack Venus Stack Dashboard mockup with all 8 Calendar & Intelligence Hub Dashboard Extensions",
};

export default function DashboardMockupLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.className} ${inter.variable}`}>
      <body className="min-h-screen bg-[#F7F9FC] text-[#222222] antialiased">{children}</body>
    </html>
  );
}
