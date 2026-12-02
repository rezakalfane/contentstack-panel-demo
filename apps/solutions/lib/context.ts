// Resolves /<stack>/<language>/... to the stack's config, its Contentstack locale and its content. Unknown stack or language: 404.
import { notFound } from "next/navigation";
import { getStore } from "./data.ts";
import { codeForSlug, localeSlugs } from "./locales.ts";
import { getSiteConfig } from "./registry.ts";
import { themeFor } from "./theme.ts";

export async function siteContext(stack: string, localeSlug: string) {
  const site = getSiteConfig(stack);
  if (!site) notFound();
  const cs = codeForSlug(site.locales, localeSlug);
  if (!cs) notFound();
  const data = await getStore(site);
  return { site, cs, slug: localeSlugs(site.locales)[cs], data, theme: themeFor(site.industry), base: `/${site.stack}/${localeSlugs(site.locales)[cs]}` };
}
