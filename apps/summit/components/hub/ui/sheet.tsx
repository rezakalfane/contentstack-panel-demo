"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/hub/utils/cn";

export const Sheet = Dialog.Root;

export function SheetContent({ className, children, title, description, eyebrow = "AI-assisted editorial review" }: { className?: string; children: React.ReactNode; title: string; description: string; eyebrow?: string }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="overlay fixed inset-0 z-40 bg-[rgba(34,34,34,0.42)]" />
      <Dialog.Content className={cn("sheet-content fixed bottom-0 right-0 top-0 z-50 flex w-[min(640px,100vw)] flex-col border-l border-line bg-white shadow-[-12px_0_32px_rgba(20,30,55,0.14)]", className)}>
        <div className="flex items-start justify-between gap-3 border-b border-line bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="eyebrow">{eyebrow}</div>
            <Dialog.Title className="mt-1 truncate text-[17px] font-bold tracking-tight text-ink">{title}</Dialog.Title>
            <Dialog.Description className="mt-0.5 text-[12px] leading-relaxed text-muted">{description}</Dialog.Description>
          </div>
          <Dialog.Close className="rounded-[4px] border border-line p-1.5 text-muted hover:bg-subtle hover:text-ink" aria-label="Close review">
            <X size={15} />
          </Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
