import type { CoverageCell } from "@/lib/hub/domain/types";
import { pct } from "@/lib/hub/utils/format";

export function CoverageBars({ rows }: { rows: { locale: string; name: string; cell: CoverageCell }[] }) {
  return (
    <div>
      {rows.map(({ locale, name, cell }) => {
        const v = cell.percent;
        const tone = v === null ? "bg-[#C2CCDF]" : v < 70 ? "bg-danger-bar" : v < 85 ? "bg-amber-bar" : "bg-success-bar";
        return (
          <div key={locale} className="my-3.5 grid grid-cols-[100px_1fr_52px] items-center gap-3 max-sm:grid-cols-[80px_1fr_44px]">
            <span className="truncate text-[12px] font-semibold text-ink-2" title={name}>{locale.toUpperCase()}</span>
            <div className="h-[8px] overflow-hidden rounded-[4px] bg-line-light" role="img" aria-label={`${name}: ${pct(v)} complete, ${cell.complete} of ${cell.eligible} fields`}>
              <div className={`h-full rounded-[4px] transition-[width] duration-300 ${tone}`} style={{ width: `${v ?? 0}%` }} />
            </div>
            <small className="text-right text-[12px] font-bold text-ink">{pct(v)}</small>
          </div>
        );
      })}
      {rows.length === 0 && <p className="text-[12px] text-muted">No target locales configured.</p>}
    </div>
  );
}
