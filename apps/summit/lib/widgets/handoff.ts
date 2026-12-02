import "server-only";

export type HandoffAppKey =
  | "calendar"
  | "compare"
  | "overview"
  | "localization"
  | "health"
  | "seo"
  | "graph"
  | "schema"
  | "insights";

export interface WidgetHandoffEntry {
  app: HandoffAppKey;
  params: Record<string, string>;
  ts: number;
}

const HANDOFF_TTL_MS = 30_000;

const g = globalThis as unknown as {
  __widgetHandoff?: Map<string, WidgetHandoffEntry>;
};
const bucket = () => (g.__widgetHandoff ??= new Map());

export function setWidgetHandoff(app: HandoffAppKey, params: Record<string, string>): WidgetHandoffEntry {
  const entry: WidgetHandoffEntry = { app, params, ts: Date.now() };
  bucket().set(app, entry);
  return entry;
}

export function consumeWidgetHandoff(app: HandoffAppKey): Record<string, string> | null {
  const entry = bucket().get(app);
  if (!entry) return null;
  bucket().delete(app);
  if (Date.now() - entry.ts > HANDOFF_TTL_MS) return null;
  return entry.params;
}
