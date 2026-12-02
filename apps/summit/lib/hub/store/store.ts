import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { AuditEvent, DataMode, Snapshot, TranslationProposal } from "@/lib/hub/domain/types";
import { DEFAULT_HUB_STACK, type HubStackId } from "@/lib/hub/stacks";

export interface HistoryPoint {
  at: string;
  coverage: number | null;
  health: number | null;
  open: number;
}

export interface StoreData {
  snapshot?: Snapshot;
  /** One point per completed live scan (real trend; never fabricated). */
  history?: HistoryPoint[];
  proposals: Record<string, TranslationProposal>;
  audit: AuditEvent[];
}

const DIR = path.join(process.cwd(), ".hub-data");
const g = globalThis as unknown as { __hubDocs?: Map<string, unknown> };
const cache = () => (g.__hubDocs ??= new Map());

function fileRead<T>(key: string): T | null {
  const hit = cache().get(key);
  if (hit !== undefined) return hit as T;
  try {
    const value = JSON.parse(fs.readFileSync(path.join(DIR, `${key}.json`), "utf8")) as T;
    cache().set(key, value);
    return value;
  } catch {
    return null;
  }
}

function fileWrite(key: string, value: unknown) {
  cache().set(key, value);
  try {
    fs.mkdirSync(DIR, { recursive: true });
    const file = path.join(DIR, `${key}.json`);
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch {
    // Fallback to in-memory cache if filesystem is read-only.
  }
}

/** Read a JSON document, or null when it does not exist yet. */
export async function readDoc<T>(key: string): Promise<T | null> {
  return fileRead<T>(key);
}

/** Overwrite a JSON document (last write wins). */
export async function writeDoc(key: string, value: unknown): Promise<void> {
  fileWrite(key, value);
}

/** Read-modify-write helper. */
export async function updateDoc<D, T>(key: string, empty: () => D, fn: (d: D) => T): Promise<T> {
  const d = fileRead<D>(key) ?? empty();
  const out = fn(d);
  fileWrite(key, d);
  return out;
}

export function storeKey(mode: DataMode, stackId: HubStackId = DEFAULT_HUB_STACK): string {
  return mode === "demo" ? "demo" : `live-${stackId}`;
}

const emptyData = (): StoreData => ({ proposals: {}, audit: [] });

export const store = {
  read: async (mode: DataMode, stackId: HubStackId = DEFAULT_HUB_STACK): Promise<StoreData> => ({
    ...emptyData(),
    ...(await readDoc<Partial<StoreData>>(storeKey(mode, stackId))),
  }),
  update<T>(mode: DataMode, fn: (d: StoreData) => T, stackId: HubStackId = DEFAULT_HUB_STACK): Promise<T> {
    return updateDoc<StoreData, T>(storeKey(mode, stackId), emptyData, (d) => {
      d.proposals ??= {};
      d.audit ??= [];
      return fn(d);
    });
  },
  reset(mode: DataMode, what: "all" | "review" = "all", stackId: HubStackId = DEFAULT_HUB_STACK): Promise<void> {
    return store.update(
      mode,
      (d) => {
        d.proposals = {};
        d.audit = [];
        if (what === "all") d.snapshot = undefined;
      },
      stackId,
    );
  },
};
