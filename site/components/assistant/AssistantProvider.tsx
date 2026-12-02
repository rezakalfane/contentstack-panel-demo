"use client";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { ask, forgetConversation, restore } from "@/lib/assistant/client";
import { applyEvent, contextChange, newAssistantMessage, stopMessage, withContextNote, type ChatMessage } from "@/lib/assistant/chat-state";
import type { AssistantLocale } from "@/lib/assistant/constants";
import { buildPageContext } from "@/lib/assistant/context";
import type { AssistantUi } from "@/lib/assistant/config";
import { configStore, normalizePath, type RegisteredConfig } from "@/lib/assistant/config-store";
import { STRINGS, type Strings } from "@/lib/assistant/strings";
import { AssistantPanel } from "./AssistantPanel";

// Holds the conversation for the whole site. State lives here (in the layout) so it survives client-side navigation, and in
// sessionStorage so it survives the full page loads (persona switch) and locale changes that remount the layout. The
// conversation id itself is never in the browser: the server keeps it in an HttpOnly cookie and restores the transcript.

const STORE = "lp-assistant-v1";
const MAX_STORED = 40;

export interface AssistantApi {
  open: boolean;
  openPanel: () => void;
  closePanel: () => void;
  toggle: () => void;
  messages: ChatMessage[];
  busy: boolean;
  restoring: boolean;
  send: (q: string) => void;
  retry: () => void;
  stop: () => void;
  newConversation: () => void;
  s: Strings;
  locale: AssistantLocale;
  /** Resolved contextual configuration for the current page (CMS-managed, with safe defaults). */
  ui: AssistantUi;
  suggestions: string[];
  triggerRef: RefObject<HTMLButtonElement | null>;
}

const Ctx = createContext<AssistantApi | null>(null);
export const useAssistant = (): AssistantApi => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAssistant must be used inside <AssistantProvider>");
  return v;
};

let counter = 0;
const uid = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`;

export function AssistantProvider({ locale, defaults, disabled = false, children }: { locale: AssistantLocale; defaults: Omit<RegisteredConfig, "page">; disabled?: boolean; children: ReactNode }) {
  const pathname = usePathname() ?? `/${locale}`;
  const ctx = useMemo(() => buildPageContext(pathname, locale), [pathname, locale]);
  // The page's own registration wins while it is the page being viewed; otherwise the global defaults apply.
  const registered = useSyncExternalStore(configStore.subscribe, configStore.get, () => null);
  const active = registered && registered.page === normalizePath(pathname) ? registered : null;
  // `disabled` (server decision: no knowledge service here) wins over any CMS configuration, so no page can switch the assistant back on.
  const baseUi = active?.ui ?? defaults.ui;
  const ui = useMemo(() => (disabled && baseUi.enabled ? { ...baseUi, enabled: false } : baseUi), [disabled, baseUi]);
  const token = active?.token ?? defaults.token;
  const tokenRef = useRef(token);
  useEffect(() => { tokenRef.current = token; }, [token]);
  const [openRaw, setOpen] = useState(false);
  const open = openRaw && ui.enabled;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const newNext = useRef(false);
  const touched = useRef(false);
  const localCount = useRef(0);
  const reconciled = useRef(false);
  const hydrated = useRef(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const ctxRef = useRef(ctx);
  useEffect(() => { ctxRef.current = ctx; }, [ctx]);

  // Read what a previous page load left behind (client only, after hydration, so server and client first render match).
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = sessionStorage.getItem(STORE);
        if (raw) {
          const v = JSON.parse(raw) as { open?: boolean; messages?: ChatMessage[] };
          if (Array.isArray(v.messages)) setMessages(v.messages.filter((m) => m && (m.role === "user" || m.role === "assistant" || m.role === "context") && typeof m.text === "string").slice(-MAX_STORED));
          if (v.open) setOpen(true);
        }
      } catch { /* storage unavailable: start empty */ }
      hydrated.current = true;
    });
  }, []);

  useEffect(() => {
    if (!hydrated.current || busy) return;
    try {
      const keep = messages.map((m) => ({ ...m, progress: undefined })).slice(-MAX_STORED);
      sessionStorage.setItem(STORE, JSON.stringify({ open, messages: keep }));
    } catch { /* ignore */ }
  }, [open, messages, busy]);

  // First time the panel is open: the server's copy of the conversation wins when it can be reached.
  useEffect(() => {
    if (!open || reconciled.current) return;
    reconciled.current = true;
    const ctl = new AbortController();
    setRestoring(true);
    restore(ctl.signal).then((rows) => {
      setRestoring(false);
      if (rows === null || touched.current) return;
      // The same exchanges are already shown (with their "now viewing" markers): keep what is on screen.
      if (rows.length > 0 && rows.length === localCount.current) return;
      setMessages(rows.map((r, i) => ({ id: `r${i}`, role: r.role, text: r.text, citations: r.citations, status: r.role === "assistant" ? (r.stopped ? "stopped" : "done") : undefined })));
    });
    return () => { ctl.abort(); };
  }, [open]);

  useEffect(() => { localCount.current = messages.filter((m) => m.role !== "context").length; }, [messages]);

  // A route change that moves to a different context adds a visible marker; earlier messages are never edited.
  const contextName = ui.contextLabel;
  const announced = useRef<string | null | undefined>(undefined);
  const hasQuestion = messages.some((m) => m.role === "user");
  useEffect(() => {
    // On a route change the new pathname renders one step before the new page registers its configuration, so the context can
    // flicker through the defaults. Only a context that has settled is announced: a change that is superseded is cancelled here.
    const t = setTimeout(() => {
      const r = contextChange(announced.current, contextName, hasQuestion);
      announced.current = r.announced;
      if (r.announce) setMessages((m) => withContextNote(m, uid(), contextName ?? STRINGS[locale].generalContext));
    }, 120);
    return () => clearTimeout(t);
  }, [contextName, hasQuestion, locale]);

  const send = useCallback((raw: string) => {
    const q = raw.trim();
    if (!q || abortRef.current) return;
    touched.current = true;
    const aid = uid();
    setMessages((m) => [...m, { id: uid(), role: "user", text: q }, newAssistantMessage(aid)]);
    const ctl = new AbortController();
    abortRef.current = ctl;
    setBusy(true);
    const fresh = newNext.current;
    newNext.current = false;
    void ask({
      question: q, context: ctxRef.current, contextToken: tokenRef.current, newConversation: fresh, signal: ctl.signal,
      onEvent: (e) => setMessages((m) => m.map((x) => (x.id === aid ? applyEvent(x, e) : x))),
    }).finally(() => {
      if (abortRef.current === ctl) abortRef.current = null;
      setBusy(false);
    });
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages((m) => m.map(stopMessage));
    setBusy(false);
  }, []);

  const retry = useCallback(() => {
    if (abortRef.current) return;
    const last = [...messages].reverse().find((m) => m.role === "user");
    if (!last) return;
    setMessages((m) => (m.at(-1)?.role === "assistant" ? m.slice(0, -2) : m));
    send(last.text);
  }, [messages, send]);

  const newConversation = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    touched.current = true;
    newNext.current = true;
    setBusy(false);
    setMessages([]);
    void forgetConversation();
  }, []);

  const api = useMemo<AssistantApi>(() => ({
    open, openPanel: () => setOpen(true), closePanel: () => setOpen(false), toggle: () => setOpen((o) => !o),
    messages, busy, restoring, send, retry, stop, newConversation,
    s: STRINGS[locale], locale, ui, suggestions: ui.suggestions, triggerRef,
  }), [open, messages, busy, restoring, send, retry, stop, newConversation, locale, ui]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <AssistantPanel />
    </Ctx.Provider>
  );
}
