import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Shell } from "@/components/hub/layout/shell";
import { loadContext } from "@/lib/hub/server/context";
import { DEMO_PROVENANCE, liveProvenanceFor } from "@/lib/hub/server/data";
import { relativeTime } from "@/lib/hub/utils/format";
import "./hub.css";

const inter = Inter({
  subsets: ["latin"],
  display: "optional",
  adjustFontFallback: true,
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: { default: "Intelligence Hub · Launchpad EMEA", template: "%s · Intelligence Hub" },
  description: "Cross-market content operations intelligence for Contentstack Launchpad EMEA stacks",
};

export const dynamic = "force-dynamic";

export default async function IntelligenceLayout({ children }: { children: React.ReactNode }) {
  const { stackId, stack, mode, view, liveConfigured, renderedAt } = await loadContext();
  const freshness = view
    ? mode === "demo"
      ? "Sample fixtures · no network"
      : `Scanned ${relativeTime(view.snapshot.completedAt, renderedAt)}${view.snapshot.status === "partial" ? " · partial" : ""}`
    : "No scan yet";

  return (
    <html lang="en" className={`${inter.className} ${inter.variable}`}>
      <body className="min-h-screen antialiased">
        <Shell
          mode={mode}
          stackId={stackId}
          liveConfigured={liveConfigured}
          provenance={mode === "live" ? liveProvenanceFor(stackId) : DEMO_PROVENANCE}
          stackLabel={mode === "live" ? `${stack.label} · ${stack.region.toUpperCase()} · ${stack.branch}` : "Global commerce (sample)"}
          freshness={freshness}
        >
          {children}
        </Shell>
      </body>
    </html>
  );
}
