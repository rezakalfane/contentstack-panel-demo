import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/hub/utils/cn";

const badge = cva(
  "inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.04em]",
  {
    variants: {
      tone: {
        neutral: "border-line bg-subtle text-ink-2",
        critical: "border-danger-border bg-danger-soft text-danger",
        high: "border-amber-border bg-amber-soft text-amber",
        medium: "border-info-border bg-info-soft text-info",
        low: "border-success-border bg-success-soft text-success",
        info: "border-accent-border bg-accent-soft text-accent",
        live: "border-success-border bg-success-soft text-success",
        demo: "border-amber-border bg-amber-soft text-amber",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export function Badge({ tone, className, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge>) {
  return <span className={cn(badge({ tone }), className)} {...props} />;
}
