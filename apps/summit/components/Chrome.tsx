import Link from "next/link";
import { CS_LOCALE, LOCALE_LABEL, LOCALES, bucket, href, launchpadUrl, type Locale, type StorefrontData } from "@storefront/core";

// Navigation anchors in the content point at the homepage sections; map them to real routes.
function navTarget(locale: Locale, target: string): string {
  if (target.includes("#collections")) return href(locale, "/collections");
  if (target.includes("#products")) return href(locale, "/products");
  return href(locale, "/");
}

export function Header({ data, locale, path }: { data: StorefrontData; locale: Locale; path: string }) {
  const settings = bucket(data, locale, "site_settings")[0] ?? {};
  return (
    <header className="topbar">
      <Link className="brand" href={href(locale, "/")}>{settings.brand_name ?? "SUMMIT"}</Link>
      <nav className="nav">
        {(settings.navigation ?? []).map((n: { label: string; href: string }) => (
          <Link key={n.label} href={navTarget(locale, n.href)}>{n.label}</Link>
        ))}
      </nav>
      <div className="lang">
        {LOCALES.map((l) => (
          <Link key={l} href={path.replace(/^\/(en|fr|de)/, `/${l}`)} aria-current={l === locale ? "true" : "false"} lang={CS_LOCALE[l]}>
            {LOCALE_LABEL[l]}
          </Link>
        ))}
        <a href={launchpadUrl()} style={{ marginLeft: 16, fontSize: 13, fontWeight: 700 }}>Launchpad EMEA</a>
      </div>
    </header>
  );
}

export function Footer({ data, locale }: { data: StorefrontData; locale: Locale }) {
  const settings = bucket(data, locale, "site_settings")[0] ?? {};
  return (
    <footer className="footer">
      <div>
        <div className="brand">{settings.brand_name}</div>
        <p style={{ color: "#c9d0ea", maxWidth: 320 }}>{settings.footer_copy}</p>
        <a href={launchpadUrl()}>← Back to Launchpad EMEA</a>
      </div>
      {(settings.footer_columns ?? []).map((col: { title: string; links: { label: string }[] }) => (
        <div key={col.title}>
          <strong>{col.title}</strong>
          {col.links.map((l) => <div key={l.label} style={{ color: "#c9d0ea", marginTop: 8 }}>{l.label}</div>)}
        </div>
      ))}
      <div className="legal">{settings.footer_legal}</div>
    </footer>
  );
}
