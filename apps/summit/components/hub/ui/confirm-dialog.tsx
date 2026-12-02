"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "./button";

export interface ConfirmRow {
  label: string;
  value: string;
  mono?: boolean;
}

/** Centered, focus-trapped Venus confirmation modal. */
export function ConfirmDialog({
  open, onOpenChange, title, description, rows, checks, confirmLabel, onConfirm, busy,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  rows: ConfirmRow[];
  checks?: string[];
  confirmLabel: string;
  onConfirm: () => void;
  busy?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay fixed inset-0 z-[60] bg-[rgba(34,34,34,0.45)]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[70] w-[min(520px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-[6px] border border-line bg-white p-5 shadow-[0_12px_32px_rgba(20,30,55,0.16)] outline-none">
          <div className="mb-1 flex items-center gap-1.5 text-accent">
            <ShieldCheck size={15} aria-hidden />
            <span className="eyebrow">Guarded write</span>
          </div>
          <Dialog.Title className="text-[16px] font-bold tracking-tight text-ink">{title}</Dialog.Title>
          <Dialog.Description className="mt-1 text-[12px] leading-relaxed text-muted">{description}</Dialog.Description>
          <dl className="mt-4 divide-y divide-line-light rounded-[4px] border border-line bg-canvas text-[12px]">
            {rows.map((r) => (
              <div key={r.label} className="grid grid-cols-[110px_1fr] gap-3 px-3 py-2">
                <dt className="text-muted">{r.label}</dt>
                <dd className={`break-words font-semibold text-ink ${r.mono ? "font-mono text-[11px]" : ""}`}>{r.value}</dd>
              </div>
            ))}
          </dl>
          {checks && (
            <ul className="mt-3 space-y-1 text-[11px] text-ink-2">
              {checks.map((c) => (
                <li key={c} className="flex gap-2">
                  <span className="font-bold text-success" aria-hidden>✓</span>
                  {c}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex justify-end gap-2 border-t border-line-light pt-4">
            <Dialog.Close asChild><Button disabled={busy}>Cancel</Button></Dialog.Close>
            <Button variant="primary" onClick={onConfirm} disabled={busy}>
              {busy && <Loader2 size={13} className="animate-spin" />} {confirmLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
