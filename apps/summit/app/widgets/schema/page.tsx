"use client";

import { resolveAppLink, useIsInContentstackIframe } from "@/components/widgets/cs-nav";
import { useWidgetData } from "@/components/widgets/use-widget-data";
import { WidgetFrame } from "@/components/widgets/widget-frame";
import type { HubWidgetPayload } from "@/lib/widgets/types";

export default function SchemaWidgetPage() {
  const inFrame = useIsInContentstackIframe();
  const { data, refreshing, ageLabel, refresh } = useWidgetData<HubWidgetPayload>(
    "cs_widget_hub_v1",
    "/api/widgets/hub",
  );

  const schema = data?.schema;

  return (
    <WidgetFrame
      subtitle={data ? `${data.stackLabel} · Complexity, unused fields & Global Field candidates` : "Schema governance"}
      ageLabel={ageLabel}
      refreshing={refreshing}
      onRefresh={refresh}
      actionApp="schema"
      actionHref="/intelligence/schema"
      actionLabel="Schema Governance"
    >
      {!schema ? (
        <div className="grid h-[160px] place-items-center text-[12px] text-[#647696]">Loading schema governance…</div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#C7BFF7] bg-[#F5F3FF] px-3 py-2 text-[11px]">
            <span className="font-semibold text-[#222222]">
              Governance Score: <strong className="text-[#6C5CE7]">{schema.score === null ? "N/A" : `${schema.score}/100`}</strong> ·{" "}
              {schema.typesCount} Content Types · {schema.fieldsCount} Fields Audited
            </span>
            <span className="rounded-[4px] bg-white px-2 py-0.5 text-[10px] font-bold text-[#6C5CE7]">
              {schema.topOverlapLabel ?? `${schema.globalFieldCandidates} Global Field candidate(s)`}
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {schema.topTypes.map((s) => {
              const typeLink = resolveAppLink(inFrame, "schema", `/intelligence/schema?type=${s.uid}`);
              return (
                <a
                  key={s.uid}
                  {...typeLink}
                  className="block rounded-[6px] border border-[#DDE3EE] bg-[#FAFBFE] p-3 transition hover:border-[#C7BFF7] hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold text-[#222222]">{s.title}</div>
                      <div className="text-[10px] text-[#647696]">
                        {s.fields} fields · {s.entries} entries · {s.filledPct}% filled
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        s.riskBand === "high"
                          ? "border-[#FECACA] bg-[#FEF2F2] text-[#C81E1E]"
                          : s.riskBand === "medium"
                            ? "border-[#F6D69B] bg-[#FFF8EB] text-[#9A5B13]"
                            : "border-[#BFEAD6] bg-[#EBF9F2] text-[#0D7A4D]"
                      }`}
                    >
                      {s.riskBand} risk · {s.riskScore}
                    </span>
                  </div>
                  <div className="mt-2 h-[6px] overflow-hidden rounded-[4px] bg-[#EDF1F7]">
                    <div
                      className={`h-full rounded-[4px] ${
                        s.riskBand === "high" ? "bg-[#DC2626]" : s.riskBand === "medium" ? "bg-[#D97706]" : "bg-[#0D945D]"
                      }`}
                      style={{ width: `${Math.min(100, s.riskScore)}%` }}
                    />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="flex -space-x-1.5">
                      {s.thumbs.map((t, i) => (
                        <img
                          key={i}
                          src={t}
                          alt=""
                          className="h-7 w-9 rounded-[4px] border-2 border-white bg-white object-cover shadow-xs"
                        />
                      ))}
                    </div>
                    <span className="truncate text-[10px] text-[#647696]">{s.note}</span>
                  </div>
                </a>
              );
            })}
          </div>
        </>
      )}
    </WidgetFrame>
  );
}
