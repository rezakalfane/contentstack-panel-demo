import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { PublicCitation } from "../../lib/assistant/citations.ts";
import { answerMarkdown, conversationHtml, exportFilename } from "../../lib/assistant/export.ts";
import { citationHref, headingSlug } from "../../lib/assistant/section-link.ts";

const PAGE = "https://www.contentstack.com/docs/developers/apis/content-delivery-api";
const LABELS = { brand: "Launchpad EMEA · Agentic RAG", context: "Contentstack documentation", sources: "Sources", exported: "Exported", noLink: "no public link" };

describe("section links", () => {
  test("the slug is the heading in lower case with punctuation dropped", () => {
    assert.equal(headingSlug("Using OpenAPI Files"), "using-openapi-files");
    assert.equal(headingSlug("API conventions"), "api-conventions");
    assert.equal(headingSlug("Why `fetch()` & **more**?"), "why-fetch-more");
    assert.equal(headingSlug("???"), "");
  });
  test("a section path with a heading below the page's own opens the page at that heading", () => {
    assert.equal(citationHref({ title: "Content Delivery API Docs | Contentstack", section: "CDA - Introduction > Using OpenAPI Files", url: PAGE }), `${PAGE}#using-openapi-files`);
  });
  test("no anchor when there is none to make: a single segment, the page's own title, an existing fragment, no heading, no url", () => {
    assert.equal(citationHref({ title: "Create a Content Type | Contentstack", section: "Create a Content Type", url: PAGE }), PAGE, "a single segment is the page's top heading");
    assert.equal(citationHref({ title: "Create a Content Type | Contentstack", section: "Docs > Create a Content Type", url: PAGE }), PAGE, "the last heading is the title");
    assert.equal(citationHref({ title: "T", section: "A > B", url: `${PAGE}#x` }), `${PAGE}#x`);
    assert.equal(citationHref({ title: "T", section: "A > ???", url: PAGE }), PAGE);
    assert.equal(citationHref({ title: "T", url: PAGE }), PAGE);
    assert.equal(citationHref({ title: "T", section: "A > B" }), undefined);
  });
});

const CITES: PublicCitation[] = [
  { id: 1, title: "Content Delivery API Docs | Contentstack", section: "CDA > Base URL", url: PAGE },
  { id: 2, title: "Orphan page", section: "Intro" },
];

describe("copy as Markdown", () => {
  test("the text with its markers, then each source with its section and address, or the no-link note (never a path)", () => {
    assert.equal(
      answerMarkdown("Hello [1] and [2].", CITES, LABELS),
      `Hello [1] and [2].\n\n## Sources\n\n[1] Content Delivery API Docs | Contentstack (CDA > Base URL) · ${PAGE}#base-url\n[2] Orphan page (Intro) · no public link\n`,
    );
  });
});

describe("the printable page", () => {
  const turns = [
    { question: "What is the base URL?", answer: "It is **regional** [1].\n\n| a | b |\n| --- | --- |\n| 1 | 2 |", citations: [CITES[0]!] },
    { question: "And the other?", answer: "Orphan [2].", citations: [CITES[1]!] },
  ];
  const html = conversationHtml({ turns, labels: LABELS, lang: "en", date: "22/11/2026" });
  test("the documentation is the title, each question an h2 with its answer and its own sources", () => {
    assert.match(html, /<p class="brand">Launchpad EMEA · Agentic RAG<\/p><h1>Contentstack documentation<\/h1>/);
    assert.match(html, /<h2 class="q">What is the base URL\?<\/h2>/);
    assert.match(html, /<h2 class="q next">And the other\?<\/h2>/);
    assert.match(html, /<strong>regional<\/strong>/);
    assert.match(html, /<table>/);
    assert.equal((html.match(/<section class="sources">/g) ?? []).length, 2);
    assert.ok(html.includes(`href="${PAGE}#base-url"`));
    assert.ok(html.includes("no public link"));
  });
  test("a hostile answer or question comes out as text: no script, no image, no unsafe link", () => {
    const bad = conversationHtml({
      turns: [{ question: '<img src=x onerror="alert(1)">', answer: '<script>alert(1)</script>\n\n[click](javascript:alert(2)) ![p](http://evil.example/x.png)', citations: [{ id: 1, title: "<b>t</b>", url: "https://www.contentstack.com/docs/x" }] }],
      labels: LABELS, lang: 'en"><script>', date: "d",
    });
    const body = bad.slice(bad.indexOf("<main"));
    assert.ok(!/<script|<img|onerror=/i.test(body.replace(/&lt;[^]*?&gt;/g, "")), "no live tag");
    assert.ok(!/href="javascript:/i.test(bad));
    assert.match(bad, /<html lang="en">/);
    assert.match(bad, /Content-Security-Policy" content="default-src 'none'/);
  });
});

describe("file names", () => {
  test("short, safe, never empty, never a path", () => {
    assert.equal(exportFilename("What is a content type?", "pdf"), "What-is-a-content-type.pdf");
    assert.equal(exportFilename("../../etc/passwd", "pdf"), "etc-passwd.pdf");
    assert.equal(exportFilename("", "pdf"), "answer.pdf");
  });
});
