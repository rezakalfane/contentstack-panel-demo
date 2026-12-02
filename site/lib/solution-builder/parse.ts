// "Describe your client" -> form changes. Deterministic rules (no AI, no network), so it works on any deployment and is testable.
// It understands a full brief ("a fashion retailer with 3 brands and 3 locales, en, fr, it ...") and edits ("also add German", "no agents", "go live").
import { ARCHETYPES, type ArchetypeId } from "./archetypes.ts";
import { DEFAULT_INPUT, PLAN, type SolutionInput } from "./blueprint.ts";
import { isLocaleCode, localeName, normalizeLocale } from "./locales.ts";

export interface Parsed { changes: Partial<SolutionInput>; notes: string[]; matched: boolean }

const NUM: Record<string, number> = { a: 1, one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const MAX_BRANDS = PLAN.stacks - PLAN.stacksUsed;

const LANG: Record<string, string> = { english: "en-us", french: "fr-fr", italian: "it-it", german: "de-de", spanish: "es-es", dutch: "nl-nl", portuguese: "pt-pt", swedish: "sv-se", polish: "pl-pl", arabic: "ar-ae", japanese: "ja-jp", danish: "da-dk", norwegian: "nb-no", finnish: "fi-fi", chinese: "zh-cn", korean: "ko-kr", turkish: "tr-tr", czech: "cs-cz", russian: "ru-ru", greek: "el-gr" };
const SHORT: Record<string, string> = { en: "en-us", fr: "fr-fr", it: "it-it", de: "de-de", es: "es-es", nl: "nl-nl", pt: "pt-pt", sv: "sv-se", pl: "pl-pl", ar: "ar-ae", ja: "ja-jp", da: "da-dk", nb: "nb-no", no: "nb-no", fi: "fi-fi", zh: "zh-cn", ko: "ko-kr", tr: "tr-tr", cs: "cs-cz", ru: "ru-ru", el: "el-gr" };

const INDUSTRY: [ArchetypeId, RegExp][] = [
  ["fashion", /\b(fashion|apparel|clothing|garments?|luxury|boutique|lifestyle)\b/],
  ["outdoor", /\b(outdoors?|hiking|camping|travel|adventure|mountain)\b/],
  ["electronics", /\b(electronics?|tech|computers?|pc|gaming|hardware|components?)\b/],
  ["beauty", /\b(beauty|cosmetics?|skincare|make-?up|fragrance|personal care)\b/],
  ["home", /\b(furniture|homeware|home goods|decor|interior)\b/],
  ["food", /\b(food|beverages?|grocery|restaurants?|coffee|wine|gourmet)\b/],
];

type FeatureKey = keyof SolutionInput["features"];
const CAPS: { key: FeatureKey; label: string; re: RegExp }[] = [
  { key: "personalize", label: "Personalize", re: /\bpersonali[sz](?:ation|e|ed)\b|\bsegments?\b/g },
  { key: "lytics", label: "Lytics", re: /\blytics\b|\bbehaviou?ral\b|\bcdp\b/g },
  { key: "agents", label: "Agent OS", re: /\bagents?\b|\bai drafting\b|\bai assistants?\b/g },
  { key: "brandKit", label: "Brand Kit", re: /\bbrand kit\b|\bbrand voice\b|\bvoice profiles?\b/g },
  { key: "dam", label: "Assets", re: /\bdam\b|\bassets?\b|\bimage library\b|\bmedia library\b/g },
  { key: "governance", label: "Workflow", re: /\bworkflows?\b|\bgovernance\b|\bapprovals?\b|\beditorial control\b/g },
];
const NEG = /(?:\bno|\bnot|\bwithout|\bskip|\bdrop|\bremove|\bdisable|\bexclude|don'?t need|\bno need for|turn off|switch off|\bminimal|\blittle)\s+(?:(?:much|any|the|a|of|extra|more)\s+){0,2}$/;

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function parseBrief(raw: string, current: SolutionInput): Parsed {
  const original = raw.trim().replace(/[’]/g, "'");
  const text = original.toLowerCase();
  const changes: Partial<SolutionInput> = {};
  const notes: string[] = [];
  if (!text) return { changes, notes, matched: false };

  // Client name: only when a proper name follows "client is / called / named" (not "a fashion retailer").
  const nm = original.match(/\b(?:client|customer|company|group|retailer)\s+(?:is|called|named)\s+(?:the\s+)?([A-Z][\w&'.-]*(?:\s+[A-Z][\w&'.-]*){0,3})/) ?? original.match(/\b(?:called|named)\s+([A-Z][\w&'.-]*(?:\s+[A-Z][\w&'.-]*){0,3})/);
  if (nm && nm[1].trim() !== current.client) { changes.client = nm[1].trim(); notes.push(`Client: ${changes.client}`); }

  // Industry (applies to all brands) and brand count.
  let industry: ArchetypeId | undefined;
  let best = Infinity;
  for (const [id, re] of INDUSTRY) { const m = re.exec(text); if (m && m.index < best) { best = m.index; industry = id; } }
  const bm = text.match(/\b(\d+|a|one|single|two|three|four|five|six)\s+(?:[a-z-]+\s+){0,2}(?:brands?|labels?|banners?|houses?|maisons?)\b/);
  let brands = current.brands;
  if (bm) {
    const n = Math.min(MAX_BRANDS, Math.max(1, NUM[bm[1]] ?? Number(bm[1])));
    if (Number(bm[1]) > MAX_BRANDS) notes.push(`Brands capped at ${MAX_BRANDS}: the trial has ${PLAN.stacks - PLAN.stacksUsed} free stacks`);
    if (n !== brands.length) {
      brands = Array.from({ length: n }, (_, i) => brands[i] ?? { name: `Brand ${i + 1}`, archetype: industry ?? brands[0]?.archetype ?? "outdoor" });
      notes.push(`Brands: ${n}`);
    }
  }
  if (industry) {
    // Names left over from the sample example (Alpina, Atelier Nord) do not fit a new industry: use neutral ones. A name the user typed is kept.
    const sample = new Set(DEFAULT_INPUT.brands.map((b) => b.name));
    const next = brands.map((b, i) => ({ name: sample.has(b.name) ? `Brand ${i + 1}` : b.name, archetype: industry! }));
    if (next.some((b, i) => b.archetype !== current.brands[i]?.archetype) || brands !== current.brands) notes.push(`Industry: ${ARCHETYPES[industry].label}${ARCHETYPES[industry].status === "proposed" ? " (proposed model)" : ""}`);
    brands = next;
  }
  if (brands !== current.brands && JSON.stringify(brands) !== JSON.stringify(current.brands)) changes.brands = brands;

  // Languages.
  type Hit = { code: string; index: number; verb: "add" | "remove" | "set" };
  const hits: Hit[] = [];
  const seen = new Set<string>();
  const push = (code: string, index: number) => {
    if (!isLocaleCode(code) || seen.has(code)) return;
    seen.add(code);
    const before = text.slice(Math.max(0, index - 16), index);
    hits.push({ code, index, verb: /(remove|drop|without|exclude|skip|no)\s+(?:the\s+)?$/.test(before) ? "remove" : /(add|also|plus|include)\s+(?:the\s+)?$/.test(before) ? "add" : "set" });
  };
  for (const m of text.matchAll(/\b([a-z]{2}-[a-z]{2})\b/g)) push(normalizeLocale(m[1]), m.index!);
  for (const m of text.matchAll(new RegExp(`\\b(${Object.keys(LANG).join("|")})\\b`, "g"))) push(LANG[m[1]], m.index!);
  for (const seg of text.matchAll(/\b(?:locales?|languages?|markets?|translations?|in)\s*[:,-]?\s*((?:[a-z]{2}\b\s*(?:,|\/|&|\band\b|\bor\b)?\s*){2,})/g)) {
    for (const t of seg[1].matchAll(/\b([a-z]{2})\b/g)) if (SHORT[t[1]] && t[1] !== "or") push(SHORT[t[1]], seg.index! + seg[0].indexOf(seg[1]) + t.index!);
  }
  hits.sort((a, b) => a.index - b.index);
  if (hits.length) {
    // A full list ("en, fr, it") sets the languages; a single language, or any add/remove verb, edits the current list. "only X" resets to X.
    const only = hits.length === 1 && new RegExp(`\\b(only|just)\\s+(?:in\\s+)?(?:${Object.keys(LANG).join("|")}|[a-z]{2}(?:-[a-z]{2})?)\\b|\\b(?:${Object.keys(LANG).join("|")})\\s+only\\b`).test(text);
    const incremental = !only && (hits.length < 2 || hits.some((h) => h.verb !== "set"));
    let master = current.masterLocale, others = [...current.locales];
    if (incremental) {
      for (const h of hits) {
        if (h.verb === "remove") others = others.filter((l) => l !== h.code);
        else if (h.code !== master && !others.includes(h.code)) others.push(h.code);
      }
    } else {
      master = hits[0].code; others = hits.slice(1).map((h) => h.code);
      const mm = text.match(/(?:master|primary|default|source)\s+(?:language|locale)\s*(?:is|:)?\s*([a-z]+(?:-[a-z]{2})?)/);
      const mcode = mm && (LANG[mm[1]] ?? SHORT[mm[1]] ?? (isLocaleCode(mm[1]) ? mm[1] : ""));
      if (mcode && isLocaleCode(mcode)) { others = [master, ...others].filter((l) => l !== mcode); master = mcode; }
    }
    others = others.filter((l) => l !== master);
    if (master !== current.masterLocale || JSON.stringify(others) !== JSON.stringify(current.locales)) {
      changes.masterLocale = master; changes.locales = others;
      notes.push(`Languages: ${[master, ...others].join(", ")} (master first)`);
    }
    const asked = text.match(/\b(\d+|two|three|four|five|six)\s+(?:locales?|languages?|markets?)\b/);
    const n = asked ? NUM[asked[1]] ?? Number(asked[1]) : 0;
    if (!incremental && n && n !== 1 + others.length) notes.push(`You said ${n} languages but I found ${1 + others.length}: add the rest under Languages`);
    if (!incremental && hits.some((h) => h.code === "en-us" && /\ben\b/.test(text) && !/en-us/.test(text))) notes.push("en means en-us here (the language run in this demo): pick en-gb under Languages if you need it");
  }

  // Capabilities.
  const features = { ...current.features };
  const touched: string[] = [];
  const set = (k: FeatureKey, v: boolean, why: string) => { if (features[k] !== v) { features[k] = v; touched.push(`${CAPS.find((c) => c.key === k)!.label} ${v ? "on" : "off"}${why ? ` (${why})` : ""}`); } };
  if (/\b(classic|traditional|no[- ]frills|plain)\b/.test(text)) { set("agents", false, "classic"); set("brandKit", false, "classic"); set("lytics", false, "classic"); set("personalize", false, "classic"); }
  if (/\b(strong|solid|robust|rich|powerful)\s+(?:headless\s+)?(?:cms|content)\b/.test(text)) { set("dam", true, "strong CMS"); set("governance", true, "strong CMS"); }
  for (const cap of CAPS) {
    for (const m of text.matchAll(cap.re)) {
      const neg = NEG.test(text.slice(Math.max(0, m.index! - 32), m.index!));
      set(cap.key, !neg, "");
    }
  }
  for (const m of text.matchAll(/\bai\b/g)) {
    const neg = NEG.test(text.slice(Math.max(0, m.index! - 32), m.index!)) || /without much $|not much $|little $/.test(text.slice(Math.max(0, m.index! - 14), m.index!));
    if (neg) { set("agents", false, "no AI"); set("brandKit", false, "no AI"); } else if (!/\bai needs\b/.test(text.slice(m.index!, m.index! + 10))) set("agents", true, "AI");
  }
  if (features.lytics && !features.personalize) set("personalize", true, "Lytics feeds Personalize");
  if (!features.personalize && features.lytics) set("lytics", false, "needs Personalize");
  if (touched.length) { changes.features = features; notes.push(`Capabilities: ${touched.join("; ")}`); }
  const asked = CAPS.filter((c) => features[c.key] && new RegExp(c.re.source).test(text) && !touched.some((x) => x.startsWith(c.label))).map((c) => c.label);
  if (/\b(strong|solid|robust)\s+(?:headless\s+)?(?:cms|content)\b/.test(text)) for (const l of ["Assets", "Workflow"]) if (features[l === "Assets" ? "dam" : "governance"] && !touched.some((x) => x.startsWith(l)) && !asked.includes(l)) asked.push(l);
  if (asked.length) notes.push(`Kept on: ${asked.join(", ")}`);

  // Hosting, estimate, content volume.
  if (/\bvercel\b/.test(text) && current.hosting !== "vercel") { changes.hosting = "vercel"; notes.push("Hosting: Vercel"); }
  else if (/(contentstack launch|\bon launch\b|\buse launch\b|launch hosting|hosted on launch)/.test(text) && current.hosting !== "launch") { changes.hosting = "launch"; notes.push("Hosting: Launch"); }
  if (/(go[- ]?live|production|live delivery|full delivery|real (?:project|delivery))/.test(text) && current.estimate !== "live") { changes.estimate = "live"; notes.push("Estimate shown: live delivery"); }
  else if (/\b(demo|poc|proof of concept|prototype|pitch|showcase)\b/.test(text) && current.estimate !== "demo") { changes.estimate = "demo"; notes.push("Estimate shown: demo"); }
  const content = { ...current.content };
  const vol = (re: RegExp, k: keyof typeof content, max: number, min: number) => { const m = text.match(re); if (!m) return; const n = Number(m[1]); const c = Math.min(max, Math.max(min, n)); if (n > max) notes.push(`${k} capped at ${max} in the builder`); if (c !== content[k]) content[k] = c; };
  vol(/(\d+)\s*(?:products?|skus?|items?)\b/, "products", 50, 1); vol(/(\d+)\s*(?:collections?|categories)\b/, "collections", 20, 0); vol(/(\d+)\s*(?:stories|articles|editorials?|posts?)\b/, "stories", 20, 0);
  if (JSON.stringify(content) !== JSON.stringify(current.content)) { changes.content = content; notes.push(`Content per brand: ${content.products} products, ${content.collections} collections, ${content.stories} stories`); }

  return { changes, notes, matched: Object.keys(changes).length > 0 };
}

/** One-line description of the languages for the UI. */
export const describeLocales = (codes: string[]) => codes.map((c) => `${c} ${localeName(c).split(" - ")[0]}`).join(", ");
export { plural };
