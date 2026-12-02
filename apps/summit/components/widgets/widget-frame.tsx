"use client";

import { ArrowUpRight, Database, RefreshCw } from "lucide-react";
import { resolveAppLink, useIsInContentstackIframe, type FullPageAppKey } from "./cs-nav";

export function WidgetFrame({
  subtitle,
  ageLabel,
  refreshing,
  onRefresh,
  actionApp,
  actionHref,
  actionLabel,
  extra,
  children,
}: {
  subtitle?: string;
  ageLabel: string;
  refreshing: boolean;
  onRefresh: () => void;
  actionApp: FullPageAppKey;
  actionHref: string;
  actionLabel: string;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const inFrame = useIsInContentstackIframe();
  const link = resolveAppLink(inFrame, actionApp, actionHref);

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#222222]">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF1F7] bg-[#FAFBFE] px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {subtitle && <span className="truncate text-[11px] font-medium text-[#647696]">{subtitle}</span>}
          {extra}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span
            title="Served from local SWR cache; click Refresh to resync"
            className="hidden items-center gap-1 rounded-[4px] border border-[#EDF1F7] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#647696] sm:inline-flex"
          >
            <Database size={10} className="text-[#0D945D]" /> {refreshing ? "Refreshing…" : ageLabel}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh live data"
            aria-label="Refresh live data"
            className="grid h-[26px] w-[26px] cursor-pointer place-items-center rounded-[4px] border border-[#DDE3EE] bg-white text-[#647696] hover:bg-[#F4F6FA] hover:text-[#222222] disabled:opacity-50"
          >
            <RefreshCw size={11} className={refreshing ? "animate-spin" : ""} />
          </button>
          <a
            {...link}
            className="inline-flex h-[26px] items-center gap-1 rounded-[4px] border border-[#DDE3EE] bg-white px-2 text-[11px] font-semibold text-[#6C5CE7] hover:border-[#C7BFF7] hover:bg-[#F5F3FF]"
          >
            {actionLabel} <ArrowUpRight size={11} />
          </a>
        </div>
      </header>
      <div className="flex-1 p-3.5">{children}</div>
    </div>
  );
}

export function RadialGauge({ value, color, label, size = 64 }: { value: number | null; color: string; label: string; size?: number }) {
  const safe = value ?? 0;
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - safe / 100);
  return (
    <div className="flex flex-col items-center">
      <div className="relative grid place-items-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EDF1F7" strokeWidth="6" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={value === null ? "#C2CCDF" : color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="absolute text-[14px] font-bold text-[#222222]">{value === null ? "—" : value}</span>
      </div>
      <span className="mt-1 text-[9px] font-bold uppercase tracking-[0.05em] text-[#647696]">{label}</span>
    </div>
  );
}
