"use client";
import type { AssistantUi } from "@/lib/assistant/config";
import { SparkIcon } from "./AskButton";
import { useAssistant } from "./AssistantProvider";

/**
 * In-page entry point to the assistant for a product page. It shows the page's own assistant configuration (title, description,
 * call to action, questions), passed from the server so it is the published CMS text from the first paint. Choosing a question
 * opens the panel and asks it there: the conversation is the same one the panel already holds.
 */
export function AssistantEntry({ ui }: { ui: AssistantUi }) {
  const { openPanel, send, busy, s } = useAssistant();
  if (!ui.enabled) return null;
  const ask = (q: string) => { openPanel(); send(q); };
  return (
    <section aria-labelledby="assistant-entry-title" data-assistant-entry className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6">
      <div className="rounded-3xl bg-ameth-subtle p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ameth text-ink"><SparkIcon className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 id="assistant-entry-title" className="display text-3xl">{ui.welcomeTitle}</h2>
            <p className="mt-2 max-w-2xl text-cement">{ui.welcomeDescription}</p>
            {ui.contextLabel && ui.ctaLabel && (
              <button type="button" disabled={busy} onClick={() => ask(s.overviewQuestion.replace("{name}", ui.contextLabel!))}
                className="mt-4 rounded-full bg-ink px-5 py-2 text-sm font-semibold text-paper hover:bg-ameth-dark disabled:opacity-50">{ui.ctaLabel}</button>
            )}
            {ui.suggestions.length > 0 && (
              <ul className="mt-5 flex flex-wrap gap-2" aria-label={s.suggestedHeading}>
                {ui.suggestions.map((q) => (
                  <li key={q}><button type="button" disabled={busy} onClick={() => ask(q)} className="rounded-full bg-white px-4 py-2 text-left text-sm ring-1 ring-line transition hover:ring-ameth disabled:opacity-50">{q}</button></li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
