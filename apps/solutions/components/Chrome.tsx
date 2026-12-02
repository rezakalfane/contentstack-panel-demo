import Link from "next/link";
import { bucket, type Entry } from "@/lib/content";
import { languageName, localeSlugs } from "@/lib/locales";
import type { Site } from "@/lib/registry";
import type { StorefrontData } from "@storefront/core";
import { LanguageSwitch } from "./LanguageSwitch";

export function Header({ site, data, cs, slug }: { site: Site; data: StorefrontData; cs: string; slug: string }) {
  const settings = bucket(data, cs, "site_settings")[0] ?? {};
  const slugs = localeSlugs(site.locales);
  const base = `/${site.stack}/${slug}`;
  return (
    <header className="topbar">
      <Link className="brand" href={base} {...((settings.$?.brand_name as Record<string, string>) ?? {})}>{settings.brand_name ?? site.brand}</Link>
      <nav className="nav">
        {(settings.navigation ?? []).slice(0, 5).map((n: { label: string; href?: string }, i: number) => (
          <Link key={`${n.label}-${i}`} href={`${base}${n.href?.startsWith("#") ? n.href : ""}`}>{n.label}</Link>
        ))}
      </nav>
      <LanguageSwitch stack={site.stack} current={slug} options={site.locales.map((c) => ({ slug: slugs[c], label: languageName(c), code: c }))} />
      <Link className="gallerylink" href="/">All stacks</Link>
    </header>
  );
}

export function Footer({ site, data, cs }: { site: Site; data: StorefrontData; cs: string }) {
  const settings = bucket(data, cs, "site_settings")[0] ?? {};
  const builder = process.env.NEXT_PUBLIC_SOLUTION_BUILDER_URL ?? "http://localhost:3000/en/solution-builder";
  return (
    <footer className="footer">
      <div>
        <strong {...((settings.$?.brand_name as Record<string, string>) ?? {})}>{settings.brand_name ?? site.brand}</strong>
        <p className="muted" {...((settings.$?.footer_copy as Record<string, string>) ?? {})}>{settings.footer_copy}</p>
        <div className="note">{site.demo ? "Demo stack read through the generic storefront (read-only)." : `Sample site for ${site.client || site.brand}: AI-generated content from the Solution Builder.`} <a href={builder} style={{ textDecoration: "underline" }}>Open the Solution Builder</a></div>
      </div>
      {(settings.footer_columns ?? []).map((col: Entry) => (
        <div key={col.title}><b>{col.title}</b>{(col.links ?? []).map((l: Entry) => <div key={l.label} className="muted" style={{ marginTop: 6 }}>{l.label}</div>)}</div>
      ))}
      <div className="legal">{settings.footer_legal}</div>
    </footer>
  );
}
