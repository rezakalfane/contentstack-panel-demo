"use client";

import { Radar } from "lucide-react";
import { resolveAppLink, useIsInContentstackIframe } from "@/components/widgets/cs-nav";
import { useWidgetData } from "@/components/widgets/use-widget-data";
import { WidgetFrame } from "@/components/widgets/widget-frame";
import type { TimelineWidgetPayload } from "@/lib/widgets/types";

function scoreTone(score: number): string {
  if (score >= 92) return "border-[#BFEAD6] bg-[#EBF9F2] text-[#0D7A4D]";
  if (score >= 78) return "border-[#C7BFF7] bg-[#F5F3FF] text-[#6C5CE7]";
  if (score >= 60) return "border-[#F6D69B] bg-[#FFF8EB] text-[#9A5B13]";
  return "border-[#FECACA] bg-[#FEF2F2] text-[#C81E1E]";
}

export default function ParityWidgetPage() {
  const inFrame = useIsInContentstackIframe();
  const { data, refreshing, ageLabel, refresh } = useWidgetData<TimelineWidgetPayload>(
    "cs_widget_timeline_v1",
    "/api/widgets/timeline",
  );

  const rows = data?.parity ?? [];
  const radarInspectLink = resolveAppLink(inFrame, "radar", "/radar");

  return (
    <WidgetFrame
      subtitle="Live 3×3 completeness & thermal drift"
      ageLabel={ageLabel}
      refreshing={refreshing}
      onRefresh={refresh}
      actionApp="radar"
      actionHref="/radar"
      actionLabel="Parity Heatmap"
    >
      {!data ? (
        <div className="grid h-[180px] place-items-center text-[12px] text-[#647696]">Computing cross-brand parity…</div>
      ) : rows.length === 0 ? (
        <div className="rounded-[4px] border border-[#DDE3EE] bg-[#F9FAFD] p-3 text-[12px] text-[#647696]">
          {data.reason ?? "No cross-brand parity data cached yet. Click Refresh."}
        </div>
      ) : (
        <>
          <table className="w-full border-separate border-spacing-y-2 text-[11px]">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-[0.05em] text-[#647696]">
                <th className="px-1 text-left">Brand Preview</th>
                <th className="px-1 text-center">EN</th>
                <th className="px-1 text-center">FR</th>
                <th className="px-1 text-center">DE</th>
                <th className="px-1 text-right">Drift</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.brand}>
                  <td className="pr-2">
                    <div className="flex items-center gap-2">
                      <div className="relative h-10 w-16 shrink-0 overflow-hidden rounded-[4px] border border-[#DDE3EE] bg-[#111827]">
                        <img src={row.thumb} alt={row.label} className="h-full w-full object-cover opacity-90" />
                        {row.pins.map((pin, idx) => (
                          <span
                            key={idx}
                            className={`absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white ${
                              pin.hot ? "bg-[#DC2626] shadow-[0_0_8px_#DC2626]" : "bg-[#D97706] shadow-[0_0_6px_#D97706]"
                            }`}
                            style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                          />
                        ))}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 font-bold text-[#222222]">
                          <i className="h-2 w-2 rounded-full" style={{ background: row.accent }} />
                          {row.label}
                        </div>
                        <div className="text-[10px] text-[#647696]">Live EU stack</div>
                      </div>
                    </div>
                  </td>
                  {(["en", "fr", "de"] as const).map((loc) => {
                    const cell = row[loc];
                    const cellLink = resolveAppLink(inFrame, "radar", `/radar?brand=${row.brand}&locale=${loc}`);
                    return (
                      <td key={loc} className="px-1">
                        <a
                          {...cellLink}
                          className={`block rounded-[4px] border py-2 text-center text-[12px] font-bold transition hover:outline hover:outline-2 hover:outline-[#6C5CE7] ${scoreTone(cell.score)}`}
                          title={`${row.label} ${loc.toUpperCase()}: ${cell.score}% (${cell.blockers} blockers, ${cell.warnings} warnings)`}
                        >
                          {cell.score}%
                        </a>
                      </td>
                    );
                  })}
                  <td className="pl-2 text-right font-semibold text-[#647696]">
                    {row.totalHotspots} pin{row.totalHotspots === 1 ? "" : "s"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex items-center justify-between rounded-[4px] border border-[#C7BFF7] bg-[#F5F3FF] px-3 py-2 text-[11px] text-[#475161]">
            <span className="inline-flex items-center gap-1.5">
              <Radar size={13} className="text-[#6C5CE7]" /> Click any cell to project live thermal pins onto the storefront
            </span>
            <a
              {...radarInspectLink}
              className="font-bold text-[#6C5CE7] hover:underline"
            >
              Inspect ↗
            </a>
          </div>
        </>
      )}
    </WidgetFrame>
  );
}
