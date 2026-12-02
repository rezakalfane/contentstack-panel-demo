import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/hub/utils/cn";

const button = cva(
  "inline-flex items-center justify-center gap-1.5 rounded-[4px] border text-[12px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "border-line bg-white text-ink hover:border-[#C2CCDF] hover:bg-subtle",
        primary: "border-accent bg-accent text-white hover:border-accent-dark hover:bg-accent-dark",
        danger: "border-danger-border bg-white text-danger hover:bg-danger-soft",
        ghost: "border-transparent bg-transparent text-accent hover:bg-accent-soft",
      },
      size: {
        default: "h-[32px] px-3",
        sm: "h-[28px] px-2.5 text-[11px]",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof button> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, type = "button", ...props }, ref) => (
  <button ref={ref} type={type} className={cn(button({ variant, size }), className)} {...props} />
));
Button.displayName = "Button";
