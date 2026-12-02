import Link from "next/link";
import { CS_LOCALE, LOCALE_LABEL, LOCALES, bucket, href, launchpadUrl, type Locale, type StorefrontData } from "@storefront/core";

export function Header({ data, locale, path }: { data: StorefrontData; locale: Locale; path: string }) {
  const settings = bucket(data, locale, "site_settings")[0] ?? {};
  return (
    <header className="topbar">
      <nav className="nav">
        {(settings.navigation ?? []).slice(0, 3).map((n: { label: string }) => <Link key={n.label} href={href(locale, "/collections")}>{n.label}</Link>)}
      </nav>
      <Link className="brand" href={href(locale, "/")}>{settings.brand_name ?? "MAISON"}</Link>
      <div className="lang">
        {LOCALES.map((l) => (
          <Link key={l} href={path.replace(/^\/(en|fr|de)/, `/${l}`)} aria-current={l === locale ? "true" : "false"} lang={CS_LOCALE[l]}>{LOCALE_LABEL[l]}</Link>
        ))}
      </div>
    </header>
  );
}

export function Footer({ data, locale }: { data: StorefrontData; locale: Locale }) {
  const settings = bucket(data, locale, "site_settings")[0] ?? {};
  return (
    <footer className="footer">
      <div>
        <strong>{settings.brand_name}</strong>
        <p>{settings.footer_copy}</p>
        <a href={launchpadUrl()}>Back to Launchpad EMEA</a>
      </div>
      {(settings.footer_columns ?? []).map((col: { title: string; links: { label: string }[] }) => (
        <div key={col.title}><b style={{ color: "#171412", fontWeight: 400 }}>{col.title}</b>{col.links.map((l) => <div key={l.label} style={{ marginTop: 6 }}>{l.label}</div>)}</div>
      ))}
      <div className="legal">{settings.footer_legal}</div>
    </footer>
  );
}
