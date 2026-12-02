import type { Metadata } from "next";
import { cssVars, themeFor } from "@/lib/theme";
import "../globals.css";

export const metadata: Metadata = { title: "Solution storefronts", description: "Every Solution Builder run, as a website." };

export default function GalleryLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" style={Object.fromEntries(cssVars(themeFor("other")).split(";").filter(Boolean).map((p) => [p.slice(0, p.indexOf(":")), p.slice(p.indexOf(":") + 1)]))}>
      <body>{children}</body>
    </html>
  );
}
