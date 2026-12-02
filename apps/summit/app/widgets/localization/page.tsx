"use client";

import { resolveAppLink, useIsInContentstackIframe } from "@/components/widgets/cs-nav";
import { useWidgetData } from "@/components/widgets/use-widget-data";
import { WidgetFrame } from "@/components/widgets/widget-frame";
import type { HubWidgetPayload } from "@/lib/widgets/types";

export default function LocalizationWidgetPage() {
  const inFrame = useIsInContentstackIframe();
  const { data, refreshing, ageLabel, refresh } = useWidgetData<HubWidgetPayload>(
    "cs_widget_hub_v1",
    "/api/widgets/hub",
  );

  const loc = data?.localization;

  return (
    <WidgetFrame
      subtitle={data ? `${data.stackLabel} · Explicit locales (no fallback)` : "Explicit localization coverage"}
      ageLabel={ageLabel}
      refreshing={refreshing}
      onRefresh={refresh}
      actionApp="localization"
      actionHref="/intelligence/localization"
      actionLabel="Localization"
    >
      {!loc ? (
        <div className="grid h-[180px] place-items-center text-[12px] text-[#647696]">Loading localization coverage…</div>
      ) : (
        <>
          <div className="mb-3 space-y-2">
            {loc.perLocale.map((l) => {
              const v = l.pct ?? 0;
              const tone = l.pct === null ? "bg-[#C2CCDF]" : v < 70 ? "bg-[#DC2626]" : v < 85 ? "bg-[#D97706]" : "bg-[#0D945D]";
              return (
                <div key={l.code} className="grid grid-cols-[54px_1fr_44px] items-center gap-2.5 text-[11px]">
                  <span className="font-bold text-[#475161]" title={l.name}>{l.code}</span>
                  <div className="h-[8px] overflow-hidden rounded-[4px] bg-[#EDF1F7]">
                    <div className={`h-full rounded-[4px] ${tone}`} style={{ width: `${v}%` }} />
                  </div>
                  <span className="text-right font-bold text-[#222222]">{l.pct === null ? "N/A" : `${l.pct}%`}</span>
                </div>
              );
            })}
          </div>

          {loc.queue.length === 0 ? (
            <div className="rounded-[4px] border border-[#BFEAD6] bg-[#EBF9F2] p-4 text-center text-[12px] font-semibold text-[#0D7A4D]">
              ✓ 100% explicit translation parity across all target locales.
            </div>
          ) : (
            <div className="overflow-hidden rounded-[4px] border border-[#DDE3EE]">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-[#DDE3EE] bg-[#F9FAFD] text-left text-[10px] uppercase text-[#647696]">
                    <th className="px-2.5 py-1.5">Entry / Field</th>
                    <th className="px-2.5 py-1.5">Locale</th>
                    <th className="px-2.5 py-1.5">Severity</th>
                    <th className="px-2.5 py-1.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loc.queue.slice(0, 4).map((row) => {
                    const reviewLink = resolveAppLink(inFrame, "localization", `/intelligence/localization?issue=${row.id}`);
                    return (
                      <tr key={row.id} className="border-t border-[#EDF1F7] hover:bg-[#F5F3FF]">
                        <td className="px-2.5 py-2">
                          <div className="flex items-center gap-2">
                            <img
                              src={row.thumb}
                              alt=""
                              className="h-7 w-7 shrink-0 rounded-[4px] border border-[#DDE3EE] bg-[#F4F6FA] object-cover"
                            />
                            <div className="min-w-0">
                              <div className="max-w-[190px] truncate font-semibold text-[#222222]">{row.title}</div>
                              <div className="text-[10px] text-[#647696]">{row.contentTypeTitle} · {row.fieldLabel}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-2.5 py-2 font-medium text-[#475161]">{row.locale}</td>
                        <td className="px-2.5 py-2">
                          <span
                            className={`rounded-[4px] border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              row.severity === "critical"
                                ? "border-[#FECACA] bg-[#FEF2F2] text-[#C81E1E]"
                                : row.severity === "high"
                                  ? "border-[#F6D69B] bg-[#FFF8EB] text-[#9A5B13]"
                                  : row.severity === "medium"
                                    ? "border-[#C7D2FE] bg-[#EEF2FF] text-[#4338CA]"
                                    : "border-[#BFEAD6] bg-[#EBF9F2] text-[#0D7A4D]"
                            }`}
                          >
                            {row.severity}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 text-right">
                          <a
                            {...reviewLink}
                            className="font-bold text-[#6C5CE7] hover:underline"
                          >
                            Review →
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </WidgetFrame>
  );
}
