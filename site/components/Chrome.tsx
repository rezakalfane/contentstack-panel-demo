import Link from "next/link";
import { AskButton } from "./assistant/AskButton";
import { Dropdown } from "./Dropdown";
import { MobileMenu, ProductsMenu } from "./ProductNav";
import { LocaleLink, PersonaLink } from "./SubpathLinks";
import { toNavItems, type NavLinkItem } from "@/lib/nav";
import { conversionAttr } from "./ui";
import { t } from "@/lib/i18n";
import { LOCALE_LABEL, LOCALES, localHref, type Locale } from "@/lib/locales";
import { PERSONAS, type Persona } from "@/lib/personas";
import type { Announcement, SiteSettings } from "@/lib/content/types";
import { cslp } from "./ui";

export function AnnouncementBar({ a, locale }: { a: Announcement | null; locale: Locale }) {
  if (!a?.text) return null;
  return (
    <Link href={localHref(locale, a.href)} data-pz-slot="announcement" className="block bg-mint px-4 py-2 text-center text-sm font-medium text-ink hover:underline" {...cslp(a, "text")}>
      {a.text}
    </Link>
  );
}

export function Header({ settings, locale, persona, previewQuery = "", pzStatus = "simulated", products = [] }: { settings: SiteSettings | null; locale: Locale; persona: Persona; previewQuery?: string; pzStatus?: string; products?: { title: string; url: string }[] }) {
  const d = t(locale);
  const productLinks: NavLinkItem[] = toNavItems(locale, products);
  // The Solution Builder link is added in code (not in the CMS navigation), so the Launchpad stack stays untouched.
  const builderLink: NavLinkItem = { label: "Solution Builder", href: localHref(locale, "/solution-builder") };
  // "Tiers" is hidden here in code: it is still in the CMS navigation, which this change does not write to.
  const navItems = (settings?.navigation ?? []).filter((n) => !/tiers/i.test(`${n.href ?? ""} ${n.label ?? ""}`));
  const mainLinks: NavLinkItem[] = [...toNavItems(locale, navItems), builderLink];
  // Inside the Live Preview / Visual Editor iframe, keep the preview params on persona and locale switches (audit G6).
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink text-paper [transform:translateZ(0)]">
      {/* Utility row, aligned right: Solution Builder, Ask AI, persona, language, call to action. */}
      <div className="border-b border-white/10">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-end gap-2 px-3 py-2.5 text-xs sm:gap-2.5 sm:px-6">
          <Link href={builderLink.href} className="whitespace-nowrap rounded-full px-2.5 py-0.5 font-semibold text-ameth-light ring-1 ring-ameth/40 hover:bg-ameth/15">{builderLink.label}</Link>
          <AskButton />
          <Dropdown className="relative">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-full bg-ameth-dark px-2.5 py-0.5">
              <span className="h-1.5 w-1.5 rounded-full bg-mint" aria-hidden />
              <span><span className="hidden sm:inline">{d.viewingAs}: </span><strong data-persona-label>{persona.name}</strong></span>
            </summary>
            <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-md border border-venus-border bg-white text-venus-ink shadow-xl">
              <div className="border-b border-venus-border bg-venus-subtle px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-venus-muted">{d.persona}</p>
                  <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${pzStatus === "active" || pzStatus === "live" ? "border-venus-success-bd bg-venus-success-bg text-venus-success-fg" : "border-venus-tint-border bg-venus-tint text-venus-primary"}`}>
                    Personalize: {pzStatus}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-snug text-venus-muted">{d.personaNote}</p>
              </div>
              <ul className="space-y-1 p-2">
                {PERSONAS.map((p) => (
                  <li key={p.id}>
                    {/* Plain <a>: a full page load re-renders the shared layout (header) and stores the Personalize cookies.
                        A client-side <Link> only re-renders the page when the query changes, leaving the header stale. */}
                    <PersonaLink locale={locale} personaId={p.id} personaName={p.name} previewQuery={previewQuery} current={p.id === persona.id}
                      className="group flex items-center gap-3 rounded px-3 py-2 transition-colors hover:bg-venus-subtle aria-[current=true]:bg-venus-tint aria-[current=true]:ring-1 aria-[current=true]:ring-venus-tint-border">
                      <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded bg-venus-subtle text-xs font-bold text-venus-muted group-aria-[current=true]:bg-venus-primary group-aria-[current=true]:text-white">
                        {p.name.charAt(0)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold leading-tight text-venus-ink group-aria-[current=true]:text-venus-primary">{p.name}</span>
                        <span className="block text-xs leading-snug text-venus-muted">{p.label}</span>
                      </span>
                      <span aria-hidden className="invisible font-bold text-venus-primary group-aria-[current=true]:visible">✓</span>
                    </PersonaLink>
                  </li>
                ))}
              </ul>
            </div>
          </Dropdown>
          <Dropdown className="relative">
            <summary className="cursor-pointer list-none rounded-full px-2.5 py-0.5 ring-1 ring-white/20" aria-label={d.language}>{locale.toUpperCase()}</summary>
            <div className="absolute right-0 z-50 mt-2 w-44 space-y-1 rounded-md border border-venus-border bg-white p-1.5 text-venus-ink shadow-xl">
              {LOCALES.map((l) => (
                <LocaleLink key={l} target={l} previewQuery={previewQuery} current={l === locale}
                  className="group flex items-center justify-between rounded px-2.5 py-1.5 text-[13px] transition-colors hover:bg-venus-subtle aria-[current=true]:bg-venus-tint aria-[current=true]:font-semibold aria-[current=true]:text-venus-primary">
                  {LOCALE_LABEL[l]}
                  <span aria-hidden className="invisible font-bold text-venus-primary group-aria-[current=true]:visible">✓</span>
                </LocaleLink>
              ))}
            </div>
          </Dropdown>
          {settings?.header_cta?.label && (
            <Link href={localHref(locale, settings.header_cta.href)} {...conversionAttr(settings.header_cta.href)} className="hidden whitespace-nowrap rounded-full bg-ameth px-3 py-0.5 font-semibold text-ink hover:bg-ameth-light sm:inline-block">
              {settings.header_cta.label}
            </Link>
          )}
        </div>
      </div>
      {/* Main row: brand and navigation. */}
      <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-3 py-4 sm:gap-6 sm:px-6">
        <Link href={`/${locale}`} className="flex items-center gap-2">
          <span className="inline-block h-6 w-6 rounded-full bg-ameth" aria-hidden />
          <span className="display whitespace-nowrap text-xl sm:text-2xl">{settings?.title ?? "Launchpad EMEA"}</span>
        </Link>
        <nav className="hidden flex-1 items-center gap-6 text-sm lg:flex">
          {navItems.map((n, i) => (
            <Link key={i} href={localHref(locale, n.href)} className="whitespace-nowrap text-paper/80 hover:text-paper">{n.label}</Link>
          ))}
          <ProductsMenu label={d.products} items={productLinks} />
        </nav>
        <div className="ml-auto lg:hidden">
          <MobileMenu menuLabel={d.menu} navLabel={d.mainNavigation} productsLabel={d.products} links={mainLinks} products={productLinks} />
        </div>
      </div>
    </header>
  );
}

export function Footer({ settings, mode, locale = "en" }: { settings: SiteSettings | null; mode: string; locale?: Locale }) {
  return (
    <footer className="mt-auto bg-ink text-paper/70">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-10 text-sm sm:px-6 md:flex-row md:justify-between">
        <div>
          <p className="display text-2xl text-paper">{settings?.title}</p>
          <p className="mt-1">{settings?.tagline}</p>
        </div>
        <div className="max-w-md">
          <p {...cslp(settings ?? undefined, "footer_text")}>{settings?.footer_text}</p>
          <p className="mt-2 text-xs text-paper/50">Data: {mode === "live" ? "Contentstack (live)" : "fixtures (offline)"} · <a href="/llms.txt" className="underline">llms.txt</a> · <Link href={localHref(locale, "/solution-builder")} className="underline">Solution Builder</Link></p>
        </div>
      </div>
    </footer>
  );
}
