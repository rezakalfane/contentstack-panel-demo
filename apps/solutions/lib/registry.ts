// The stacks this storefront can show. Server only: it reads delivery tokens.
//   1. STOREFRONT_SITES (JSON array): the deployment path, tokens included, set as a sensitive environment variable.
//   2. Local: contentstack/solution/runs/<stack>/site.json (written by the real run, no secrets) + contentstack/.credentials/<stack>.env (tokens).
// A stack without a delivery token is listed but cannot be opened.
import fs from "node:fs";
import path from "node:path";

export type Site = {
  stack: string; brand: string; client: string; industry: string;
  apiKey: string; token: string; previewToken?: string; environment: string; master: string; locales: string[];
  demo?: boolean; // one of the three demo brand stacks, shown read-only (hand-written content, not a Solution Builder run)
};

const STACK_RE = /^sb-[a-z0-9]+(?:-[a-z0-9]+)*$/;
// The only three non-sb names accepted, and only with demo: true (read-only demo brand stacks).
const DEMO_STACKS = new Set(["summit-experience", "maison-experience", "volt-experience"]);
const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/** Validates one raw record; returns undefined when it is not usable (wrong name, no key, no languages). */
export function toSite(raw: any, token?: string): Site | undefined {
  if (!raw || !isStr(raw.stack) || !isStr(raw.apiKey)) return undefined;
  const demo = raw.demo === true && DEMO_STACKS.has(raw.stack);
  if (!demo && !STACK_RE.test(raw.stack)) return undefined;
  const locales: string[] = Array.isArray(raw.locales) ? raw.locales.filter(isStr) : [];
  if (!locales.length) return undefined;
  const master = isStr(raw.master) && locales.includes(raw.master) ? raw.master : locales[0];
  return {
    stack: raw.stack, brand: isStr(raw.brand) ? raw.brand : raw.stack, client: isStr(raw.client) ? raw.client : "", industry: isStr(raw.industry) ? raw.industry : "other",
    apiKey: raw.apiKey, token: token ?? (isStr(raw.token) ? raw.token : ""), previewToken: isStr(raw.previewToken) ? raw.previewToken : undefined,
    environment: isStr(raw.environment) ? raw.environment : "preview", master, locales: [master, ...locales.filter((l) => l !== master)],
    ...(demo ? { demo: true } : {}),
  };
}

export function parseEnvSites(json: string | undefined): Site[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    return (Array.isArray(arr) ? arr : []).map((r) => toSite(r)).filter((s): s is Site => !!s);
  } catch {
    return [];
  }
}

const readEnvFile = (p: string): Record<string, string> => {
  try {
    return Object.fromEntries(fs.readFileSync(p, "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
  } catch {
    return {};
  }
};

export function scanLocal(root: string): Site[] {
  const runs = path.join(root, "contentstack", "solution", "runs");
  let dirs: string[] = [];
  try { dirs = fs.readdirSync(runs); } catch { return []; }
  const out: Site[] = [];
  for (const d of dirs.sort()) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(runs, d, "site.json"), "utf8"));
      const creds = readEnvFile(path.join(root, "contentstack", ".credentials", `${raw.stack}.env`));
      const s = toSite({ ...raw, previewToken: creds.CONTENTSTACK_PREVIEW_TOKEN }, creds.CONTENTSTACK_DELIVERY_TOKEN);
      if (s && (!creds.CONTENTSTACK_API_KEY || creds.CONTENTSTACK_API_KEY === s.apiKey)) out.push(s);
    } catch { /* a run folder without site.json is not a site yet */ }
  }
  return out;
}

// The three demo brand stacks, read-only, only when STOREFRONT_INCLUDE_DEMO=true (local use). Their delivery tokens come from the brand apps' own
// .env.local files. A host gets them through STOREFRONT_SITES (export_sites.py --include-demo), where only these three exact names are accepted with demo: true; this storefront only ever reads.
const DEMO = [
  { dir: "summit", brand: "SUMMIT", industry: "outdoor" },
  { dir: "maison", brand: "MAISON", industry: "fashion" },
  { dir: "volt", brand: "VOLT", industry: "electronics" },
] as const;

export function scanDemo(root: string): Site[] {
  const out: Site[] = [];
  for (const d of DEMO) {
    const env = readEnvFile(path.join(root, "apps", d.dir, ".env.local"));
    if (env.CONTENTSTACK_REGION !== "eu" || !env.CONTENTSTACK_API_KEY || !env.CONTENTSTACK_DELIVERY_TOKEN) continue;
    out.push({ stack: `${d.dir}-experience`, brand: d.brand, client: "Demo stack (read-only)", industry: d.industry, apiKey: env.CONTENTSTACK_API_KEY, token: env.CONTENTSTACK_DELIVERY_TOKEN,
      environment: env.CONTENTSTACK_ENVIRONMENT || "preview", master: "en-us", locales: ["en-us", "fr-fr", "de-de"], demo: true });
  }
  return out;
}

export function loadSites(env: Record<string, string | undefined> = process.env, cwd = process.cwd()): Site[] {
  const root = env.STOREFRONT_REPO_ROOT ?? path.resolve(cwd, "..", "..");
  const merged = new Map<string, Site>();
  const demo = env.STOREFRONT_INCLUDE_DEMO === "true" ? scanDemo(root) : [];
  for (const s of [...scanLocal(root), ...demo, ...parseEnvSites(env.STOREFRONT_SITES)]) merged.set(s.stack, s);
  return [...merged.values()];
}

export const getSiteConfig = (stack: string): Site | undefined => loadSites().find((s) => s.stack === stack);
