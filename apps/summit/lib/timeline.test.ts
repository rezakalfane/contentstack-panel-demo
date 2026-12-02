import assert from "node:assert/strict";
import test from "node:test";
import type { StorefrontData } from "@storefront/core";
import {
  applyTimelineReleases,
  auditReleases,
  collectReleaseImageUrls,
  computeMultiBrandDiffs,
  computeReleaseDiffs,
  type TimelineRelease,
} from "./timeline-types.ts";
import { buildSignOffPackHtml } from "./signoff-html.ts";
import { diffTokens } from "./compare-diff.ts";
import { auditParityMatrix } from "./parity-radar.ts";

const BASE: StorefrontData = {
  brand: "summit",
  source: "contentstack-delivery-api",
  note: "test",
  exported_at: "2026-11-22T20:00:00.000Z",
  locales: {
    "en-us": {
      site_settings: [],
      page: [
        {
          uid: "blt_home",
          slug: "home",
          title: "SUMMIT Home",
          components: [{ hero: { headline: "Gear for Every Adventure", image: { image: { url: "https://cdn/autumn.jpg" } } } }],
        },
      ],
      product: [{ uid: "blt_p1", slug: "boots", title: "Summit Hike Pro Boots" }],
      collection: [],
      story: [{ uid: "blt_s1", slug: "the-mont-blanc-trek", title: "The Mont Blanc Trek" }],
      home_personalization: [],
    },
    "fr-fr": { site_settings: [], page: [], product: [], collection: [], story: [], home_personalization: [] },
    "de-de": { site_settings: [], page: [], product: [], collection: [], story: [], home_personalization: [] },
  },
};

const RELEASES: TimelineRelease[] = [
  {
    uid: "rel_dec1",
    name: "Winter Season Launch",
    description: "",
    scheduledAt: "2026-12-01T09:00:00.000Z",
    scheduledMs: Date.parse("2026-12-01T09:00:00.000Z"),
    environment: "preview",
    itemCount: 4,
    summary: "1 home page",
    items: [
      {
        uid: "blt_home",
        contentType: "page",
        locale: "en-us",
        version: 5,
        action: "publish",
        entry: {
          uid: "blt_home",
          slug: "home",
          title: "SUMMIT Home",
          components: [{ hero: { headline: "Built for the storm.", image: { image: { url: "https://cdn/winter.webp" } } } }],
        },
      },
    ],
  },
  {
    uid: "rel_dec7",
    name: "Wild Vanoise launch",
    description: "",
    scheduledAt: "2026-12-07T11:00:00.000Z",
    scheduledMs: Date.parse("2026-12-07T11:00:00.000Z"),
    environment: "preview",
    itemCount: 19,
    summary: "1 story · 4 products",
    items: [
      {
        uid: "blt_s2",
        contentType: "story",
        locale: "en-us",
        version: 2,
        action: "publish",
        entry: {
          uid: "blt_s2",
          slug: "wild-vanoise",
          title: "Wild Vanoise",
          related_products: [{ uid: "blt_p1", _content_type_uid: "product" }],
        },
      },
    ],
  },
];

test("before Dec 1 returns base data untouched", () => {
  const res = applyTimelineReleases(BASE, RELEASES, Date.parse("2026-11-25T12:00:00.000Z"));
  assert.equal(res.activeReleases.length, 0);
  assert.equal(res.data.locales["en-us"].page[0].components[0].hero.headline, "Gear for Every Adventure");
  assert.equal(res.data.locales["en-us"].story.length, 1);
});

test("on Dec 1 swaps hero without showing Dec 7 story", () => {
  const res = applyTimelineReleases(BASE, RELEASES, Date.parse("2026-12-01T09:00:00.000Z"));
  assert.deepEqual(res.activeReleases.map((r) => r.uid), ["rel_dec1"]);
  assert.equal(res.data.locales["en-us"].page[0].components[0].hero.headline, "Built for the storm.");
  assert.equal(res.data.locales["en-us"].story.length, 1);
  assert.equal(res.changes["en-us:page:home"]?.kind, "updated");
  assert.equal(res.changes["en-us:page:home"]?.releaseName, "Winter Season Launch");
});

test("on Dec 7 applies both releases, resolves story references, and never mutates BASE", () => {
  const res = applyTimelineReleases(BASE, RELEASES, Date.parse("2026-12-07T12:00:00.000Z"));
  assert.deepEqual(res.activeReleases.map((r) => r.uid), ["rel_dec1", "rel_dec7"]);
  assert.equal(res.data.locales["en-us"].page[0].components[0].hero.headline, "Built for the storm.");
  assert.equal(res.data.locales["en-us"].story.length, 2);
  const vanoise = res.data.locales["en-us"].story[1];
  assert.equal(vanoise.slug, "wild-vanoise");
  assert.deepEqual(vanoise.related_products, [{ slug: "boots" }]);
  assert.equal(res.changes["en-us:story:wild-vanoise"]?.kind, "added");
  // Ensure BASE was never mutated (scrubbing backwards works cleanly)
  assert.equal(BASE.locales["en-us"].page[0].components[0].hero.headline, "Gear for Every Adventure");
  assert.equal(BASE.locales["en-us"].story.length, 1);
});

test("collectReleaseImageUrls extracts future image URLs for preloading", () => {
  assert.deepEqual(collectReleaseImageUrls(RELEASES), ["https://cdn/winter.webp"]);
});

test("computeReleaseDiffs produces chronological before->after field changes", () => {
  const diffs = computeReleaseDiffs(BASE, RELEASES, "en");
  assert.equal(diffs.length, 2);
  assert.equal(diffs[0].changes[0].area, "Hero");
  assert.equal(diffs[0].changes[0].before, "Gear for Every Adventure");
  assert.equal(diffs[0].changes[0].after, "Built for the storm.");
  assert.equal(diffs[1].changes[0].area, "Story");
  assert.equal(diffs[1].changes[0].kind, "added");
  assert.equal(diffs[1].changes[0].label, "Wild Vanoise");
});

test("computeMultiBrandDiffs diffs each brand against its own baseline without cross-contamination", () => {
  const maisonBase: StorefrontData = {
    brand: "maison",
    source: "contentstack-cma-baseline",
    note: "test",
    exported_at: "2026-11-22T20:00:00.000Z",
    locales: {
      "en-us": {
        site_settings: [],
        page: [
          {
            uid: "blt_maison_home",
            slug: "home",
            title: "MAISON Home",
            components: [{ hero: { headline: "Quiet luxury, crafted for now." } }],
          },
        ],
        product: [],
        collection: [],
        story: [],
        home_personalization: [],
      },
      "fr-fr": { site_settings: [], page: [], product: [], collection: [], story: [], home_personalization: [] },
      "de-de": { site_settings: [], page: [], product: [], collection: [], story: [], home_personalization: [] },
    },
  };

  const maisonRelease: TimelineRelease = {
    uid: "rel_maison_dec12",
    name: "MAISON Resort Capsule",
    description: "",
    scheduledAt: "2026-12-12T09:00:00.000Z",
    scheduledMs: Date.parse("2026-12-12T09:00:00.000Z"),
    environment: "preview",
    itemCount: 4,
    summary: "1 home page",
    brand: "maison",
    stackKey: "blt_test_maison",
    stackName: "maison-experience",
    items: [
      {
        uid: "blt_maison_home",
        contentType: "page",
        locale: "en-us",
        version: 3,
        action: "publish",
        entry: {
          uid: "blt_maison_home",
          slug: "home",
          title: "MAISON Home",
          components: [{ hero: { headline: "Timeless, in warm tones." } }],
        },
      },
    ],
  };

  const multi = computeMultiBrandDiffs(BASE, [...RELEASES, maisonRelease], "en", { maison: maisonBase });
  assert.equal(multi.length, 3);
  assert.deepEqual(
    multi.map((d) => d.release.uid),
    ["rel_dec1", "rel_dec7", "rel_maison_dec12"],
  );
  // SUMMIT release diffed against SUMMIT baseline
  assert.equal(multi[0].changes[0].before, "Gear for Every Adventure");
  assert.equal(multi[0].changes[0].after, "Built for the storm.");
  // MAISON release diffed against MAISON baseline (not SUMMIT's!)
  assert.equal(multi[2].changes[0].before, "Quiet luxury, crafted for now.");
  assert.equal(multi[2].changes[0].after, "Timeless, in warm tones.");
});

test("buildSignOffPackHtml escapes dynamic fields and includes Desktop/Mobile captures and manifest", () => {
  const diffs = computeReleaseDiffs(BASE, RELEASES, "en");
  const html = buildSignOffPackHtml({
    brand: {
      id: "summit",
      label: "SUMMIT",
      stackName: "summit-experience",
      stackKey: "blt_test_summit",
      accent: "#6C5CE7",
      storefrontUrl: "http://localhost:3002",
    },
    locale: "en",
    environment: "preview",
    generatedAtIso: "2026-11-22T23:00:00.000Z",
    title: "Winter Season <Launch>",
    subtitle: "Verify winter hero swap",
    beforeLabel: "Today (Live)",
    afterLabel: "Winter Season Launch",
    beforeAudienceLabel: "All Visitors",
    afterAudienceLabel: "Winter Adventurers",
    release: RELEASES[0],
    changes: diffs[0].changes,
    entries: diffs[0].entries,
    desktopBeforeDataUrl: "data:image/jpeg;base64,AAA",
    desktopAfterDataUrl: "data:image/jpeg;base64,BBB",
    mobileBeforeDataUrl: "data:image/jpeg;base64,CCC",
    mobileAfterDataUrl: "data:image/jpeg;base64,DDD",
  });
  assert.ok(html.includes("Winter Season &lt;Launch&gt;"));
  assert.ok(html.includes("Gear for Every Adventure"));
  assert.ok(html.includes("Built for the storm."));
  assert.ok(html.includes("data:image/jpeg;base64,AAA"));
  assert.ok(html.includes("data:image/jpeg;base64,DDD"));
  assert.ok(html.includes("Brand / Campaign Owner"));
  assert.ok(html.includes("Winter Adventurers"));
});

test("auditReleases flags workflow stage gate, stripped FR/DE accents, missing cover, and cross-release overlap", () => {
  const longUnaccentedFr = Array.from({ length: 120 }, () => "montagne vanoise randonnee hiver neige").join(" ");
  const sample: TimelineRelease[] = [
    {
      ...RELEASES[0],
      brand: "summit",
    },
    {
      uid: "rel_dec24",
      name: "Holiday Dispatch",
      description: "",
      scheduledAt: "2026-12-24T09:00:00.000Z",
      scheduledMs: Date.parse("2026-12-24T09:00:00.000Z"),
      environment: "preview",
      itemCount: 1,
      summary: "1 home page",
      brand: "summit",
      items: [
        {
          uid: "blt_home",
          contentType: "page",
          locale: "en-us",
          version: 6,
          action: "publish",
          entry: {
            uid: "blt_home",
            slug: "home",
            title: "SUMMIT Home",
            components: [{ hero: { headline: "Holiday", image: { image: { url: "https://cdn/winter.webp" } } } }],
          },
        },
      ],
    },
    {
      uid: "rel_vanoise",
      name: "Wild Vanoise launch",
      description: "",
      scheduledAt: "2026-12-07T11:00:00.000Z",
      scheduledMs: Date.parse("2026-12-07T11:00:00.000Z"),
      environment: "preview",
      itemCount: 2,
      summary: "1 story",
      brand: "summit",
      items: [
        {
          uid: "blt_story_v",
          contentType: "story",
          locale: "en-us",
          version: 2,
          action: "publish",
          workflowStage: { uid: "wf_rev", name: "Review" },
          entry: {
            uid: "blt_story_v",
            slug: "wild-vanoise",
            title: "Wild Vanoise",
            body: "This is an epic story without sources.",
          },
        },
        {
          uid: "blt_story_v",
          contentType: "story",
          locale: "fr-fr",
          version: 1,
          action: "publish",
          workflowStage: { uid: "wf_draft", name: "Draft" },
          entry: {
            uid: "blt_story_v",
            slug: "wild-vanoise",
            title: "Vanoise Sauvage",
            body: `${longUnaccentedFr}\n\n## Sources\n- https://example.org/vanoise`,
          },
        },
      ],
    },
  ];

  const audits = auditReleases(sample);

  // Overlapping Home page across Dec 1 and Dec 24 should trigger a conflict warning
  assert.equal(audits["rel_dec1"].status, "warnings");
  assert.ok(audits["rel_dec1"].findings.some((f) => f.category === "conflict" && f.detail.includes("Holiday Dispatch")));
  assert.equal(audits["rel_dec24"].status, "warnings");

  // Wild Vanoise should be BLOCKED with workflow, banned word, missing sources, stripped FR accents, and missing cover
  const van = audits["rel_vanoise"];
  assert.equal(van.status, "blocked");
  assert.ok(van.findings.some((f) => f.category === "workflow" && f.detail.includes("Review")));
  assert.ok(van.findings.some((f) => f.category === "workflow" && f.detail.includes("Draft")));
  assert.ok(van.findings.some((f) => f.category === "brand-check" && f.title.includes("Banned words")));
  assert.ok(van.findings.some((f) => f.category === "brand-check" && f.title.includes("Missing Sources")));
  assert.ok(van.findings.some((f) => f.category === "brand-check" && f.title.includes("Stripped FR accents")));
  assert.ok(van.findings.some((f) => f.category === "media" && f.title.includes("Missing story cover")));
});

test("diffTokens preserves shared words and groups contiguous changed phrases", () => {
  const res = diffTokens(
    "Explore gear and stories selected for your interests",
    "Start 2027 equipped for high-altitude winter tours & cold-weather trails",
  );
  assert.equal(res.changed, true);
  assert.deepEqual(res.left, [
    { text: "Explore gear and stories selected", changed: true },
    { text: " for ", changed: false },
    { text: "your interests", changed: true },
  ]);
  assert.deepEqual(res.right, [
    { text: "Start 2027 equipped", changed: true },
    { text: " for ", changed: false },
    { text: "high-altitude winter tours & cold-weather trails", changed: true },
  ]);

  const same = diffTokens("Summit Hike Pro Boots", "Summit Hike Pro Boots");
  assert.equal(same.changed, false);

  const price = diffTokens("€189.00", "€149.00");
  assert.equal(price.changed, true);
  assert.deepEqual(price.left, [{ text: "€189.00", changed: true }]);
  assert.deepEqual(price.right, [{ text: "€149.00", changed: true }]);
});

test("auditParityMatrix scores Brand x Locale cells and spots stripped accents, fallback media, and workflow blockers", () => {
  const unaccentedFr = Array.from({ length: 80 }, () => "montagne vanoise randonnee hiver neige").join(" ");
  const frBase: StorefrontData = {
    ...BASE,
    locales: {
      ...BASE.locales,
      "fr-fr": {
        site_settings: [],
        page: [
          {
            uid: "blt_home",
            slug: "home",
            title: "SUMMIT Home",
            components: [
              {
                hero: {
                  headline: "Gear for Every Adventure", // untranslated EN verbatim
                  image: { image: { url: "/presentation/summit/hero.jpg" }, alt: "" },
                },
              },
            ],
          },
        ],
        product: [],
        collection: [],
        story: [
          {
            uid: "blt_story_v",
            slug: "wild-vanoise",
            title: "Vanoise Sauvage",
            body: unaccentedFr,
          },
        ],
        home_personalization: [],
      },
      "de-de": BASE.locales["en-us"],
    },
  };

  const res = auditParityMatrix({
    baseData: frBase,
    brands: [
      {
        id: "summit",
        label: "SUMMIT",
        stackName: "summit-experience",
        stackKey: "blt_test_summit",
        accent: "#6C5CE7",
        storefrontUrl: "http://localhost:3002",
      },
    ],
    releases: [],
    includeScheduled: false,
  });

  assert.equal(res.cells.length, 3);
  const fr = res.byKey["summit:fr"];
  assert.ok(fr);
  assert.ok(fr.blockers >= 2, `expected >= 2 FR blockers, got ${fr.blockers}`);
  assert.ok(fr.issues.some((i) => i.title.includes("Stripped FR accents")));
  assert.ok(fr.issues.some((i) => i.title.includes("Untranslated hero headline")));
  assert.ok(fr.issues.some((i) => i.title.includes("Local fallback asset")));
  assert.ok(fr.score < 70, `expected warm/hot score for FR, got ${fr.score}`);
});
