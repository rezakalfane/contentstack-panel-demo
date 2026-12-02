import Link from "next/link";
import { CS_LOCALE, LOCALE_LABEL, LOCALES, bucket, href, launchpadUrl, type Locale, type StorefrontData } from "@storefront/core";

export function Header({ data, locale, path }: { data: StorefrontData; locale: Locale; path: string }) {
  const settings = bucket(data, locale, "site_settings")[0] ?? {};
  return (
    <header className="topbar">
      <Link className="brand" href={href(locale, "/")}>{settings.brand_name ?? "VOLT"}</Link>
      <nav className="nav">
        {(settings.navigation ?? []).map((n: { label: string }) => <Link key={n.label} href={href(locale, "/products")}>{n.label}</Link>)}
      </nav>
      <div className="lang">
        {LOCALES.map((l) => (
          <Link key={l} href={path.replace(/^\/(en|fr|de)/, `/${l}`)} aria-current={l === locale ? "true" : "false"} lang={CS_LOCALE[l]}>{LOCALE_LABEL[l]}</Link>
        ))}
        <a href={launchpadUrl()} style={{ marginLeft: 16, fontSize: 12, color: "#c7ff00" }}>Launchpad ↗</a>
      </div>
    </header>
  );
}

export function Footer({ data, locale }: { data: StorefrontData; locale: Locale }) {
  const settings = bucket(data, locale, "site_settings")[0] ?? {};
  return (
    <footer className="footer">
      <div>
        <b>{settings.brand_name}</b>
        <p>{settings.footer_copy}</p>
        <a href={launchpadUrl()} style={{ color: "#c7ff00" }}>← Back to Launchpad EMEA</a>
      </div>
      {(settings.footer_columns ?? []).map((col: { title: string; links: { label: string }[] }) => (
        <div key={col.title}><b>{col.title}</b>{col.links.map((l) => <div key={l.label} style={{ marginTop: 6 }}>{l.label}</div>)}</div>
      ))}
      <div className="legal">{settings.footer_legal}</div>
    </footer>
  );
}
