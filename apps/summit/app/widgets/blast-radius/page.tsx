"use client";

import { resolveAppLink, resolveContentstackLink, useIsInContentstackIframe } from "@/components/widgets/cs-nav";
import { useWidgetData } from "@/components/widgets/use-widget-data";
import { WidgetFrame } from "@/components/widgets/widget-frame";
import type { HubWidgetPayload } from "@/lib/widgets/types";

export default function BlastRadiusWidgetPage() {
  const inFrame = useIsInContentstackIframe();
  const { data, refreshing, ageLabel, refresh } = useWidgetData<HubWidgetPayload>(
    "cs_widget_hub_v1",
    "/api/widgets/hub",
  );

  const br = data?.blastRadius;
  const topHub = br?.hubs[0];

  return (
    <WidgetFrame
      subtitle={data ? `${data.stackLabel} · Before you edit shared entries` : "Reference blast radius"}
      ageLabel={ageLabel}
      refreshing={refreshing}
      onRefresh={refresh}
      actionApp="graph"
      actionHref="/intelligence/graph"
      actionLabel="Reference Graph"
    >
      {!br ? (
        <div className="grid h-[180px] place-items-center text-[12px] text-[#647696]">Loading reference graph…</div>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-[140px_1fr] items-center gap-3 rounded-[6px] border border-[#DDE3EE] bg-[#F9FAFD] p-2.5">
            <svg viewBox="0 0 150 92" className="h-[80px] w-[136px] rounded-[4px] border border-[#EDF1F7] bg-white">
              <defs>
                <pattern id="miniDotsLive" width="12" height="12" patternUnits="userSpaceOnUse">
                  <circle cx="1" cy="1" r="0.8" fill="#DDE3EE" />
                </pattern>
              </defs>
              <rect width="150" height="92" fill="url(#miniDotsLive)" />
              {[
                [75, 46, 28, 22, "#6C5CE7"],
                [75, 46, 122, 22, "#0284C7"],
                [75, 46, 26, 70, "#0D945D"],
                [75, 46, 124, 68, "#D97706"],
                [75, 46, 75, 14, "#6C5CE7"],
                [75, 46, 75, 80, "#0D945D"],
              ].map(([x1, y1, x2, y2, col], idx) => (
                <g key={idx}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={String(col)} strokeWidth="1.4" strokeOpacity="0.6" />
                  <circle cx={x2} cy={y2} r="5.5" fill={String(col)} stroke="#FFFFFF" strokeWidth="1.5" />
                </g>
              ))}
              <circle cx="75" cy="46" r="11" fill="#6C5CE7" stroke="#F5F3FF" strokeWidth="3" />
              <text x="75" y="49" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#FFFFFF">HUB</text>
            </svg>
            <div className="space-y-1.5 text-[11px]">
              <div className="flex flex-wrap gap-1.5">
                <span
                  className={`rounded-[4px] border px-2 py-0.5 text-[10px] font-bold ${
                    br.brokenCount === 0
                      ? "border-[#BFEAD6] bg-[#EBF9F2] text-[#0D7A4D]"
                      : "border-[#FECACA] bg-[#FEF2F2] text-[#C81E1E]"
                  }`}
                >
                  {br.brokenCount === 0 ? "✓ 0 Broken Refs" : `⛔ ${br.brokenCount} Broken Refs`}
                </span>
                <span className="rounded-[4px] border border-[#DDE3EE] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#475161]">
                  {br.entries} Entries · {br.edges} Refs
                </span>
              </div>
              <p className="text-[11px] leading-snug text-[#647696]">
                {topHub
                  ? <>Editing <strong className="text-[#222222]">{topHub.title}</strong> cascades across <strong className="text-[#6C5CE7]">{topHub.transitive}</strong> dependent items.</>
                  : "No shared reference hubs detected in the scanned entries."}
              </p>
            </div>
          </div>

          {br.hubs.length === 0 ? (
            <p className="py-4 text-center text-[12px] text-[#647696]">No referenced hub entries found yet.</p>
          ) : (
            <ul className="divide-y divide-[#EDF1F7] rounded-[4px] border border-[#DDE3EE]">
              {br.hubs.map((h) => {
                const hubLink = h.editHref
                  ? resolveContentstackLink(inFrame, h.editHref)
                  : resolveAppLink(inFrame, "graph", "/intelligence/graph");
                return (
                  <li key={h.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[12px] hover:bg-[#F5F3FF]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img src={h.thumb} alt="" className="h-7 w-7 shrink-0 rounded-[4px] border border-[#DDE3EE] bg-[#F4F6FA] object-cover" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#222222]">{h.title}</div>
                        <div className="text-[10px] text-[#647696]">{h.contentTypeTitle} · {h.direct} direct refs</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {h.issues > 0 && (
                        <span className="rounded-[4px] border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-bold text-[#C81E1E]">
                          {h.issues} issue{h.issues === 1 ? "" : "s"}
                        </span>
                      )}
                      <a
                        {...hubLink}
                        className="rounded-[4px] border border-[#C7BFF7] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-bold text-[#6C5CE7] hover:bg-[#EDE9FE]"
                      >
                        {h.transitive} impacted
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </WidgetFrame>
  );
}
