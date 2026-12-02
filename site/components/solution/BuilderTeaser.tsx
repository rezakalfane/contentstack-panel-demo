import Link from "next/link";
import { blueprint, DEFAULT_INPUT } from "@/lib/solution-builder/blueprint";
import { localHref, type Locale } from "@/lib/locales";
import { Chip, Section } from "@/components/ui";

/** Home-page section that opens the Solution Builder. Numbers come from the builder's own default blueprint, so they cannot drift. */
export function BuilderTeaser({ locale }: { locale: Locale }) {
  const bp = blueprint(DEFAULT_INPUT);
  const steps: [string, string][] = [
    ["1", "Describe the client: brands, industry, locales, capabilities"],
    ["2", "See the architecture, content model and build plan appear"],
    ["3", "Read the exact API calls a real run would make"],
    ["4", "Download the solution PDF — or provision a live stack in 1 click"],
  ];
  const outputs: [string | number, string][] = [[bp.totals.stacks, "stacks"], [bp.calls.length, "API calls in the dry run"], [bp.locales.length, "locales"], [bp.components.length, "components"]];
  return (
    <Section id="solution-builder">
      <div className="overflow-hidden rounded-3xl bg-ink text-paper">
        <div className="grid gap-10 p-8 sm:p-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <Chip tone="mint">New · Partner kit</Chip>
            <h2 className="display mt-4 text-4xl sm:text-5xl">Solution Builder</h2>
            <p className="mt-4 max-w-xl text-lg text-paper/75">Turn a client brief into a Contentstack solution in minutes: architecture, content model, build plan, and the API calls to build it. Made from the stacks that run this demo, with anything not yet built marked as proposed.</p>
            <ol className="mt-6 space-y-2.5">
              {steps.map(([n, text]) => (
                <li key={n} className="flex items-start gap-3 text-sm text-paper/85"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ameth text-xs font-bold text-ink">{n}</span>{text}</li>
              ))}
            </ol>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link href={localHref(locale, "/solution-builder")} className="rounded-full bg-ameth px-6 py-3 font-semibold text-ink hover:bg-ameth-light">Open the Solution Builder</Link>
              <span className="text-sm text-paper/60">6 runnable industry templates · PDF blueprint · optional 1-click Contentstack provisioning.</span>
            </div>
          </div>
          <Link href={localHref(locale, "/solution-builder")} aria-label="Open the Solution Builder with the sample client" className="group block self-start rounded-2xl border border-white/10 bg-ameth-dark/60 p-5 transition hover:border-ameth/60">
            <p className="text-xs font-semibold uppercase tracking-wider text-ameth-light">Sample: {bp.input.client}</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {outputs.map(([v, k]) => (
                <div key={k} className="rounded-xl bg-white/5 p-3"><div className="text-3xl font-bold text-paper">{v}</div><div className="text-xs text-paper/60">{k}</div></div>
              ))}
            </div>
            <ul className="mt-4 space-y-1.5 text-xs text-paper/70">
              {bp.brands.map((b) => <li key={b.stack}><span className="font-semibold text-paper">{b.name}</span> · {b.archetype.label}</li>)}
              <li className="text-paper/50">{bp.locales.join(" · ")}</li>
            </ul>
            <div className="mt-5 flex flex-wrap gap-2">
              {["Architecture", "Content model", "Build plan", "Dry run", "PDF"].map((x) => <span key={x} className="rounded-full border border-white/15 px-2.5 py-1 text-xs text-paper/80">{x}</span>)}
            </div>
            <p className="mt-5 text-sm font-semibold text-ameth-light group-hover:underline">Try it with your own client →</p>
          </Link>
        </div>
      </div>
    </Section>
  );
}
