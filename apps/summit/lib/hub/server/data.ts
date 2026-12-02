import "server-only";
import { cookies } from "next/headers";
import { createDemoAdapter } from "@/lib/hub/adapters/demo-adapter";
import { DEMO_CRITICAL_LOCALES } from "@/lib/hub/demo/fixtures";
import type { DataMode, Snapshot } from "@/lib/hub/domain/types";
import { buildView, type View } from "@/lib/hub/scan/view";
import { buildSeoView, type SeoView } from "@/lib/hub/scan/seo-view";
import { runScan } from "@/lib/hub/scan/scan";
import { resolveHubCmaAuth } from "@/lib/hub/security/csdx-auth";
import { getEnv, resolveCmaBase } from "@/lib/hub/security/env";
import { DEFAULT_HUB_STACK, getHubStack, isHubStackId, type HubStackId } from "@/lib/hub/stacks";
import { readDoc, store, writeDoc, type StoreData } from "@/lib/hub/store/store";

export const MODE_COOKIE = "hub_mode";
export const STACK_COOKIE = "hub_stack";
const PREFS_DOC_KEY = "hub-prefs";
export const DEMO_PROVENANCE = "DEMO · Sample fixtures";
export const LIVE_PROVENANCE = "LIVE · Contentstack";

export interface HubPrefs {
  mode?: DataMode;
  stack?: HubStackId;
  updatedAt?: string;
}

export async function saveHubPrefs(next: { mode: DataMode; stack?: HubStackId }): Promise<HubPrefs> {
  const prev = (await readDoc<HubPrefs>(PREFS_DOC_KEY)) ?? {};
  const merged: HubPrefs = {
    mode: next.mode,
    stack: next.stack ?? prev.stack ?? DEFAULT_HUB_STACK,
    updatedAt: new Date().toISOString(),
  };
  await writeDoc(PREFS_DOC_KEY, merged);
  return merged;
}

export function liveProvenanceFor(stackId: HubStackId): string {
  return `LIVE · ${getHubStack(stackId).label}`;
}

export function liveConfigured(stackId: HubStackId = DEFAULT_HUB_STACK): boolean {
  const env = getEnv();
  return Boolean(resolveHubCmaAuth(stackId)) && "base" in resolveCmaBase(env, stackId);
}

export async function resolveStack(): Promise<HubStackId> {
  const prefs = await readDoc<HubPrefs>(PREFS_DOC_KEY);
  if (isHubStackId(prefs?.stack)) return prefs.stack;
  const c = (await cookies()).get(STACK_COOKIE)?.value;
  return isHubStackId(c) ? c : DEFAULT_HUB_STACK;
}

export async function resolveMode(stackId?: HubStackId): Promise<DataMode> {
  const s = stackId ?? (await resolveStack());
  const prefs = await readDoc<HubPrefs>(PREFS_DOC_KEY);
  if (prefs?.mode === "demo" || prefs?.mode === "live") return prefs.mode;
  const c = (await cookies()).get(MODE_COOKIE)?.value;
  if (c === "demo") return "demo";
  if (c === "live") return "live";
  const hasSavedLive = Boolean((await store.read("live", s)).snapshot);
  if (hasSavedLive || (getEnv().DATA_MODE === "live" && liveConfigured(s))) return "live";
  return "demo";
}

const g = globalThis as unknown as { __demoSnapshot?: Promise<Snapshot> };

export function getDemoSnapshot(): Promise<Snapshot> {
  g.__demoSnapshot ??= runScan(createDemoAdapter(), {
    baselines: new Map(),
    maxEntriesPerType: 1000,
    concurrency: 8,
    criticalLocales: DEMO_CRITICAL_LOCALES,
    provenance: DEMO_PROVENANCE,
    now: () => new Date(),
  });
  return g.__demoSnapshot;
}

/** Baselines recorded when a reviewer approved a proposal: unit key -> approved source fingerprint. */
export function approvedBaselines(data: StoreData): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of Object.values(data.proposals)) {
    if (["approved", "write_pending", "written"].includes(p.status)) out.set(p.unitKey, p.sourceFingerprint);
  }
  return out;
}

export async function getView(mode: DataMode, data?: StoreData, stackId: HubStackId = DEFAULT_HUB_STACK): Promise<View | null> {
  data ??= await store.read(mode, stackId);
  const snapshot = mode === "demo" ? await getDemoSnapshot() : data.snapshot;
  if (!snapshot) return null;
  return buildView(snapshot, Object.values(data.proposals), new Date());
}

export async function getSeoView(mode: DataMode, stackId: HubStackId = DEFAULT_HUB_STACK): Promise<SeoView | null> {
  const data = await store.read(mode, stackId);
  const snapshot = mode === "demo" ? await getDemoSnapshot() : data.snapshot;
  if (!snapshot) return null;
  return buildSeoView(snapshot, Object.values(data.proposals), new Date());
}

export async function getSnapshot(mode: DataMode, stackId: HubStackId = DEFAULT_HUB_STACK): Promise<Snapshot | null> {
  return mode === "demo" ? getDemoSnapshot() : (await store.read("live", stackId)).snapshot ?? null;
}
