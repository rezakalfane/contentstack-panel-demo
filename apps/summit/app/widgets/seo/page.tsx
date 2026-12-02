"use client";

import { resolveAppLink, useIsInContentstackIframe } from "@/components/widgets/cs-nav";
import { useWidgetData } from "@/components/widgets/use-widget-data";
import { RadialGauge, WidgetFrame } from "@/components/widgets/widget-frame";
import type { HubWidgetPayload } from "@/lib/widgets/types";

export default function SeoWidgetPage() {
  const inFrame = useIsInContentstackIframe();
  const { data, refreshing, ageLabel, refresh } = useWidgetData<HubWidgetPayload>(
    "cs_widget_hub_v1",
    "/api/widgets/hub",
  );

  const seo = data?.seo;
  const quickWinLink = seo?.topQuickWin ? resolveAppLink(inFrame, "seo", `/intelligence/seo?finding=${seo.topQuickWin.id}`) : null;

  return (
    <WidgetFrame
      subtitle={data ? `${data.stackLabel} · 16 search & AI citation rules` : "SEO & AI discoverability"}
      ageLabel={ageLabel}
      refreshing={refreshing}
      onRefresh={refresh}
      actionApp="seo"
      actionHref="/intelligence/seo"
      actionLabel="SEO & AI Audit"
    >
      {!seo ? (
        <div className="grid h-[180px] place-items-center text-[12px] text-[#647696]">Loading SEO &amp; AI audit…</div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3.5 rounded-[6px] border border-[#DDE3EE] bg-[#FAFBFE] p-3">
            <RadialGauge
              value={seo.seoScore}
              color={(seo.seoScore ?? 0) >= 80 ? "#0D945D" : (seo.seoScore ?? 0) >= 60 ? "#D97706" : "#DC2626"}
              label="SEO Score"
              size={64}
            />
            <RadialGauge
              value={seo.aiScore}
              color={(seo.aiScore ?? 0) >= 80 ? "#6C5CE7" : (seo.aiScore ?? 0) >= 60 ? "#D97706" : "#DC2626"}
              label="AI Score"
              size={64}
            />
            {seo.topQuickWin && quickWinLink && (
              <a
                {...quickWinLink}
                className="min-w-[180px] flex-1 rounded-[4px] border border-[#DDE3EE] bg-white p-2.5 transition hover:border-[#C7BFF7]"
              >
                <div className="mb-1 flex items-center justify-between gap-1">
                  <span className="text-[9px] font-bold uppercase tracking-[0.05em] text-[#6C5CE7]">
                    Top Quick Win · {seo.topQuickWin.ruleId}
                  </span>
                  <span className="rounded-[3px] bg-[#FFF8EB] px-1.5 py-0.5 text-[9px] font-bold text-[#9A5B13]">
                    {seo.quickWins} AI fixes
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <img
                    src={seo.topQuickWin.thumb}
                    alt=""
                    className="h-9 w-11 shrink-0 rounded-[4px] border border-[#DDE3EE] object-cover"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-bold text-[#222222]">{seo.topQuickWin.title}</div>
                    <div className="truncate text-[10px] text-[#647696]">{seo.topQuickWin.message}</div>
                  </div>
                </div>
              </a>
            )}
          </div>

          <div className="space-y-1.5">
            {seo.byType.map((t) => (
              <div key={t.uid} className="grid grid-cols-[84px_1fr_1fr_42px] items-center gap-2 text-[11px]">
                <span className="truncate font-semibold text-[#222222]">{t.title}</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-bold uppercase text-[#647696]">SEO</span>
                  <div className="h-[7px] flex-1 overflow-hidden rounded-[4px] bg-[#EDF1F7]">
                    {t.seo !== null && (
                      <div
                        className={`h-full rounded-[4px] ${t.seo >= 80 ? "bg-[#0D945D]" : t.seo >= 60 ? "bg-[#D97706]" : "bg-[#DC2626]"}`}
                        style={{ width: `${t.seo}%` }}
                      />
                    )}
                  </div>
                  <span className="w-6 text-right font-bold text-[#222222]">{t.seo ?? "—"}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-bold uppercase text-[#647696]">AI</span>
                  <div className="h-[7px] flex-1 overflow-hidden rounded-[4px] bg-[#EDF1F7]">
                    {t.ai !== null && (
                      <div
                        className={`h-full rounded-[4px] ${t.ai >= 80 ? "bg-[#6C5CE7]" : t.ai >= 60 ? "bg-[#D97706]" : "bg-[#DC2626]"}`}
                        style={{ width: `${t.ai}%` }}
                      />
                    )}
                  </div>
                  <span className="w-6 text-right font-bold text-[#222222]">{t.ai ?? "—"}</span>
                </div>
                <span className="text-right text-[10px] font-semibold text-[#647696]">{t.open} open</span>
              </div>
            ))}
          </div>
        </>
      )}
    </WidgetFrame>
  );
}
