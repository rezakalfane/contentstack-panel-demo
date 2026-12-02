import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildOutline, Report, TableOfContents } from "@/components/solution/Report";
import { PrintButton } from "@/components/solution/PrintButton";
import { SolutionHero } from "@/components/solution/SolutionHero";
import { blueprint } from "@/lib/solution-builder/blueprint";
import { decodeInput, encodeInput } from "@/lib/solution-builder/encode";
import { decodePages } from "@/lib/solution-builder/pages";
import { isLocale } from "@/lib/locales";

export const metadata: Metadata = { title: "Solution document", robots: { index: false } };

/** Printable solution document (Save as PDF, or `node scripts/solution-pdf.mjs`). */
export default async function SolutionReport({ params, searchParams }: PageProps<"/[locale]/solution-builder/report">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const bp = blueprint(decodeInput(typeof sp.i === "string" ? sp.i : undefined));
  const pages = decodePages(typeof sp.p === "string" ? sp.p : undefined);
  const date = new Date().toISOString().slice(0, 10);
  return (
    <div className="sb-print-root mx-auto max-w-[900px] bg-white px-6 py-10 text-ink">
      <div className="sb-noprint mb-6 flex items-center justify-between rounded-xl bg-paper p-3 text-sm">
        <Link href={`/${locale}/solution-builder?i=${encodeInput(bp.input)}`} className="font-semibold text-ameth-shade hover:underline">← Back to the Solution Builder</Link>
        <span className="hidden sm:inline">Choose <b>Save as PDF</b> in the print dialog.</span>
        <PrintButton />
      </div>
      <header className="sb-cover">
        <SolutionHero bp={bp} variant="cover" />
        <table className="mt-6 text-sm"><tbody>
          {[["Client", bp.input.client], ["Brands", bp.brands.map((b) => `${b.name} (${b.archetype.label})`).join("; ")], ["Locales", bp.locales.join(", ")], ["Hosting", bp.hosting === "vercel" ? "Vercel" : "Contentstack Launch"], ["Date", date]].map(([k, v]) => (
            <tr key={k}><td className="py-1 pr-6 font-semibold text-cement">{k}</td><td className="py-1 text-ink">{v}</td></tr>
          ))}
        </tbody></table>
        <p className="mt-5 text-xs text-cement">Generated {date} by the Launchpad EMEA Solution Builder. Rules-based: architecture and model come from what runs in this demo; nothing here was written by an AI model.</p>
      </header>
      <div className="sb-toc-page my-12"><TableOfContents items={buildOutline(bp)} pages={pages} /></div>
      <Report bp={bp} generatedAt={date} />
    </div>
  );
}
