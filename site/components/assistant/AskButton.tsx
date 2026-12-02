"use client";
import { useAssistant } from "./AssistantProvider";

export function SparkIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z" />
    </svg>
  );
}

/** The "Ask AI" action in the global navigation. */
export function AskButton() {
  const { open, toggle, s, triggerRef, ui } = useAssistant();
  // A page whose configuration switches the assistant off (enabled = false) does not offer it.
  if (!ui.enabled) return null;
  return (
    <button ref={triggerRef} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} aria-controls="assistant-panel" aria-label={s.askAi} data-assistant-trigger
      className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-ameth px-2.5 py-0.5 text-xs font-semibold text-ink transition hover:bg-ameth-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ameth">
      <SparkIcon />
      <span className="hidden sm:inline">{s.askAi}</span>
    </button>
  );
}
