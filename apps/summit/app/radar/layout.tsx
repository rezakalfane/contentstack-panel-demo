import type { Metadata } from "next";
import { Inter } from "next/font/google";

const inter = Inter({
  subsets: ["latin"],
  display: "optional",
  adjustFontFallback: true,
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Parity & Drift Radar · Launchpad EMEA",
  description: "Cross-brand × locale completeness heatmap projected live onto SUMMIT, MAISON, and VOLT",
};

export default function RadarLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.className} ${inter.variable}`}>
      <body
        style={{
          margin: 0,
          padding: 0,
          height: "100vh",
          overflow: "hidden",
          background: "#F7F9FC",
          color: "#222222",
          fontFamily: "var(--font-inter), Inter, -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        {children}
      </body>
    </html>
  );
}
