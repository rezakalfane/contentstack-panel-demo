import "server-only";
import { after } from "next/server";
import { CmaClient } from "@/lib/hub/adapters/cma-client";
import { createLiveAdapter } from "@/lib/hub/adapters/live-adapter";
import type { ScanProgress } from "@/lib/hub/domain/types";
import { runScan, errMsg } from "@/lib/hub/scan/scan";
import { buildView } from "@/lib/hub/scan/view";
import { resolveHubCmaAuth } from "@/lib/hub/security/csdx-auth";
import { criticalLocales, getEnv, resolveCmaBase } from "@/lib/hub/security/env";
import { DEFAULT_HUB_STACK, getHubStack, type HubStackId } from "@/lib/hub/stacks";
import { readDoc, store, writeDoc } from "@/lib/hub/store/store";
import { ScanAbortedError } from "@/lib/hub/utils/pool";
import { approvedBaselines, liveProvenanceFor } from "./data";

const progressKey = (stackId: HubStackId) => `scan-progress-${stackId}`;
const cancelKey = (stackId: HubStackId) => `scan-cancel-${stackId}`;
const FLUSH_MS = 1000;
const STALE_MS = 6 * 60_000;

const idle = (): ScanProgress => ({ state: "idle", phase: "Idle", done: 0, total: 0, errors: [] });

const isLive = (p: ScanProgress | null): boolean =>
  p?.state === "running" && Date.now() - Date.parse(p.startedAt ?? "") < STALE_MS;

export async function getProgress(stackId: HubStackId = DEFAULT_HUB_STACK): Promise<ScanProgress> {
  const p = await readDoc<ScanProgress>(progressKey(stackId));
  if (!p) return idle();
  if (p.state === "running" && !isLive(p)) {
    return { ...p, state: "failed", phase: "Failed", message: "The scan stopped without finishing. Run it again." };
  }
  return p;
}

export function makeLiveClient(stackId: HubStackId = DEFAULT_HUB_STACK, tokenOverride?: string): { client: CmaClient; region: string; stackName: string } | { error: string } {
  const env = getEnv();
  const stack = getHubStack(stackId);
  const base = resolveCmaBase(env, stackId);
  if ("error" in base) return { error: base.error };

  if (tokenOverride) {
    return {
      client: new CmaClient({ base: base.base, apiKey: stack.apiKey, token: tokenOverride, authHeader: "authorization", branch: stack.branch }),
      region: base.region,
      stackName: stack.stackName,
    };
  }

  const auth = resolveHubCmaAuth(stackId);
  if (!auth) {
    return { error: "No active Contentstack CLI session (`csdx auth:login`) or CMA token found on this server." };
  }
  return {
    client: new CmaClient({
      base: base.base,
      apiKey: stack.apiKey,
      token: auth.token,
      authHeader: auth.headerName,
      branch: stack.branch,
    }),
    region: base.region,
    stackName: stack.stackName,
  };
}

export async function startLiveScan(stackId: HubStackId = DEFAULT_HUB_STACK): Promise<{ started: true; progress: ScanProgress } | { started: false; reason: string }> {
  const pKey = progressKey(stackId);
  const cKey = cancelKey(stackId);
  if (isLive(await readDoc<ScanProgress>(pKey))) return { started: false, reason: "A scan is already running for this stack" };
  const made = makeLiveClient(stackId);
  if ("error" in made) return { started: false, reason: made.error };
  const env = getEnv();
  const stack = getHubStack(stackId);
  const controller = new AbortController();
  let progress: ScanProgress = { state: "running", phase: `Starting ${stack.label} scan`, done: 0, total: 0, startedAt: new Date().toISOString(), errors: [] };
  await writeDoc(cKey, { requested: false });
  await writeDoc(pKey, progress);
  const baselines = approvedBaselines(await store.read("live", stackId));

  const adapter = createLiveAdapter({
    client: made.client,
    region: made.region,
    stackName: stack.stackName,
    branch: stack.branch,
    masterLocale: env.CONTENTSTACK_MASTER_LOCALE,
    environment: stack.environment || env.CONTENTSTACK_ENVIRONMENT,
  });

  let flushing: Promise<void> = Promise.resolve();
  const flush = () => {
    flushing = flushing.then(async () => {
      if (progress.state !== "running") return;
      await writeDoc(pKey, progress).catch(() => undefined);
      const c = await readDoc<{ requested: boolean }>(cKey).catch(() => null);
      if (c?.requested) controller.abort();
    });
  };
  const timer = setInterval(flush, FLUSH_MS);

  after(async () => {
    try {
      const snapshot = await runScan(adapter, {
        signal: controller.signal,
        onProgress: (p) => {
          progress = { ...p };
        },
        baselines,
        maxEntriesPerType: env.SCAN_MAX_ENTRIES_PER_TYPE,
        concurrency: 3,
        criticalLocales: criticalLocales(env, ["en-us", "fr-fr", "de-de"]),
        provenance: liveProvenanceFor(stackId),
      });
      const kpis = buildView(snapshot, [], new Date()).kpis;
      await store.update(
        "live",
        (d) => {
          d.snapshot = snapshot;
          d.history = [...(d.history ?? []), { at: snapshot.completedAt, coverage: kpis.overall.percent, health: kpis.health, open: kpis.openIssues }].slice(-30);
        },
        stackId,
      );
      progress = {
        ...progress,
        state: snapshot.status === "complete" ? "complete" : "partial",
        phase: "Done",
        percent: 100,
        finishedAt: snapshot.completedAt,
        errors: snapshot.errors,
        message: `${made.client.callCount} Contentstack API calls (${stack.stackName})`,
      };
    } catch (err) {
      progress = {
        ...progress,
        state: err instanceof ScanAbortedError ? "cancelled" : "failed",
        phase: err instanceof ScanAbortedError ? "Cancelled — previous snapshot kept" : "Failed",
        finishedAt: new Date().toISOString(),
        message: errMsg(err),
      };
    } finally {
      clearInterval(timer);
      await flushing;
      await writeDoc(pKey, progress);
    }
  });
  return { started: true, progress };
}

export async function cancelLiveScan(stackId: HubStackId = DEFAULT_HUB_STACK): Promise<boolean> {
  if (!isLive(await readDoc<ScanProgress>(progressKey(stackId)))) return false;
  await writeDoc(cancelKey(stackId), { requested: true });
  return true;
}
