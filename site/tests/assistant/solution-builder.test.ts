import { test } from "node:test";
import assert from "node:assert/strict";
import { blueprint, DEFAULT_INPUT, validate, type SolutionInput } from "../../lib/solution-builder/blueprint.ts";
import { isLocaleCode, localeName } from "../../lib/solution-builder/locales.ts";
import { PRESETS } from "../../lib/solution-builder/presets.ts";
import { buildOutline } from "../../lib/solution-builder/outline.ts";
import { decodeInput, encodeInput, sanitize } from "../../lib/solution-builder/encode.ts";

const input = (over: Partial<SolutionInput> = {}): SolutionInput => ({ ...structuredClone(DEFAULT_INPUT), ...over });

test("default input is valid and deterministic", () => {
  assert.deepEqual(validate(DEFAULT_INPUT), []);
  assert.deepEqual(blueprint(input()), blueprint(input()));
});

test("locales come from Contentstack's list, any master", () => {
  assert.equal(isLocaleCode("ja-jp"), true);
  assert.equal(isLocaleCode("xx-yy"), false);
  assert.equal(localeName("de-de"), "German - Germany");
  const bp = blueprint(input({ masterLocale: "IT_IT", locales: ["it-it", "ja-jp"] }));
  assert.deepEqual(bp.locales, ["it-it", "ja-jp"]);
  assert.match(validate(input({ locales: ["xx-yy"] }))[0], /not a Contentstack locale/);
});

test("single locale works", () => {
  const bp = blueprint(input({ masterLocale: "nl-nl", locales: [] }));
  assert.deepEqual(bp.errors, []);
  assert.equal(bp.calls.filter((c) => c.phase === "2 Locales").length, 0);
});

test("brand count is capped by the stacks left on the trial", () => {
  const brands = Array.from({ length: 7 }, (_, i) => ({ name: `B${i}`, archetype: "outdoor" as const }));
  assert.ok(validate(input({ brands })).some((e) => /At most 6 brands/.test(e)));
});

test("model comes from the real shared model and features add their types", () => {
  const bp = blueprint(input());
  const uids = bp.brands[0].contentTypes.map((c) => c.uid);
  for (const u of ["product", "collection", "story", "campaign", "site_settings", "page", "home_personalization", "editorial_brief"]) assert.ok(uids.includes(u), u);
  const off = blueprint(input({ features: { ...DEFAULT_INPUT.features, personalize: false, agents: false } }));
  assert.ok(!off.brands[0].contentTypes.some((c) => c.uid === "home_personalization" || c.uid === "editorial_brief"));
});

test("proposed industries are labelled proposed, proven ones proven", () => {
  const bp = blueprint(input({ brands: [{ name: "Glow", archetype: "beauty" }, { name: "Peak", archetype: "outdoor" }] }));
  assert.equal(bp.brands[0].status, "proposed");
  assert.equal(bp.brands[1].status, "proven");
  assert.ok(bp.calls.some((c) => c.brand === "Glow" && c.purpose.startsWith("brand_attributes") && c.status === "proposed"));
});

test("dry run is ordered and never targets the demo stacks", () => {
  const bp = blueprint(input());
  const phases = bp.calls.map((c) => parseInt(c.phase));
  assert.equal(phases[0], 0);
  assert.ok(bp.brands.every((b) => b.stack.startsWith("sb-")));
  for (const b of bp.brands) {
    const own = bp.calls.filter((c) => c.brand === b.name).map((c) => parseInt(c.phase));
    assert.deepEqual(own, [...own].sort((x, y) => x - y));
  }
  assert.equal(bp.calls.filter((c) => c.path === "/v3/stacks" && c.method === "POST").length, 2);
});

test("launch hosting falls back to vercel when the single Launch project is used", () => {
  assert.equal(blueprint(input({ hosting: "launch" })).hosting, "vercel");
});

test("statuses follow the input: unexercised locales, master and sites are proposed", () => {
  const std = blueprint(input({ masterLocale: "en-us", locales: ["fr-fr", "de-de"] }));
  assert.equal(std.components.find((c) => c.id === "l10n")!.status, "proven");
  const ja = blueprint(input({ masterLocale: "en-us", locales: ["ja-jp"] }));
  assert.equal(ja.components.find((c) => c.id === "l10n")!.status, "proposed");
  assert.ok(ja.calls.some((c) => c.purpose.startsWith("Add ja-jp") && c.status === "proposed"));
  const gb = blueprint(input({ masterLocale: "en-gb", locales: [] }));
  assert.ok(gb.calls.some((c) => c.path === "/v3/stacks" && c.method === "POST" && c.status === "proposed"));
  assert.equal(std.components.find((c) => c.id === "host")!.status, "proposed");
});

test("garbage links never crash: sanitize and decode", () => {
  for (const g of [null, 42, "x", [], { brands: [{ name: 1, archetype: "nope" }], masterLocale: 7, locales: [1, null], content: { products: "1e9" } }]) {
    const s = sanitize(g);
    assert.deepEqual(blueprint(s).brands.length > 0, true);
  }
  assert.equal(decodeInput("%%%not-base64").client, DEFAULT_INPUT.client);
  const round = decodeInput(encodeInput(input({ client: "Zoë & Co" })));
  assert.equal(round.client, "Zoë & Co");
  assert.doesNotThrow(() => blueprint({ ...DEFAULT_INPUT, brands: [{ name: "X", archetype: "nope" as never }] }));
});

test("executive summary only claims what the tables show", () => {
  const bp = blueprint(input());
  const s = bp.summary;
  assert.match(s.headline, /2 brands, 3 locales/);
  assert.deepEqual(s.proven, bp.components.filter((c) => c.status === "proven").map((c) => c.name));
  assert.deepEqual(s.proposed, bp.components.filter((c) => c.status !== "proven").map((c) => c.name));
  assert.ok(s.proposed.some((n) => /Storefront/.test(n)), "the storefront is proposed, so it is listed as proposed");
  assert.ok(s.effort.includes(`${bp.calls.length} API calls`));
  assert.ok(s.build[0].includes("sb-"));
  assert.ok(s.next.some((n) => /storefront/i.test(n)));
  const off = blueprint(input({ features: { personalize: false, lytics: false, agents: false, brandKit: false, dam: false, governance: false } }));
  assert.ok(!off.summary.build.some((b) => /Personalization/.test(b)));
  assert.ok(!off.summary.next.some((n) => /images space/.test(n)));
});

test("outline numbers are stable: a section keeps its number whichever tabs are shown", () => {
  const bp = blueprint(input());
  const full = buildOutline(bp);
  assert.deepEqual(full.map((s) => s.num), ["1", "2", "3", "4", "5", "6"]);
  assert.deepEqual(full.map((s) => s.id), ["summary", "architecture", "model", "plan", "dryrun", "risks"]);
  assert.ok(full.every((s) => s.children.every((c, i) => c.num === `${s.num}.${i + 1}`)));
});

test("effort: demo and live ranges are ordered, live is larger, totals add up", async () => {
  const { fmtRange, QA_SHARE } = await import("../../lib/solution-builder/effort.ts");
  const bp = blueprint(input());
  for (const c of bp.components) {
    for (const m of ["demo", "live"] as const) assert.ok(c.effort[m][0] <= c.effort[m][1], `${c.id} ${m} low <= high`);
    assert.ok(c.effort.live[0] >= c.effort.demo[0] && c.effort.live[1] >= c.effort.demo[1], `${c.id}: live is not smaller than demo`);
  }
  const parts = bp.components.filter((c) => c.id !== "qa");
  const live = [parts.reduce((t, c) => t + c.effort.live[0], 0), parts.reduce((t, c) => t + c.effort.live[1], 0)];
  const qa = bp.components.find((c) => c.id === "qa")!;
  assert.ok(Math.abs(qa.effort.live[0] - live[0] * QA_SHARE) < 1e-9 && Math.abs(qa.effort.live[1] - live[1] * QA_SHARE) < 1e-9, "QA is 25% of the live subtotal");
  assert.ok(Math.abs(bp.totals.days.live[0] - (live[0] + qa.effort.live[0])) < 1e-9);
  assert.ok(bp.totals.days.live[0] > bp.totals.days.demo[1], "even the low live total exceeds the high demo total");
  assert.equal(fmtRange([3, 3.2]), "3");
  assert.equal(fmtRange([10.5, 18.4]), "10.5–18.5");
});

test("effort scales with brands and extra locales, and the estimate mode round-trips", () => {
  const one = blueprint(input({ brands: [DEFAULT_INPUT.brands[0]] }));
  const two = blueprint(input());
  assert.ok(two.totals.days.live[0] > one.totals.days.live[0] && two.totals.days.demo[0] > one.totals.days.demo[0]);
  const fewer = blueprint(input({ locales: ["fr-fr"] }));
  assert.ok(two.totals.days.live[1] > fewer.totals.days.live[1], "more locales add review time");
  assert.equal(DEFAULT_INPUT.estimate, "demo");
  assert.equal(decodeInput(encodeInput(input({ estimate: "live" }))).estimate, "live");
  assert.equal(sanitize({ estimate: "bogus" }).estimate, "demo");
  assert.match(blueprint(input()).summary.effort, /demo, and .* days for a live delivery/);
});

test("every preset is a valid input that builds a blueprint", () => {
  assert.ok(PRESETS.length >= 4);
  for (const pr of PRESETS) {
    assert.deepEqual(validate(pr.input), [], pr.id);
    const bp = blueprint(pr.input);
    assert.equal(bp.errors.length, 0, pr.id);
    assert.ok(bp.calls.length > 20, pr.id);
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(pr.input))), pr.input, `${pr.id} survives a link round trip`);
  }
});

test("brief parser: the fashion retailer example fills the form", async () => {
  const { parseBrief } = await import("../../lib/solution-builder/parse.ts");
  const p = parseBrief("My client is a fashion retailer with 3 brands and 3 locales, en, fr, it... Classic without much AI needs but strong CMS and Workflow", DEFAULT_INPUT);
  const c = p.changes;
  assert.equal(c.brands?.length, 3);
  assert.ok(c.brands!.every((b) => b.archetype === "fashion"));
  assert.deepEqual(c.brands!.map((b) => b.name), ["Brand 1", "Brand 2", "Brand 3"], "sample names are replaced by neutral ones");
  assert.equal(c.masterLocale, "en-us");
  assert.deepEqual(c.locales, ["fr-fr", "it-it"]);
  assert.equal(c.features?.agents, false);
  assert.equal(c.features?.brandKit, false);
  assert.equal(c.features?.lytics, false);
  assert.equal(c.features?.governance, true);
  assert.equal(c.features?.dam, true);
  assert.equal(c.client, undefined, "a description is not a client name");
  assert.equal(blueprint({ ...DEFAULT_INPUT, ...c }).errors.length, 0);
});

test("brief parser: edits, names, negation and garbage", async () => {
  const { parseBrief } = await import("../../lib/solution-builder/parse.ts");
  const add = parseBrief("also add German and drop agents", DEFAULT_INPUT);
  assert.ok(add.changes.locales?.includes("de-de") && add.changes.locales.includes("fr-fr"), "German is added to the existing languages");
  assert.equal(add.changes.features?.agents, false);
  const rm = parseBrief("remove Italian", DEFAULT_INPUT);
  assert.deepEqual(rm.changes.locales, ["fr-fr"]);
  const live = parseBrief("make it 4 brands and go live, 20 products", DEFAULT_INPUT);
  assert.equal(live.changes.brands?.length, 4);
  assert.equal(live.changes.estimate, "live");
  assert.equal(live.changes.content?.products, 20);
  const named = parseBrief("The client is Northwind Retail Group, a beauty company with lytics", { ...DEFAULT_INPUT, client: "x" });
  assert.equal(named.changes.client, "Northwind Retail Group");
  assert.equal(named.changes.features?.lytics, true);
  assert.equal(named.changes.features?.personalize, true, "Lytics switches Personalize on");
  assert.ok(named.changes.brands!.every((b) => b.archetype === "beauty"));
  const keep = parseBrief("a fashion house", { ...DEFAULT_INPUT, brands: [{ name: "Zenith", archetype: "outdoor" }] });
  assert.equal(keep.changes.brands![0].name, "Zenith", "a name the user typed is kept");
  assert.equal(parseBrief("no personalization", DEFAULT_INPUT).changes.features?.personalize, false);
  assert.equal(parseBrief("asdf qwerty", DEFAULT_INPUT).matched, false);
  assert.equal(parseBrief("", DEFAULT_INPUT).matched, false);
  const big = parseBrief("20 brands and 500 products", DEFAULT_INPUT);
  assert.equal(big.changes.brands?.length, 6);
  assert.equal(big.changes.content?.products, 50);
  const too = parseBrief("we need german too", DEFAULT_INPUT);
  assert.deepEqual([too.changes.masterLocale, ...(too.changes.locales ?? [])], ["en-gb", "fr-fr", "it-it", "de-de"], "a single language is added, nothing is replaced");
  const only = parseBrief("only french please", DEFAULT_INPUT);
  assert.equal(only.changes.masterLocale, "fr-fr");
  assert.deepEqual(only.changes.locales, []);
  const it = parseBrief("it is a fashion house", DEFAULT_INPUT);
  assert.equal(it.changes.locales, undefined, "the pronoun 'it' is not Italian");
});

test("AI layer: answers are validated, merged and only differences returned", async () => {
  const { applyAi, parseWithAi, AI_SCHEMA } = await import("../../lib/solution-builder/ai.ts");
  const out = {
    client: null, brands: [{ name: "Brand 1", industry: "fashion" }, { name: "Brand 2", industry: "fashion" }, { name: "Brand 3", industry: "banana" }],
    masterLocale: "en-us", locales: ["fr-fr", "it-it", "xx-yy", 7], features: { personalize: false, lytics: true, agents: false, brandKit: null, dam: true, governance: true },
    hosting: null, estimate: "live", content: { products: 500, collections: null, stories: null }, notes: ["Taken en as en-us"],
  };
  const { changes, notes } = applyAi({ ...DEFAULT_INPUT, locales: [] }, out as never);
  assert.equal(changes.brands?.length, 2, "the brand with an unknown industry is dropped");
  assert.deepEqual(changes.locales, ["fr-fr", "it-it"], "invalid locale codes are dropped");
  assert.equal(changes.masterLocale, "en-us");
  assert.equal(changes.features?.lytics, false, "Lytics cannot be on without Personalize");
  assert.equal(changes.features?.brandKit, true, "null leaves a field alone");
  assert.equal(changes.content?.products, 50, "numbers are clamped");
  assert.equal(changes.estimate, "live");
  assert.equal(changes.client, undefined);
  assert.ok(notes.some((n) => /xx-yy/.test(n)) && notes.includes("Taken en as en-us"));
  // unchanged fields are not reported
  assert.equal(applyAi(DEFAULT_INPUT, { client: null, brands: null, masterLocale: null, locales: null, features: { personalize: null, lytics: null, agents: null, brandKit: null, dam: null, governance: null }, hosting: null, estimate: null, content: { products: null, collections: null, stories: null }, notes: [] }).changes.client, undefined);
  assert.deepEqual(Object.keys(applyAi(DEFAULT_INPUT, { client: null, brands: null, masterLocale: null, locales: null, features: { personalize: null, lytics: null, agents: null, brandKit: null, dam: null, governance: null }, hosting: null, estimate: null, content: { products: null, collections: null, stories: null }, notes: [] }).changes), []);
  // request shape and failure handling
  let sent: { url: string; body: any; auth: string } | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any
  const fake = (async (url: string, init: RequestInit) => { sent = { url, body: JSON.parse(String(init.body)), auth: String((init.headers as Record<string, string>).Authorization) }; return new Response(JSON.stringify({ output: [{ content: [{ type: "output_text", text: JSON.stringify(out) }] }], usage: { total_tokens: 1 } }), { status: 200 }); }) as unknown as typeof fetch;
  const r = await parseWithAi({ text: "x", current: DEFAULT_INPUT, apiKey: "k", fetchImpl: fake });
  assert.equal(sent!.url, "https://api.openai.com/v1/responses");
  assert.equal(sent!.body.model, "gpt-6-luna");
  assert.equal(sent!.body.reasoning.effort, "low");
  assert.equal(sent!.body.text.format.strict, true);
  assert.deepEqual(sent!.body.text.format.schema, AI_SCHEMA);
  assert.equal(r.changes.estimate, "live");
  const bad = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
  await assert.rejects(parseWithAi({ text: "x", current: DEFAULT_INPUT, apiKey: "k", fetchImpl: bad }), /HTTP 500/);
});
