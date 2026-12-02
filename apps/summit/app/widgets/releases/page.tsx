"use client";

import { useState } from "react";
import { resolveAppLink, useIsInContentstackIframe } from "@/components/widgets/cs-nav";
import { useWidgetData } from "@/components/widgets/use-widget-data";
import { WidgetFrame } from "@/components/widgets/widget-frame";
import type { TimelineWidgetPayload } from "@/lib/widgets/types";

function fmtShortDate(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(ms));
}

function fmtDaysAway(ms: number): string {
  const days = Math.ceil((ms - Date.now()) / 86_400_000);
  if (days <= 0) return "today";
  return `in ${days}d`;
}

export default function ReleasesWidgetPage() {
  const inFrame = useIsInContentstackIframe();
  const { data, refreshing, ageLabel, refresh } = useWidgetData<TimelineWidgetPayload>(
    "cs_widget_timeline_v1",
    "/api/widgets/timeline",
  );
  const [brand, setBrand] = useState<"all" | "summit" | "maison" | "volt">("all");
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const allReleases = data?.releases ?? [];
  const releases = allReleases.filter((r) => brand === "all" || r.brand === brand);
  const selected = releases.find((r) => r.uid === selectedUid) ?? releases[0] ?? null;

  const compareLink = selected
    ? resolveAppLink(inFrame, "compare", `/compare?brand=${selected.brand}&after=${encodeURIComponent(selected.scheduledAt)}`)
    : null;

  return (
    <WidgetFrame
      subtitle={`${allReleases.length} scheduled launches across SUMMIT · MAISON · VOLT`}
      ageLabel={ageLabel}
      refreshing={refreshing}
      onRefresh={refresh}
      actionApp="calendar"
      actionHref={brand === "all" ? "/calendar" : `/calendar?brand=${brand}`}
      actionLabel="Full Calendar"
      extra={
        <div className="inline-flex items-center rounded-[4px] border border-[#DDE3EE] bg-[#F4F6FA] p-0.5">
          {(["all", "summit", "maison", "volt"] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBrand(b)}
              className={`cursor-pointer rounded-[3px] px-2 py-0.5 text-[10px] font-bold uppercase ${
                brand === b ? "bg-white text-[#6C5CE7] shadow-xs" : "text-[#647696] hover:text-[#222222]"
              }`}
            >
              {b === "all" ? "All" : b}
            </button>
          ))}
        </div>
      }
    >
      {!data ? (
        <div className="grid h-[190px] place-items-center text-[12px] text-[#647696]">Loading scheduled releases…</div>
      ) : !data.enabled || releases.length === 0 ? (
        <div className="rounded-[4px] border border-[#DDE3EE] bg-[#F9FAFD] p-4 text-[12px] text-[#647696]">
          {data.reason ?? "No scheduled releases found. Run `csdx auth:login` and click Refresh."}
        </div>
      ) : (
        <>
          {/* Compact Horizontal Timeline Track */}
          <div className="mb-2.5 overflow-x-auto rounded-[6px] border border-[#DDE3EE] bg-[#F9FAFD] px-3 py-2">
            <div className="relative flex min-w-max items-center gap-2">
              <div className="pointer-events-none absolute left-2 right-2 top-1/2 h-[2px] -translate-y-1/2 bg-[#DDE3EE]" />
              <span className="relative z-10 shrink-0 rounded-[4px] bg-[#6C5CE7] px-2 py-1 text-[10px] font-bold text-white">
                TODAY · {fmtShortDate(Date.now())}
              </span>
              {releases.map((rel) => {
                const active = selected?.uid === rel.uid;
                const dotColor = rel.status === "blocked" ? "#DC2626" : rel.status === "warnings" ? "#D97706" : rel.brandAccent;
                return (
                  <button
                    key={rel.uid}
                    type="button"
                    onClick={() => setSelectedUid(rel.uid)}
                    className={`relative z-10 flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[10px] font-bold transition ${
                      active
                        ? "border-[#6C5CE7] bg-[#F5F3FF] text-[#6C5CE7]"
                        : "border-[#DDE3EE] bg-white text-[#222222] hover:border-[#C7BFF7]"
                    }`}
                  >
                    <i className="h-2 w-2 rounded-full" style={{ background: dotColor }} />
                    <span>{fmtShortDate(rel.scheduledMs)}</span>
                    <span className="max-w-[115px] truncate font-medium text-[#647696]">{rel.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Single-Row Horizontal Scroll Strip of Visual Release Cards (no vertical clipping in Contentstack dashboard card) */}
          <div className="flex gap-2.5 overflow-x-auto pb-1.5">
            {releases.map((rel) => {
              const isSel = selected?.uid === rel.uid;
              return (
                <article
                  key={rel.uid}
                  onClick={() => setSelectedUid(rel.uid)}
                  className={`group flex w-[225px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-[6px] border transition ${
                    isSel
                      ? "border-[#6C5CE7] bg-[#F5F3FF]/40 ring-1 ring-[#6C5CE7]"
                      : "border-[#DDE3EE] bg-white hover:border-[#C7BFF7]"
                  }`}
                >
                  <div className="relative h-[80px] w-full overflow-hidden bg-[#EDF1F7]">
                    <img
                      src={rel.thumb}
                      alt={rel.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#111827]/75 via-transparent to-[#111827]/20" />
                    <span className="absolute left-2 top-1.5 inline-flex items-center gap-1 rounded-[3px] bg-white/95 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#222222]">
                      <i className="h-1.5 w-1.5 rounded-full" style={{ background: rel.brandAccent }} />
                      {rel.brandLabel}
                    </span>
                    <span className="absolute right-2 top-1.5 rounded-[3px] bg-[#111827]/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      {fmtShortDate(rel.scheduledMs)} · {fmtDaysAway(rel.scheduledMs)}
                    </span>
                    <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between">
                      {rel.status === "blocked" ? (
                        <span className="rounded-[3px] bg-[#DC2626] px-1.5 py-0.5 text-[9px] font-bold text-white">
                          ⛔ {rel.blockers} Blockers
                        </span>
                      ) : rel.status === "warnings" ? (
                        <span className="rounded-[3px] bg-[#D97706] px-1.5 py-0.5 text-[9px] font-bold text-white">
                          ⚠ {rel.warnings} Warn
                        </span>
                      ) : (
                        <span className="rounded-[3px] bg-[#0D945D] px-1.5 py-0.5 text-[9px] font-bold text-white">
                          ✓ Ready
                        </span>
                      )}
                      <span className="text-[9px] font-semibold text-white/95">{rel.itemCount} items</span>
                    </div>
                  </div>
                  <div className="p-2">
                    <div className="truncate text-[12px] font-bold text-[#222222]">{rel.name}</div>
                    <p className="mt-0.5 truncate text-[10px] text-[#647696]">{rel.note}</p>
                  </div>
                </article>
              );
            })}
          </div>

          {selected && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#EDF1F7] bg-[#F9FAFD] px-3 py-1.5 text-[11px]">
              <div className="flex min-w-0 items-center gap-2">
                <img src={selected.thumb} alt="" className="h-6 w-10 shrink-0 rounded-[3px] border border-[#DDE3EE] object-cover" />
                <div className="truncate">
                  <span className="font-bold text-[#222222]">{selected.name}</span>
                  <span className="mx-1.5 text-[#C2CCDF]">·</span>
                  <span className="text-[#647696]">
                    {selected.brandLabel} · {fmtShortDate(selected.scheduledMs)} ({fmtDaysAway(selected.scheduledMs)}) · {selected.itemCount} records
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-1.5">
                {compareLink && (
                  <a
                    {...compareLink}
                    className="rounded-[4px] border border-[#DDE3EE] bg-white px-2.5 py-1 font-semibold text-[#222222] hover:bg-[#F4F6FA]"
                  >
                    Open in Calendar / Compare
                  </a>
                )}
                <a
                  href={`/api/signoff-pdf?brand=${selected.brand}&locale=en&after=${encodeURIComponent(selected.scheduledAt)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-[4px] border border-[#C7BFF7] bg-[#F5F3FF] px-2.5 py-1 font-semibold text-[#6C5CE7] hover:bg-[#EDE9FE]"
                >
                  Sign-Off Pack PDF
                </a>
              </div>
            </div>
          )}
        </>
      )}
    </WidgetFrame>
  );
}
