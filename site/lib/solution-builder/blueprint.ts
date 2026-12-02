// Solution Builder: input -> blueprint. Pure and deterministic (no network, no AI).
// Every output names whether it is PROVEN in this demo or PROPOSED, so the PDF and the UI stay honest.
import catalog from "./catalog.json" with { type: "json" };
import { ARCHETYPES, type ArchetypeId } from "./archetypes.ts";
import { isLocaleCode, localeName, MAX_LOCALES_PER_STACK, normalizeLocale } from "./locales.ts";
import { effortFor, fmtRange, withQa, type Effort, type Mode } from "./effort.ts";

export type Hosting = "vercel" | "launch";
export interface BrandInput { name: string; archetype: ArchetypeId }
export interface SolutionInput {
  client: string;
  brands: BrandInput[];
  masterLocale: string;
  locales: string[]; // additional locales (master excluded)
  features: { personalize: boolean; lytics: boolean; agents: boolean; brandKit: boolean; dam: boolean; governance: boolean };
  hosting: Hosting;
  content: { products: number; collections: number; stories: number };
  generation: { model: string; effort: "low" | "medium" | "high" };
  estimate: Mode;
}

export type Status = "proven" | "proposed" | "manual";
export interface ApiCall { phase: string; method: "GET" | "POST" | "PUT" | "UI"; path: string; purpose: string; status: Status; brand?: string }
export interface Component { id: string; name: string; product: string; status: Status; detail: string; effort: Effort }

export const DEFAULT_INPUT: SolutionInput = {
  client: "Northwind Retail Group",
  brands: [{ name: "Alpina", archetype: "outdoor" }, { name: "Atelier Nord", archetype: "fashion" }],
  masterLocale: "en-gb",
  locales: ["fr-fr", "it-it"],
  features: { personalize: true, lytics: false, agents: true, brandKit: true, dam: true, governance: true },
  hosting: "vercel",
  content: { products: 6, collections: 2, stories: 2 },
  generation: { model: "gpt-6-luna", effort: "low" },
  estimate: "demo",
};

// Plan facts read from the org on 2026-11-21 (GET /v3/organizations/{uid}?include_plan=true).
export const PLAN = { stacks: 10, stacksUsed: 4, stackCreationPerMinute: 1, contentTypes: 100, locales: MAX_LOCALES_PER_STACK, workflowsPerStack: 1, launchProjects: 1, launchProjectsUsed: 1 };

// Locales and master exercised in this demo (every stack has an en-us master with fr-fr and de-de).
export const EXERCISED_LOCALES = ["en-us", "fr-fr", "de-de"];

export const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "brand";

export function validate(input: SolutionInput): string[] {
  const errors: string[] = [];
  if (!input.client.trim()) errors.push("Client name is required.");
  if (input.brands.length < 1) errors.push("Add at least one brand.");
  if (input.brands.length > PLAN.stacks - PLAN.stacksUsed) errors.push(`At most ${PLAN.stacks - PLAN.stacksUsed} brands: the trial allows ${PLAN.stacks} stacks and ${PLAN.stacksUsed} are used.`);
  const slugs = input.brands.map((b) => slug(b.name));
  if (new Set(slugs).size !== slugs.length) errors.push("Two brands have the same name.");
  input.brands.forEach((b, i) => { if (!b.name.trim()) errors.push(`Brand ${i + 1} needs a name.`); if (!(b.archetype in ARCHETYPES)) errors.push(`Unknown industry for brand ${i + 1}.`); });
  if (!isLocaleCode(input.masterLocale)) errors.push(`"${input.masterLocale}" is not a Contentstack locale code.`);
  for (const l of input.locales) if (!isLocaleCode(l)) errors.push(`"${l}" is not a Contentstack locale code.`);
  const all = new Set([normalizeLocale(input.masterLocale), ...input.locales.map(normalizeLocale)]);
  if (all.size > PLAN.locales) errors.push(`At most ${PLAN.locales} locales per stack.`);
  const { products, collections, stories } = input.content;
  if (products < 1 || products > 50 || collections < 0 || collections > 20 || stories < 0 || stories > 20) errors.push("Content volume: 1 to 50 products, 0 to 20 collections and stories.");
  if (input.features.lytics && !input.features.personalize) errors.push("Lytics feeds Personalize here: turn Personalize on.");
  return errors;
}

function planBrand(b: BrandInput, input: SolutionInput, locales: string[], hosting: Hosting) {
  const f = input.features;
    const a = ARCHETYPES[b.archetype];
    const s = slug(b.name);
    const contentTypes = [
      ...catalog.contentTypes.map((c) => ({ uid: c.uid, name: c.name, fields: c.fields.length, status: "proven" as Status, source: "SUMMIT, MAISON, VOLT shared model" })),
      ...(f.personalize ? [{ uid: "home_personalization", name: "Home personalization", fields: catalog.featureContentTypes.home_personalization.fields.length, status: "proven" as Status, source: catalog.featureContentTypes.home_personalization.source }] : []),
      ...(f.agents ? [{ uid: "editorial_brief", name: "Editorial brief", fields: catalog.featureContentTypes.editorial_brief.fields.length, status: "proven" as Status, source: catalog.featureContentTypes.editorial_brief.source }] : []),
    ];
    const c = input.content;
    const entries = { site_settings: 1, page: 1, campaign: 1, product: c.products, collection: c.collections, story: c.stories, ...(f.personalize ? { home_personalization: 1 } : {}) } as Record<string, number>;
    const entryCount = Object.values(entries).reduce((x, y) => x + y, 0);
    const images = c.products + c.collections + c.stories + 2; // + hero + campaign banner
    return {
      name: b.name, slug: s, stack: `sb-${s}`, archetype: a, status: a.status,
      contentTypes, globalFields: [...catalog.globalFields.map((g) => g.uid), "brand_attributes"],
      attributes: a.attributes, taxonomies: a.taxonomies,
      entries, entryCount, localizedVersions: entryCount * locales.length, images,
      personalize: f.personalize ? { project: `${b.name} Personalize`, attribute: "demo_audience", audiences: a.audiences, experience: "Homepage hero by audience", variants: 3 } : null,
      site: hosting === "vercel" ? `https://sb-${s}.vercel.app` : `https://sb-${s}.eu-contentstackapps.com`,
    };
}
export type BrandPlan = ReturnType<typeof planBrand>;

export function blueprint(raw: SolutionInput) {
  const input: SolutionInput = { ...raw, masterLocale: normalizeLocale(raw.masterLocale), locales: [...new Set(raw.locales.map(normalizeLocale))].filter((l) => l !== normalizeLocale(raw.masterLocale)) };
  const errors = validate(input);
  const f = input.features;
  const locales = [input.masterLocale, ...input.locales];
  const hosting: Hosting = input.hosting === "launch" && PLAN.launchProjects - PLAN.launchProjectsUsed < input.brands.length ? "vercel" : input.hosting;

  const brands = input.brands.filter((b) => b && b.archetype in ARCHETYPES).map((b) => planBrand(b, input, locales, hosting));

  const B = brands.length;
  const masterExercised = input.masterLocale === "en-us";
  const localesExercised = masterExercised && locales.every((l) => EXERCISED_LOCALES.includes(l));
  const drivers = { brands: B, extraLocales: Math.max(0, locales.length - 1), products: input.content.products };
  const components: Component[] = [
    { id: "cms", name: "Headless CMS: stacks and shared model", product: "Content Cloud", status: "proven", detail: `${B} stack(s), ${catalog.contentTypes.length} content types + feature types, ${catalog.globalFields.length + 1} global fields`, effort: effortFor("cms", drivers) },
    { id: "l10n", name: "Localization", product: "Content Cloud", status: localesExercised ? "proven" : "proposed", detail: `${locales.length} locale(s): ${locales.map(localeName).join(", ")}${localesExercised ? "" : ". Exercised in this demo: en-us master with fr-fr and de-de; other locales and masters use the same API but have not been run"}`, effort: effortFor("l10n", drivers) },
    { id: "content", name: "Sample content (AI-generated, labelled)", product: "Content Cloud", status: "proposed", detail: `${input.generation.model} (${input.generation.effort} effort) writes sample copy; facts come from the input, every entry marked generated`, effort: effortFor("content", drivers) },
    ...(f.dam ? [{ id: "dam", name: "Assets (DAM)", product: "Content Cloud", status: "proven" as Status, detail: "Assets space with a folder per brand, licence and credit on every file (as for SUMMIT, MAISON, VOLT). An industry image library to pick from is proposed", effort: effortFor("dam", drivers) }] : []),
    { id: "ve", name: "Visual Editor + Live Preview", product: "Content Cloud", status: "proposed", detail: "Preview environment and token are proven; Live Preview needs the storefront for generated stacks (not built yet)", effort: effortFor("ve", drivers) },
    ...(f.personalize ? [{ id: "pz", name: "Personalize", product: "Data & Insights", status: "proven" as Status, detail: `${B} project(s), 3 audiences and 3 hero variants each (setup proven on SUMMIT, MAISON, VOLT; the hero needs the storefront)`, effort: effortFor("pz", drivers) }] : []),
    ...(f.lytics ? [{ id: "lytics", name: "Lytics (behavioural audiences)", product: "Data & Insights", status: "proven" as Status, detail: "One Lytics account feeding Personalize audiences", effort: effortFor("lytics", drivers) }] : []),
    ...(f.governance ? [{ id: "wf", name: "Workflow + Brand Check sidebar", product: "Content Cloud + Developer Hub", status: "proven" as Status, detail: "Draft, Brand Check, Review, Approved; sidebar app with rule checks. Publishing rule: proposed", effort: effortFor("wf", drivers) }] : []),
    ...(f.agents ? [{ id: "agents", name: "Agent OS editorial agents", product: "Agent OS", status: "proven" as Status, detail: "Writer, brand guardian and localizer with pinned tools, no publish tool; a person approves. Orchestrator: configured, not yet proven", effort: effortFor("agents", drivers) }] : []),
    ...(f.brandKit ? [{ id: "bk", name: "Brand Kit voice profiles + Knowledge Vault", product: "Agent OS", status: "proposed" as Status, detail: "One kit (trial limit), one voice profile per brand, vault documents for facts", effort: effortFor("bk", drivers) }] : []),
    { id: "host", name: hosting === "vercel" ? "Storefront + hosting on Vercel" : "Storefront + hosting on Launch", product: hosting === "vercel" ? "Partner hosting" : "Launch", status: "proposed", detail: `No storefront renders a generated stack yet: the SUMMIT, MAISON and VOLT apps (en/fr/de, shared model) are the starting point. ${hosting === "vercel" ? `One Vercel project per brand${input.hosting === "launch" ? " (Launch has 1 project on the trial and it is used)" : ""}` : "One Launch project"}`, effort: effortFor("host", drivers) },
  ];
  const { qa, total } = withQa(components.map((c) => c.effort));
  components.push({ id: "qa", name: "QA, accessibility, UAT and go-live", product: "Delivery", status: "proposed", detail: "Demo: a smoke test of the showcase. Live: 25% of the live subtotal for QA, accessibility, client UAT and go-live", effort: qa });

  const tokens = brands.reduce((t, b) => t + b.entryCount * 450 * locales.length, 0);
  const risks = [
    `Stack creation is limited to ${PLAN.stackCreationPerMinute} per minute: the run waits 65 s between stacks.`,
    `${PLAN.stacks - PLAN.stacksUsed - B} stack(s) left on the trial after this run.`,
    "Everything created on the trial disappears when it ends (2026-12-05). The blueprint, the PDF and the dry run are kept in the repo.",
    ...(brands.some((b) => b.status === "proposed") ? ["Proposed industries reuse the proven model with new brand attributes that have not been built yet."] : []),
    ...(f.agents ? ["Agent runs need AI credits; the Orchestrator has not run yet."] : []),
    "Sample copy is AI-generated and labelled as such; product facts are not invented beyond the input.",
    "The real run script is not built yet: today the dry run lists what it will do.",
    ...(localesExercised ? [] : ["Locales or master outside en-us, fr-fr, de-de have not been run in this demo."]),
  ];

  return {
    input, errors, locales, hosting, brands, components, risks,
    totals: { stacks: B, entries: brands.reduce((t, b) => t + b.entryCount, 0), localizedVersions: brands.reduce((t, b) => t + b.localizedVersions, 0), images: brands.reduce((t, b) => t + b.images, 0), days: total, generationTokens: tokens },
    calls: dryRun(input, brands, locales, hosting),
    summary: summarize(input, brands, components, dryRun(input, brands, locales, hosting), locales, risks, total, { entries: brands.reduce((t, b) => t + b.entryCount, 0), localizedVersions: brands.reduce((t, b) => t + b.localizedVersions, 0), images: brands.reduce((t, b) => t + b.images, 0) }, hosting),
  };
}

export function dryRun(input: SolutionInput, brands: BrandPlan[], locales: string[], hosting: Hosting): ApiCall[] {
  const f = input.features;
  const c: ApiCall[] = [];
  const add = (x: ApiCall) => c.push(x);
  add({ phase: "0 Preflight", method: "GET", path: "/v3/organizations/{org}?include_plan=true", purpose: "Read plan limits (stacks, locales, content types)", status: "proven" });
  add({ phase: "0 Preflight", method: "GET", path: "/v3/stacks", purpose: "Refuse existing stack names; refuse the four demo stacks", status: "proven" });
  add({ phase: "0 Preflight", method: "GET", path: "/v3/locales?include_all=true", purpose: `Check ${locales.join(", ")} against Contentstack's locale list`, status: "proven" });
  for (const b of brands) {
    const s = b.stack;
    add({ phase: "1 Stack", method: "POST", path: "/v3/stacks", purpose: `Create ${s} (master ${input.masterLocale}); wait 65 s before the next stack`, status: input.masterLocale === "en-us" ? "proven" : "proposed", brand: b.name });
    for (const l of locales.slice(1)) add({ phase: "2 Locales", method: "POST", path: "/v3/locales", purpose: `Add ${l} (${localeName(l)}), fallback ${input.masterLocale}`, status: EXERCISED_LOCALES.includes(l) ? "proven" : "proposed", brand: b.name });
    for (const e of ["preview", "production"]) add({ phase: "3 Environments", method: "POST", path: "/v3/environments", purpose: `Environment ${e} with URLs for ${locales.length} locale(s)`, status: "proven", brand: b.name });
    add({ phase: "4 Tokens", method: "POST", path: "/v3/stacks/delivery_tokens", purpose: "Delivery token (preview + production), written to a gitignored file", status: "proven", brand: b.name });
    add({ phase: "4 Tokens", method: "POST", path: "/v3/stacks/delivery_tokens (preview_token)", purpose: "Preview token for Live Preview", status: "proven", brand: b.name });
    for (const t of b.taxonomies) {
      add({ phase: "5 Taxonomies", method: "POST", path: "/v3/taxonomies", purpose: `Taxonomy ${t.uid}`, status: b.status === "proven" ? "proven" : "proposed", brand: b.name });
      add({ phase: "5 Taxonomies", method: "POST", path: `/v3/taxonomies/${t.uid}/terms`, purpose: `${t.terms.length} terms`, status: b.status === "proven" ? "proven" : "proposed", brand: b.name });
    }
    for (const g of b.globalFields) add({ phase: "6 Global fields", method: "POST", path: "/v3/global_fields", purpose: g === "brand_attributes" ? `brand_attributes (${b.attributes.length} fields, ${b.archetype.label})` : g, status: g === "brand_attributes" && b.status === "proposed" ? "proposed" : "proven", brand: b.name });
    for (const ct of b.contentTypes) add({ phase: "7 Content types", method: "POST", path: "/v3/content_types", purpose: `${ct.uid} (${ct.fields} fields)`, status: ct.status, brand: b.name });
    if (f.dam) add({ phase: "8 Assets", method: "POST", path: "/api/spaces/{space}/assets (Assets API)", purpose: `Upload ${b.images} images with licence and credit (from an industry library: proposed)`, status: "proven", brand: b.name });
    for (const [ctu, n] of Object.entries(b.entries)) {
      add({ phase: "9 Entries", method: "POST", path: `/v3/content_types/${ctu}/entries?locale=${input.masterLocale}`, purpose: `${n} ${ctu} entr${n === 1 ? "y" : "ies"} (sample copy by ${input.generation.model})`, status: "proposed", brand: b.name });
      for (const l of locales.slice(1)) add({ phase: "9 Entries", method: "PUT", path: `/v3/content_types/${ctu}/entries/{uid}?locale=${l}`, purpose: `Localize ${n} ${ctu} into ${l}`, status: "proposed", brand: b.name });
    }
    add({ phase: "10 Publish", method: "POST", path: "/v3/bulk/publish", purpose: `Publish ${b.entryCount} entries x ${locales.length} locale(s) to preview`, status: "proven", brand: b.name });
    if (b.personalize) {
      add({ phase: "11 Personalize", method: "POST", path: "/projects (Personalize API)", purpose: `${b.personalize.project}, connected to ${s}`, status: "proven", brand: b.name });
      add({ phase: "11 Personalize", method: "POST", path: "/attributes, /audiences (x3)", purpose: `Attribute demo_audience; audiences ${b.personalize.audiences.join(", ")}`, status: "proven", brand: b.name });
      add({ phase: "11 Personalize", method: "POST", path: "/experiences + variant entries", purpose: `${b.personalize.experience}: 3 variants of home_personalization`, status: "proven", brand: b.name });
    }
    if (f.governance) {
      add({ phase: "12 Governance", method: "POST", path: "/v3/workflows", purpose: "Workflow Draft, Brand Check, Review, Approved (1 per stack on the plan)", status: "proven", brand: b.name });
      add({ phase: "12 Governance", method: "UI", path: "Developer Hub: install Brand Check Sidebar", purpose: "Install the existing app on the new stack", status: "manual", brand: b.name });
    }
    add({ phase: "13 Hosting", method: hosting === "vercel" ? "POST" : "UI", path: hosting === "vercel" ? "vercel link + env add (CLI)" : "Launch project", purpose: `Site for ${b.name}: ${b.site} (needs the generic storefront)`, status: "proposed", brand: b.name });
  }
  if (f.lytics) add({ phase: "11 Personalize", method: "UI", path: "Lytics account + Personalize connection", purpose: "Behavioural audiences (one account)", status: "manual" });
  if (f.agents) add({ phase: "14 Agent OS", method: "UI", path: "Agent Builder: import agent JSON", purpose: "Writer, guardian, localizer per brand, tools pinned to the new stack (no create API)", status: "manual" });
  if (f.brandKit) add({ phase: "14 Agent OS", method: "UI", path: "Brand Kit: voice profile per brand", purpose: "One kit on the trial; profiles are created in the UI (v2)", status: "manual" });
  return c;
}

export interface Summary {
  headline: string;
  brief: string;
  build: string[];
  proven: string[];
  proposed: string[];
  effort: string;
  risks: string[];
  next: string[];
}

/** Executive summary: plain sentences computed from the blueprint (no AI), so it can never claim more than the tables do. */
export function summarize(input: SolutionInput, brands: BrandPlan[], components: Component[], calls: ApiCall[], locales: string[], risks: string[], days: Effort, totals: { entries: number; localizedVersions: number; images: number }, hosting: Hosting): Summary {
  const f = input.features;
  const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  const caps = [f.personalize && "personalization", f.lytics && "behavioural audiences", f.agents && "editorial agents with human approval", f.brandKit && "Brand Kit voice profiles", f.dam && "a shared asset library", f.governance && "workflow governance"].filter(Boolean) as string[];
  const proven = components.filter((c) => c.status === "proven").map((c) => c.name);
  const proposed = components.filter((c) => c.status !== "proven").map((c) => c.name);
  const manual = calls.filter((c) => c.status === "manual").length;
  const needsStorefront = components.some((c) => c.id === "host");
  return {
    headline: `${brands.length} brand${brands.length === 1 ? "" : "s"}, ${locales.length} locale${locales.length === 1 ? "" : "s"}, one shared Contentstack model`,
    brief: `${input.client} needs ${brands.length === 1 ? "a brand site" : `${brands.length} brand sites`} (${list(brands.map((b) => `${b.name}, ${b.archetype.label.toLowerCase()}`))}) in ${list(locales.map(localeName))}, authored in ${localeName(locales[0])} first. ${caps.length ? `Capabilities requested: ${list(caps)}.` : "Core CMS only."}`,
    build: [
      `${brands.length} Contentstack stack${brands.length === 1 ? "" : "s"} (${brands.map((b) => b.stack).join(", ")}), one per brand, each with preview and production environments.`,
      `One content model shared by every brand (${catalog.contentTypes.length} content types and ${catalog.globalFields.length + 1} global fields), with industry-specific product attributes per brand.`,
      `${totals.entries} entries in ${localeName(locales[0])}, ${totals.localizedVersions} localized versions in total, and ${totals.images} images with licence and credit.`,
      ...(f.personalize ? [`Personalization: 3 audiences and 3 hero variants per brand.`] : []),
      ...(f.agents || f.governance ? [`Editorial control: a Draft, Brand Check, Review, Approved workflow${f.agents ? " with drafting agents that cannot publish" : ""}; a person approves.`] : []),
    ],
    proven, proposed,
    effort: `One partner developer using the kit: about ${fmtRange(days.demo)} days for a working demo, and ${fmtRange(days.live)} days for a live delivery (real content, reviewed translations, QA and go-live). A real run makes ${calls.length} API calls${manual ? ` and needs ${manual} manual step${manual === 1 ? "" : "s"} in the Contentstack UI` : ""}; stack creation waits about a minute between stacks.`,
    risks: risks.slice(0, 4),
    next: [
      "Confirm the brands, industries and locales with the client.",
      ...(needsStorefront ? [`Build the storefront for generated stacks (adapt the SUMMIT, MAISON and VOLT apps), hosted on ${hosting === "vercel" ? "Vercel" : "Launch"}.`] : []),
      ...(f.dam ? ["Create the images space and gather licensed pictures for each industry."] : []),
      "Approve the real run: it creates the stacks and the sample content, and can be removed afterwards.",
      ...(f.agents ? ["Run the editorial agents once credits are available and review their drafts."] : []),
    ],
  };
}

export type Blueprint = ReturnType<typeof blueprint>;
