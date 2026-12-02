import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/hub/ui/card";

export function MetricCard({ label, value, foot, icon: Icon, tone = "accent" }: { label: string; value: string; foot: string; icon: LucideIcon; tone?: "accent" | "amber" | "danger" }) {
  const t = {
    accent: "border border-accent-border bg-accent-soft text-accent",
    amber: "border border-amber-border bg-amber-soft text-amber",
    danger: "border border-danger-border bg-danger-soft text-danger",
  }[tone];
  return (
    <Card className="relative min-h-[118px] p-4">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">{label}</h3>
      <div className={`absolute right-4 top-4 grid h-[30px] w-[30px] place-items-center rounded-[4px] ${t}`} aria-hidden>
        <Icon size={15} />
      </div>
      <div className="mb-1 mt-3 text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink">{value}</div>
      <div className="text-[11px] leading-snug text-muted">{foot}</div>
    </Card>
  );
}
