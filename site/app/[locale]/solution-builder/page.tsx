import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SolutionBuilder } from "@/components/solution/SolutionBuilder";
import { Section } from "@/components/ui";
import { decodeInput } from "@/lib/solution-builder/encode";
import { isLocale } from "@/lib/locales";

export const metadata: Metadata = { title: "Solution Builder", description: "Describe a client; get the Contentstack architecture, content model, build plan and the exact API calls." };

/** Solution Builder: rules-based (no AI), built only from the models that run in this demo. */
export default async function SolutionBuilderPage({ params, searchParams }: PageProps<"/[locale]/solution-builder">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const initial = decodeInput(typeof sp.i === "string" ? sp.i : undefined);
  return (
    <Section className="pt-10">
      <Link href={`/${locale}`} className="text-sm font-semibold text-ameth-shade hover:underline">← Back to Launchpad</Link>
      <p className="mt-4 text-sm font-semibold uppercase tracking-wider text-ameth-shade">Partner kit</p>
      <h1 className="display mt-2 text-4xl sm:text-5xl">Solution Builder</h1>
      <p className="mt-3 max-w-3xl text-lg text-cement">Describe a client. Get the Contentstack architecture, the content model, a build plan and the exact API calls a real run would make. Built from the model SUMMIT, MAISON and VOLT run on today; anything not yet built is marked proposed.</p>
      <div className="mt-10"><SolutionBuilder initial={initial} reportHref={`/${locale}/solution-builder/report`} /></div>
    </Section>
  );
}
