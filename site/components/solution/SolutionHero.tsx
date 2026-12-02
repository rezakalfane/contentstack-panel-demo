import type { Blueprint, Status } from "@/lib/solution-builder/blueprint";
import { fmtRange } from "@/lib/solution-builder/effort";

// Launchpad-style hero for a solution: dark gradient, purple eyebrow, display heading, and a 3x3 tile grid that is a capability map
// (included and proven, included and proposed, or not requested). Used on the builder page and as the PDF cover.
const TILES: { id: string; label: string }[] = [
  { id: "cms", label: "Headless CMS" }, { id: "l10n", label: "Languages" }, { id: "dam", label: "Assets" },
  { id: "pz", label: "Personalize" }, { id: "lytics", label: "Lytics" }, { id: "agents", label: "Agent OS" },
  { id: "bk", label: "Brand Kit" }, { id: "wf", label: "Workflow" }, { id: "host", label: "Storefront" },
];

function tileClass(s: Status | "off") {
  if (s === "proven") return "bg-ameth text-ink";
  if (s === "off") return "bg-white/5 text-paper/35";
  return "border border-dashed border-[#f2c46d] bg-ameth-dark text-paper";
}

export function SolutionHero({ bp, variant = "app" }: { bp: Blueprint; variant?: "app" | "cover" }) {
  const status = (id: string): Status | "off" => bp.components.find((c) => c.id === id)?.status ?? "off";
  const kpis: [string | number, string][] = [[bp.totals.stacks, bp.totals.stacks === 1 ? "stack" : "stacks"], [bp.totals.entries, "entries"], [bp.locales.length, bp.locales.length === 1 ? "locale" : "locales"], [fmtRange(bp.totals.days[bp.input.estimate]), `days · ${bp.input.estimate}`]];
  const cover = variant === "cover";
  return (
    <div className={`hero-gradient sb-hero overflow-hidden bg-ink text-paper ${cover ? "rounded-2xl" : "rounded-3xl"}`}>
      <div className={`grid items-center ${cover ? "grid-cols-[1.15fr_1fr] gap-6 p-8" : "gap-6 p-7 sm:p-9 md:grid-cols-[1.3fr_1fr]"}`}>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ameth-light">Solution blueprint · Contentstack AXP</p>
          <h1 className={`display mt-4 break-words ${cover ? "text-[2.6rem] leading-[1.05]" : "text-3xl sm:text-5xl"}`}>{bp.input.client}</h1>
          <p className={`mt-5 max-w-xl text-paper/80 ${cover ? "text-base" : "text-lg"}`}>{bp.summary.headline}</p>
          <p className="mt-2 text-sm text-paper/60">{bp.brands.map((b) => b.name).join(" · ")} · {bp.locales.join(" · ")}</p>
          <dl className={`mt-7 flex flex-wrap ${cover ? "gap-x-4 gap-y-2" : "gap-x-8 gap-y-3"}`}>
            {kpis.map(([v, k]) => (
              <div key={k}><dt className="sr-only">{k}</dt><dd className={`font-bold leading-none text-paper ${cover ? "text-xl" : "text-3xl"}`}>{v}<span className={`ml-1 font-normal text-paper/60 ${cover ? "text-[11px]" : "text-sm ml-1.5"}`}>{k}</span></dd></div>
            ))}
          </dl>
        </div>
        <div>
          <div className={`mx-auto grid w-full grid-cols-3 gap-2 ${cover ? "max-w-[17rem]" : "max-w-[15rem] gap-2"}`} role="img" aria-label="Capability map">
            {TILES.map((t) => {
              const s = status(t.id);
              return (
                <div key={t.id} className={`flex aspect-square min-w-0 flex-col justify-end rounded-xl ${cover ? "p-2" : "p-1.5"} ${tileClass(s)}`}>
                  <span className="break-words text-[10px] font-bold leading-tight">{t.label}</span>
                  <span className="text-[8px] uppercase tracking-wide opacity-70">{s === "off" ? "off" : s}</span>
                </div>
              );
            })}
          </div>
          <p className={`mx-auto mt-3 flex ${cover ? "max-w-[17rem]" : "max-w-[15rem]"} flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-paper/60`}>
            <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-ameth" />proven</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm border border-dashed border-[#f2c46d] bg-ameth-dark" />proposed</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-white/10" />off</span>
          </p>
        </div>
      </div>
    </div>
  );
}
