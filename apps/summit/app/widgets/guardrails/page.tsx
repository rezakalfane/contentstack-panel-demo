"use client";

import { ImageOff } from "lucide-react";
import { resolveContentstackLink, useIsInContentstackIframe } from "@/components/widgets/cs-nav";
import { useWidgetData } from "@/components/widgets/use-widget-data";
import { WidgetFrame } from "@/components/widgets/widget-frame";
import type { TimelineWidgetPayload } from "@/lib/widgets/types";

export default function GuardrailsWidgetPage() {
  const inFrame = useIsInContentstackIframe();
  const { data, refreshing, ageLabel, refresh } = useWidgetData<TimelineWidgetPayload>(
    "cs_widget_timeline_v1",
    "/api/widgets/timeline",
  );

  const summary = data?.guardrailSummary;
  const items = data?.guardrails ?? [];

  return (
    <WidgetFrame
      subtitle="Deterministic 0-AI checks"
      ageLabel={ageLabel}
      refreshing={refreshing}
      onRefresh={refresh}
      actionApp="calendar"
      actionHref="/calendar?guardrails=1"
      actionLabel="Guardrails"
    >
      {!data ? (
        <div className="grid h-[180px] place-items-center text-[12px] text-[#647696]">Auditing scheduled releases…</div>
      ) : !data.enabled ? (
        <div className="rounded-[4px] border border-[#DDE3EE] bg-[#F9FAFD] p-3 text-[12px] text-[#647696]">
          {data.reason ?? "Run `csdx auth:login` and click Refresh."}
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="rounded-[4px] border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-bold text-[#C81E1E]">
              {summary?.totalBlockers ?? 0} Blockers
            </span>
            <span className="rounded-[4px] border border-[#F6D69B] bg-[#FFF8EB] px-2 py-0.5 text-[11px] font-bold text-[#9A5B13]">
              {summary?.totalWarnings ?? 0} Warnings
            </span>
            <span className="ml-auto text-[11px] text-[#647696]">
              {summary?.readyReleases ?? 0} of {summary?.totalReleases ?? 0} releases ready
            </span>
          </div>

          {items.length === 0 ? (
            <div className="rounded-[4px] border border-[#BFEAD6] bg-[#EBF9F2] p-4 text-center text-[12px] font-semibold text-[#0D7A4D]">
              ✓ All scheduled releases passed every guardrail check.
            </div>
          ) : (
            <ul className="divide-y divide-[#EDF1F7] rounded-[4px] border border-[#DDE3EE]">
              {items.slice(0, 5).map((g) => {
                const fixLink = g.fixHref ? resolveContentstackLink(inFrame, g.fixHref) : null;
                return (
                  <li key={g.id} className="flex items-center justify-between gap-2.5 px-2.5 py-2 hover:bg-[#F5F3FF]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {g.thumb ? (
                        <img src={g.thumb} alt="" className="h-9 w-12 shrink-0 rounded-[4px] border border-[#DDE3EE] object-cover" />
                      ) : (
                        <div className="grid h-9 w-12 shrink-0 place-items-center rounded-[4px] border border-dashed border-[#FECACA] bg-[#FEF2F2] text-[#C81E1E]">
                          <ImageOff size={14} />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#222222]">
                          <span>{g.severity === "fail" ? "⛔" : "⚠"}</span>
                          <span className="truncate">{g.title}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[#647696]">{g.detail}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="rounded-[4px] border border-[#DDE3EE] bg-[#F4F6FA] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#475161]">
                        {g.category} · {g.locale}
                      </span>
                      {fixLink ? (
                        <a
                          href={fixLink.href}
                          target={fixLink.target}
                          rel={fixLink.rel}
                          className="text-[10px] font-bold text-[#6C5CE7] hover:underline"
                        >
                          Fix ↗
                        </a>
                      ) : (
                        <span className="text-[10px] text-[#647696]">{g.brandLabel}</span>
                      )}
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
