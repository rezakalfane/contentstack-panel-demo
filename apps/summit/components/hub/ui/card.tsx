import { cn } from "@/lib/hub/utils/cn";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[6px] border border-line bg-white shadow-card", className)} {...props} />;
}

export function SectionTitle({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-3.5 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-[14px] font-bold tracking-[-0.01em] text-ink">{title}</h2>
        {hint && <p className="mt-0.5 text-[11px] text-muted">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHead({ eyebrow, title, sub, actions }: { eyebrow: string; title: string; sub: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-col items-start justify-between gap-4 border-b border-line pb-4 sm:flex-row sm:items-end">
      <div className="min-w-0">
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="mb-1 mt-1 text-[20px] font-bold leading-snug tracking-[-0.02em] text-ink sm:text-[22px]">{title}</h1>
        <p className="max-w-3xl text-[12px] leading-relaxed text-muted">{sub}</p>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">{actions}</div>}
    </div>
  );
}

export function Note({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" | "danger" }) {
  const t = {
    info: "border-accent-border bg-accent-soft text-ink-2",
    warn: "border-amber-border bg-amber-soft text-amber",
    danger: "border-danger-border bg-danger-soft text-danger",
  }[tone];
  return <div className={cn("rounded-[4px] border px-3.5 py-2.5 text-[11px] leading-relaxed", t)}>{children}</div>;
}
