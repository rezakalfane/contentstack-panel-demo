import type { AssistantUi } from "./config.ts";

// Each page registers the configuration it resolved on the server (from its own CMS entry, which the page already fetched), and the
// assistant reads it. A tiny external store, so a route change updates the panel without remounting it or touching the conversation.

export interface RegisteredConfig {
  /** Path of the page it was resolved for, e.g. "/fr/products/personalize". */
  page: string;
  ui: AssistantUi;
  /** Signed retrieval hint for this page (opaque to the browser). */
  token?: string;
}

let current: RegisteredConfig | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const configStore = {
  get: (): RegisteredConfig | null => current,
  set(c: RegisteredConfig): void {
    current = c;
    emit();
  },
  /** Only clears what that page registered: a newer page's registration is left alone. */
  clear(page: string): void {
    if (current?.page === page) {
      current = null;
      emit();
    }
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export const normalizePath = (p: string): string => p.split(/[?#]/)[0]!.replace(/\/+$/, "") || "/";
