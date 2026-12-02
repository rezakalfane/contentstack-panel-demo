import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { SolutionInput } from "./blueprint";

export type ProvisionStatus = "idle" | "generating" | "provisioning" | "completed" | "failed";

export interface ProvisionJob {
  stack: string;
  brand: string;
  industry: string;
  status: ProvisionStatus;
  progress: number; // 0..100
  step: string;
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
  pid?: number;
  error?: string;
  logs: string[];
  storefrontUrl?: string;
  verified?: boolean;
  generatedAt?: string;
}

const STACK_RE = /^sb-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RUNNABLE = new Set(["fashion", "outdoor", "electronics", "beauty", "home", "food"]);
const MAX_LOGS = 80;
const STACK_CREATE_COOLDOWN_MS = 65_000;

// Serialize Contentstack stack provisioning across concurrent jobs so we respect the 1 stack / minute org limit.
let provisionLock: Promise<void> = Promise.resolve();
let lastStackCreateAt = 0;
const activeStacks = new Set<string>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitWithCountdown(job: ProvisionJob, totalMs: number, reason: string): Promise<void> {
  const end = Date.now() + totalMs;
  while (Date.now() < end) {
    const rem = Math.max(1, Math.ceil((end - Date.now()) / 1000));
    job.step = `${reason} (${rem}s)…`;
    job.updatedAt = new Date().toISOString();
    writeJob(job);
    await sleep(Math.min(1000, end - Date.now()));
  }
}

async function withProvisionSlot<T>(job: ProvisionJob, fn: () => Promise<T>): Promise<T> {
  const prev = provisionLock;
  let release!: () => void;
  provisionLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  job.step = "Queued for Contentstack provisioning slot…";
  job.updatedAt = new Date().toISOString();
  writeJob(job);
  await prev;
  try {
    const sinceLast = Date.now() - lastStackCreateAt;
    if (lastStackCreateAt > 0 && sinceLast < STACK_CREATE_COOLDOWN_MS) {
      const waitMs = STACK_CREATE_COOLDOWN_MS - sinceLast;
      job.logs.push(`Rate-limit guard: waiting ${Math.ceil(waitMs / 1000)}s (Contentstack allows 1 stack creation/min)…`);
      await waitWithCountdown(job, waitMs, "Waiting for Contentstack 1-stack/min limit");
    }
    return await fn();
  } finally {
    release();
  }
}

function repoRoot(): string {
  return path.resolve(process.cwd(), "..");
}

function runsDir(): string {
  return path.join(repoRoot(), "contentstack", "solution", "runs");
}

function jobsDir(): string {
  return path.join(runsDir(), "_jobs");
}

function scenariosDir(): string {
  return path.join(runsDir(), "_scenarios");
}

function retryDir(): string {
  return path.join(runsDir(), "_retry");
}

function processRetryTriggers(): void {
  if (!fs.existsSync(retryDir())) return;
  for (const file of fs.readdirSync(retryDir())) {
    if (!file.endsWith(".json")) continue;
    const p = path.join(retryDir(), file);
    const req = readJsonSafe<{ stack?: string; brandName?: string; industry?: string; regenerate?: boolean }>(p);
    try { fs.unlinkSync(p); } catch { /* ignore */ }
    if (!req?.stack || !STACK_RE.test(req.stack)) continue;
    const scenario = readJsonSafe<SolutionInput>(path.join(scenariosDir(), `${req.stack}.json`));
    if (!scenario || !req.brandName || !req.industry) continue;
    startProvisionJob({
      input: scenario,
      brandName: req.brandName,
      stack: req.stack,
      industry: req.industry,
      regenerate: Boolean(req.regenerate),
    });
  }
}

export function storefrontBaseUrl(): string {
  return process.env.NEXT_PUBLIC_SOLUTIONS_URL ?? "http://localhost:3004";
}

export function canProvision(): boolean {
  const root = repoRoot();
  return (
    fs.existsSync(path.join(root, "contentstack", "solution", "real_run.py")) &&
    fs.existsSync(path.join(root, "contentstack", "provision", "with-session.mjs"))
  );
}

function isPidAlive(pid: number | undefined): boolean {
  if (!pid || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function readJsonSafe<T>(p: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as T;
  } catch {
    return null;
  }
}

function writeJob(job: ProvisionJob): void {
  fs.mkdirSync(jobsDir(), { recursive: true });
  const target = path.join(jobsDir(), `${job.stack}.json`);
  const tmp = `${target}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(job, null, 2), "utf8");
  fs.renameSync(tmp, target);
}

function readStackState(stack: string): { generated_at?: string; completed_at?: string; verified?: boolean; api_key?: string } | null {
  return readJsonSafe(path.join(runsDir(), stack, "state.json"));
}

function hasSiteJson(stack: string): boolean {
  return fs.existsSync(path.join(runsDir(), stack, "site.json"));
}

export function clearProvisionJobs(): Record<string, ProvisionJob> {
  if (fs.existsSync(jobsDir())) {
    for (const file of fs.readdirSync(jobsDir())) {
      if (!file.endsWith(".json")) continue;
      const p = path.join(jobsDir(), file);
      const job = readJsonSafe<ProvisionJob>(p);
      if (job && (job.status === "generating" || job.status === "provisioning") && (activeStacks.has(job.stack) || isPidAlive(job.pid))) {
        continue; // never remove an actively running job
      }
      try { fs.unlinkSync(p); } catch { /* ignore */ }
    }
  }
  return listProvisionJobs();
}

export function listProvisionJobs(): Record<string, ProvisionJob> {
  processRetryTriggers();
  const out: Record<string, ProvisionJob> = {};
  const base = storefrontBaseUrl();

  // 1. Load persisted job records
  if (fs.existsSync(jobsDir())) {
    for (const file of fs.readdirSync(jobsDir())) {
      if (!file.endsWith(".json")) continue;
      const job = readJsonSafe<ProvisionJob>(path.join(jobsDir(), file));
      if (!job || !STACK_RE.test(job.stack)) continue;
      // If a running job's process died (e.g. server restart), mark it cleanly
      if ((job.status === "generating" || job.status === "provisioning") && !activeStacks.has(job.stack) && !isPidAlive(job.pid)) {
        const st = readStackState(job.stack);
        if (st?.completed_at && hasSiteJson(job.stack)) {
          job.status = "completed";
          job.progress = 100;
          job.step = "Provisioned & verified";
          job.completedAt = st.completed_at;
          job.verified = !!st.verified;
          job.storefrontUrl = `${base}/${job.stack}`;
        } else {
          job.status = "failed";
          job.step = "Interrupted";
          job.error = job.error || "Background process stopped before completion. You can safely re-run (idempotent).";
        }
        writeJob(job);
      }
      out[job.stack] = job;
    }
  }

  // 2. Also surface any stacks already provisioned via CLI (runs/sb-*/site.json)
  if (fs.existsSync(runsDir())) {
    for (const entry of fs.readdirSync(runsDir())) {
      if (!STACK_RE.test(entry) || out[entry]) continue;
      const st = readStackState(entry);
      const site = readJsonSafe<{ brand?: string; industry?: string }>(path.join(runsDir(), entry, "site.json"));
      if (site || st?.completed_at || st?.generated_at) {
        const done = Boolean(site && st?.completed_at);
        out[entry] = {
          stack: entry,
          brand: site?.brand || entry,
          industry: site?.industry || "",
          status: done ? "completed" : "idle",
          progress: done ? 100 : st?.generated_at ? 45 : 0,
          step: done ? "Live in Contentstack" : st?.generated_at ? "AI content generated (ready to provision)" : "Idle",
          startedAt: st?.generated_at || st?.completed_at || new Date().toISOString(),
          updatedAt: st?.completed_at || st?.generated_at || new Date().toISOString(),
          completedAt: st?.completed_at,
          logs: [],
          storefrontUrl: site ? `${base}/${entry}` : undefined,
          verified: st?.verified,
          generatedAt: st?.generated_at,
        };
      }
    }
  }

  return out;
}

function updateProgressFromLine(job: ProvisionJob, line: string): void {
  const low = line.toLowerCase().trim();
  if (!low) return;
  if (job.status === "generating") {
    if (low.includes("generating") || low.includes("rewriting")) {
      job.progress = Math.max(job.progress, 20);
      job.step = "Generating localized content (gpt-6-luna)…";
    } else if (low.includes("translating") || low.includes("locale")) {
      job.progress = Math.max(job.progress, 32);
      job.step = "Translating entries into target locales…";
    } else if (low.includes("validat") || low.includes("saved")) {
      job.progress = Math.max(job.progress, 44);
      job.step = "Validating generated fixtures…";
    }
  } else if (job.status === "provisioning") {
    if (low.includes("stack ") && low.includes("create")) {
      job.progress = Math.max(job.progress, 55);
      job.step = `Creating stack ${job.stack}…`;
    } else if (low.includes("stack guard: ok")) {
      job.progress = Math.max(job.progress, 60);
      job.step = "Stack verified — configuring locales…";
    } else if (low === "locales") {
      job.progress = Math.max(job.progress, 64);
      job.step = "Creating locales…";
    } else if (low === "environments") {
      job.progress = Math.max(job.progress, 68);
      job.step = "Configuring preview (:3004) & production environments…";
    } else if (low === "live preview") {
      job.progress = Math.max(job.progress, 70);
      job.step = "Enabling Live Preview & Visual Experience…";
    } else if (low === "tokens") {
      job.progress = Math.max(job.progress, 72);
      job.step = "Issuing delivery & preview tokens…";
    } else if (low === "assets") {
      job.progress = Math.max(job.progress, 75);
      job.step = "Uploading HD assets to Contentstack Space…";
    } else if (low === "taxonomies") {
      job.progress = Math.max(job.progress, 76);
      job.step = "Creating taxonomies…";
    } else if (low === "global fields") {
      job.progress = Math.max(job.progress, 80);
      job.step = "Creating global fields…";
    } else if (low === "content types") {
      job.progress = Math.max(job.progress, 85);
      job.step = "Creating content types…";
    } else if (low === "entries") {
      job.progress = Math.max(job.progress, 90);
      job.step = "Seeding & publishing entries to preview…";
    } else if (low.startsWith("done")) {
      job.progress = 98;
      job.step = "Finalizing storefront config…";
    }
  }
}

function runCommand(cmd: string, args: string[], job: ProvisionJob): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: repoRoot(),
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    job.pid = child.pid;
    job.updatedAt = new Date().toISOString();
    writeJob(job);

    let buf = "";
    const handleChunk = (chunk: Buffer) => {
      buf += chunk.toString("utf8");
      const parts = buf.split(/\r?\n/);
      buf = parts.pop() ?? "";
      let dirty = false;
      for (const rawLine of parts) {
        const line = rawLine.trimEnd();
        if (!line) continue;
        job.logs.push(line);
        if (job.logs.length > MAX_LOGS) job.logs = job.logs.slice(-MAX_LOGS);
        updateProgressFromLine(job, line);
        dirty = true;
      }
      if (dirty) {
        job.updatedAt = new Date().toISOString();
        writeJob(job);
      }
    };

    child.stdout.on("data", handleChunk);
    child.stderr.on("data", handleChunk);
    child.on("error", (err) => {
      job.logs.push(`Process error: ${err.message}`);
      job.updatedAt = new Date().toISOString();
      writeJob(job);
      resolve(1);
    });
    child.on("close", (code) => {
      if (buf.trim()) {
        job.logs.push(buf.trim());
        if (job.logs.length > MAX_LOGS) job.logs = job.logs.slice(-MAX_LOGS);
        updateProgressFromLine(job, buf.trim());
        job.updatedAt = new Date().toISOString();
        writeJob(job);
      }
      resolve(code ?? 1);
    });
  });
}

export function startProvisionJob(params: {
  input: SolutionInput;
  brandName: string;
  stack: string;
  industry: string;
  regenerate?: boolean;
}): { ok: true; job: ProvisionJob } | { ok: false; error: string; status: number } {
  if (!canProvision()) {
    return { ok: false, error: "Provisioning is only available in local mode (CLI runner not found).", status: 403 };
  }
  const { input, brandName, stack, industry, regenerate } = params;
  if (!STACK_RE.test(stack)) {
    return { ok: false, error: `Invalid stack name "${stack}". Only sb-* stacks are permitted.`, status: 400 };
  }
  if (!RUNNABLE.has(industry)) {
    return { ok: false, error: `Industry "${industry}" is blueprint-only. Runnable models: fashion, outdoor, electronics.`, status: 400 };
  }

  const existing = listProvisionJobs()[stack];
  if (existing && (existing.status === "generating" || existing.status === "provisioning") && (activeStacks.has(stack) || isPidAlive(existing.pid))) {
    return { ok: true, job: existing };
  }
  activeStacks.add(stack);

  fs.mkdirSync(scenariosDir(), { recursive: true });
  const scenarioPath = path.join(scenariosDir(), `${stack}.json`);
  fs.writeFileSync(scenarioPath, JSON.stringify(input, null, 2), "utf8");

  const prevState = readStackState(stack);
  const needsGenerate = Boolean(regenerate || !prevState?.generated_at);
  const now = new Date().toISOString();
  const job: ProvisionJob = {
    stack,
    brand: brandName,
    industry,
    status: needsGenerate ? "generating" : "provisioning",
    progress: needsGenerate ? 8 : 50,
    step: needsGenerate ? "Starting AI content generation (gpt-6-luna)…" : "Connecting to Contentstack EU session…",
    startedAt: now,
    updatedAt: now,
    logs: [
      `Scenario saved → contentstack/solution/runs/_scenarios/${stack}.json`,
      needsGenerate ? "Step 1/2: Generating localized brand content via gpt-6-luna…" : "Step 1/2: Reusing previously generated fixtures…",
    ],
    generatedAt: prevState?.generated_at,
  };
  writeJob(job);

  // Fire-and-forget async pipeline (survives client navigation)
  void (async () => {
    try {
      if (needsGenerate) {
        const genCode = await runCommand(
          "python3",
          ["-u", "contentstack/solution/real_run.py", "--scenario", scenarioPath, "--brand", brandName, "--generate"],
          job,
        );
        if (genCode !== 0) {
          job.status = "failed";
          job.completedAt = new Date().toISOString();
          job.updatedAt = job.completedAt;
          job.step = "AI content generation failed";
          job.error = job.logs.slice(-3).join(" · ") || `real_run.py --generate exited with code ${genCode}`;
          writeJob(job);
          return;
        }
        job.generatedAt = new Date().toISOString();
        job.progress = 48;
        job.logs.push("Step 2/2: Provisioning stack, models, entries & preview publish on Contentstack…");
      }

      job.status = "provisioning";
      job.progress = Math.max(job.progress, 50);
      job.updatedAt = new Date().toISOString();
      writeJob(job);

      const runCode = await withProvisionSlot(job, async () => {
        const runArgs = [
          "contentstack/provision/with-session.mjs",
          "python3",
          "-u",
          "contentstack/solution/real_run.py",
          "--scenario",
          scenarioPath,
          "--brand",
          brandName,
          "--run",
          "--confirm-stack",
          stack,
        ];
        for (let attempt = 1; attempt <= 2; attempt++) {
          job.step = attempt === 1 ? "Authenticating & running preflight…" : "Retrying stack creation after rate limit…";
          job.updatedAt = new Date().toISOString();
          writeJob(job);
          const beforeLogs = job.logs.length;
          const code = await runCommand("node", runArgs, job);
          const recent = job.logs.slice(beforeLogs).join("\n");
          if (recent.includes(`stack ${stack}: create`) && code === 0) {
            lastStackCreateAt = Date.now();
          }
          if (code === 0) return 0;
          const isRateLimited = /429|stack creation limit for the minute/i.test(recent);
          if (isRateLimited && attempt === 1) {
            lastStackCreateAt = Date.now();
            job.logs.push("Contentstack 429 rate limit hit — auto-waiting 65s before retrying…");
            await waitWithCountdown(job, STACK_CREATE_COOLDOWN_MS, "Rate limited (429) — retrying in");
            continue;
          }
          return code;
        }
        return 1;
      });

      const doneAt = new Date().toISOString();
      if (runCode !== 0) {
        job.status = "failed";
        job.completedAt = doneAt;
        job.updatedAt = doneAt;
        job.step = "Provisioning failed";
        job.error = job.logs.slice(-3).join(" · ") || `real_run.py --run exited with code ${runCode}`;
        writeJob(job);
        return;
      }

      const finalState = readStackState(stack);
      job.status = "completed";
      job.progress = 100;
      job.step = "Live in Contentstack & Storefront ready";
      job.completedAt = doneAt;
      job.updatedAt = doneAt;
      job.verified = finalState?.verified ?? true;
      job.storefrontUrl = `${storefrontBaseUrl()}/${stack}`;
      job.pid = undefined;
      writeJob(job);
    } catch (err) {
      const doneAt = new Date().toISOString();
      job.status = "failed";
      job.completedAt = doneAt;
      job.updatedAt = doneAt;
      job.step = "Unexpected error";
      job.error = err instanceof Error ? err.message : String(err);
      job.pid = undefined;
      writeJob(job);
    } finally {
      activeStacks.delete(stack);
    }
  })();

  return { ok: true, job };
}
