"use client";

import { resolveAppLink, useIsInContentstackIframe } from "@/components/widgets/cs-nav";
import { useWidgetData } from "@/components/widgets/use-widget-data";
import { RadialGauge, WidgetFrame } from "@/components/widgets/widget-frame";
import type { HubWidgetPayload } from "@/lib/widgets/types";

export default function HealthWidgetPage() {
  const inFrame = useIsInContentstackIframe();
  const { data, refreshing, ageLabel, refresh } = useWidgetData<HubWidgetPayload>(
    "cs_widget_hub_v1",
    "/api/widgets/hub",
  );

  const health = data?.health;
  const points = health?.trend ?? [];
  const polyPoints = points
    .map((pt, i) => {
      const x = points.length === 1 ? 120 : 6 + (i / (points.length - 1)) * 228;
      const y = 48 - (Math.max(0, Math.min(100, pt.value)) / 100) * 40;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const areaPath =
    points.length >= 2
      ? `M${polyPoints.split(" ")[0]} ${polyPoints
          .split(" ")
          .slice(1)
          .map((p) => `L${p}`)
          .join(" ")} L234,52 L6,52 Z`
      : "";

  return (
    <WidgetFrame
      subtitle={data ? `${data.stackLabel} · Rule-based content health` : "Content health scorecard"}
      ageLabel={ageLabel}
      refreshing={refreshing}
      onRefresh={refresh}
      actionApp="health"
      actionHref="/intelligence/health"
      actionLabel="Content Health"
    >
      {!health ? (
        <div className="grid h-[180px] place-items-center text-[12px] text-[#647696]">Loading content health…</div>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-[auto_1fr] items-center gap-4 rounded-[6px] border border-[#DDE3EE] bg-[#FAFBFE] p-3">
            <RadialGauge
              value={health.score}
              color={(health.score ?? 100) >= 85 ? "#0D945D" : (health.score ?? 100) >= 65 ? "#D97706" : "#DC2626"}
              label="Health"
              size={70}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                <span className="font-bold text-[#222222]">Coverage Trend</span>
                <span
                  className={`rounded-[4px] border px-1.5 py-0.5 text-[10px] font-bold ${
                    health.blockers > 0
                      ? "border-[#FECACA] bg-[#FEF2F2] text-[#C81E1E]"
                      : "border-[#BFEAD6] bg-[#EBF9F2] text-[#0D7A4D]"
                  }`}
                >
                  {health.blockers > 0 ? `${health.blockers} Critical Blockers` : "✓ 0 Blockers"}
                </span>
              </div>
              <svg viewBox="0 0 240 54" className="mt-1.5 h-[50px] w-full">
                <defs>
                  <linearGradient id="healthFillLive" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#6C5CE7" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#6C5CE7" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {areaPath && <path d={areaPath} fill="url(#healthFillLive)" />}
                {polyPoints && <polyline fill="none" stroke="#6C5CE7" strokeWidth="2.4" points={polyPoints} />}
                {points.map((pt, i) => {
                  const x = points.length === 1 ? 120 : 6 + (i / (points.length - 1)) * 228;
                  const y = 48 - (Math.max(0, Math.min(100, pt.value)) / 100) * 40;
                  return <circle key={i} cx={x} cy={y} r="3" fill="#6C5CE7" stroke="#FFFFFF" strokeWidth="1.5" />;
                })}
              </svg>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {health.rules.map((r) => {
              const ruleLink = resolveAppLink(inFrame, "health", `/intelligence/health?rule=${r.id}`);
              return (
                <a
                  key={r.id}
                  {...ruleLink}
                  className="flex items-center justify-between rounded-[4px] border border-[#DDE3EE] px-2.5 py-2 text-[11px] hover:border-[#C7BFF7] hover:bg-[#F5F3FF]"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-bold text-[#222222]">{r.id}</div>
                    <div className="truncate text-[10px] text-[#647696]">{r.title}</div>
                  </div>
                  <span
                    className={`shrink-0 rounded-[4px] border px-2 py-0.5 text-[11px] font-bold ${
                      r.tone === "danger"
                        ? "border-[#FECACA] bg-[#FEF2F2] text-[#C81E1E]"
                        : r.tone === "amber"
                          ? "border-[#F6D69B] bg-[#FFF8EB] text-[#9A5B13]"
                          : r.tone === "info"
                            ? "border-[#C7BFF7] bg-[#F5F3FF] text-[#6C5CE7]"
                            : "border-[#BFEAD6] bg-[#EBF9F2] text-[#0D7A4D]"
                    }`}
                  >
                    {r.count}
                  </span>
                </a>
              );
            })}
          </div>
        </>
      )}
    </WidgetFrame>
  );
}
