import type { PublicCitation } from "./citations.ts";

// The address of a source's section on the documentation page: the page URL plus the section heading as a fragment
// (https://www.contentstack.com/docs/…/content-delivery-api#using-openapi-files). Derived, never read from the site, so a heading the site
// names differently still opens the page (at the top). `url` itself stays the page address: this is only used to build links.

/** "Using OpenAPI Files" -> "using-openapi-files". Letters of any language are kept. Empty when nothing is left. */
export function headingSlug(heading: string): string {
  return heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

/** A page title without its site suffix: "Create a Content Type | Contentstack" -> "Create a Content Type". */
const bare = (title: string) => title.replace(/\s*\|\s*[^|]*$/, "").trim();

/**
 * The link for a source: the page URL, opened at the section when the section path has a heading below the page's own (two or more segments:
 * a single segment is the page's top heading, which the site does not anchor). Unchanged when the address already has a fragment or the
 * last heading is the page's title. Undefined when the source has no public URL.
 */
export function citationHref(c: Pick<PublicCitation, "title" | "section" | "url">): string | undefined {
  if (!c.url) return undefined;
  if (c.url.includes("#")) return c.url;
  const parts = (c.section ?? "").split(">").map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return c.url;
  const heading = parts[parts.length - 1]!;
  const slug = headingSlug(heading);
  if (!slug || slug === headingSlug(bare(c.title))) return c.url;
  return `${c.url}#${slug}`;
}
