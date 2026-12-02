"use client";

import { useEffect, useMemo, useState } from "react";
import {
  assetUrl,
  bucket,
  CS_LOCALE,
  LOCALES,
  LOCALE_LABEL,
  money,
  uiStrings,
  type Entry,
  type Locale,
  type StorefrontData,
} from "@storefront/core";
import { BRAND_AUDIENCES, personalizeHome, type PzState } from "@storefront/core/src/personalization";
import {
  applyTimelineReleases,
  type BrandId,
  type TimelineApiResponse,
  type TimelineRelease,
} from "@/lib/timeline-types";

function fmtShort(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(iso));
}

function sameBlock(a: unknown, b: unknown) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

export function BrandPreviewClient({
  brand,
  baseData,
  locale,
  pzState,
  initialShowDiff = false,
}: {
  brand: Exclude<BrandId, "summit">;
  baseData: StorefrontData;
  locale: Locale;
  pzState: PzState;
  initialShowDiff?: boolean;
}) {
  const [releases, setReleases] = useState<TimelineRelease[]>([]);
  const [loading, setLoading] = useState(true);
  const [atMs, setAtMs] = useState<number | null>(null);
  const [showDiff, setShowDiff] = useState(initialShowDiff);

  // Initial URL parse + compare handshake with ReleaseCompare parent
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      setShowDiff(sp.get("diff") === "1");
      const fromUrl = sp.get("at");
      if (fromUrl) {
        const parsed = Date.parse(fromUrl);
        if (!Number.isNaN(parsed)) setAtMs(parsed);
      }
      window.parent?.postMessage(
        { type: "summit:compare-hello", side: sp.get("side") || "", brand },
        window.location.origin,
      );
    } catch {
      /* ignore */
    }

    // Fallback fetch in case this route is opened directly or postMessage didn't arrive yet
    let cancelled = false;
    fetch("/api/timeline?scope=all", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<TimelineApiResponse>) : null))
      .then((json) => {
        if (cancelled || !json?.enabled) return;
        const mine = json.releases.filter((r) => r.brand === brand);
        setReleases((prev) => (prev.length ? prev : mine));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [brand]);

  // Instant 0ms release updates from ReleaseCompare via same-origin postMessage
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data;
      if (msg && msg.type === "summit:set-at") {
        if (Array.isArray(msg.releases) && msg.releases.length > 0) {
          const mine = (msg.releases as TimelineRelease[]).filter((r) => r.brand === brand);
          if (mine.length > 0) setReleases(mine);
          setLoading(false);
        }
        setAtMs(typeof msg.atMs === "number" ? msg.atMs : null);
        if (typeof msg.showDiff === "boolean") setShowDiff(msg.showDiff);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [brand]);

  // Signal parent once releases are applied and rendered
  useEffect(() => {
    if (loading) return;
    const side = new URLSearchParams(window.location.search).get("side") || "";
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.documentElement.dataset.compareReady = "true";
        window.parent?.postMessage({ type: "summit:compare-ready", side, brand }, window.location.origin);
      });
    });
    return () => cancelAnimationFrame(id);
  }, [loading, atMs, releases, brand]);

  const resolved = useMemo(
    () => applyTimelineReleases(baseData, releases, atMs),
    [baseData, releases, atMs],
  );

  const data = resolved.data;
  const settings = bucket(data, locale, "site_settings")[0] ?? {};
  const page = bucket(data, locale, "page")[0];
  const basePage = bucket(baseData, locale, "page")[0];
  if (!page) return null;

  const collections = bucket(data, locale, "collection");
  const products = bucket(data, locale, "product");
  const stories = bucket(data, locale, "story");
  const strings = uiStrings(data, locale);
  const blocks: Record<string, any> = Object.assign({}, ...(page.components ?? []));
  const baseBlocks: Record<string, any> = Object.assign({}, ...(basePage?.components ?? []));

  const defaultFeatured = brand === "maison" ? products.slice(0, 3) : products.slice(0, 4);
  const ph = personalizeHome({
    data,
    locale,
    hero: blocks.hero,
    products,
    defaultFeatured,
    state: pzState,
  });

  const csLoc = CS_LOCALE[locale];
  const pageChange =
    resolved.changes[`${csLoc}:page:${page.slug}`] ??
    resolved.changes[`${csLoc}:page:${page.uid}`];
  const audienceName = ph.personalized
    ? BRAND_AUDIENCES[brand]?.find((a) => a.key === pzState.audience)?.name ?? pzState.audience
    : null;

  const heroChanged =
    showDiff && ((!!pageChange && !sameBlock(blocks.hero, baseBlocks.hero)) || Boolean(audienceName));
  const heroBadge = audienceName
    ? `Personalize · ${audienceName}`
    : pageChange
      ? `Updated · ${pageChange.releaseName} (${fmtShort(pageChange.scheduledAt)})`
      : null;

  const gridHighlight = showDiff && Boolean(audienceName);
  const gridBadge = gridHighlight && audienceName ? `Personalize · ${audienceName}` : null;

  const featuredStory = stories.find((s) => s.slug === blocks.story_feature?.story?.slug) ?? stories[0];
  const heroBlock: Entry | undefined = ph.hero ?? blocks.hero;
  const heroImg = heroBlock ? assetUrl(heroBlock.image?.image) : null;

  if (brand === "maison") {
    return (
      <>
        <header className="topbar">
          <nav className="nav">
            {(settings.navigation ?? []).slice(0, 3).map((n: { label: string }) => (
              <a key={n.label} href="#collections" onClick={(e) => e.preventDefault()}>
                {n.label}
              </a>
            ))}
          </nav>
          <a className="brand" href="#top" onClick={(e) => e.preventDefault()}>
            {settings.brand_name ?? "MAISON"}
          </a>
          <div className="lang">
            {LOCALES.map((l) => (
              <a
                key={l}
                href={`#${l}`}
                onClick={(e) => e.preventDefault()}
                aria-current={l === locale ? "true" : "false"}
                lang={CS_LOCALE[l]}
              >
                {LOCALE_LABEL[l]}
              </a>
            ))}
          </div>
        </header>

        <main>
          {heroBlock && (
            <div className={heroChanged ? "tt-diff-ring" : undefined} style={{ position: "relative" }}>
              {heroChanged && heroBadge && <div className="tt-diff-tag">{heroBadge}</div>}
              <section className="hero">
                <div>
                  <div className="eyebrow">{heroBlock.eyebrow}</div>
                  <h1 style={{ whiteSpace: "pre-line" }}>
                    {heroBlock.headline}
                    {heroBlock.headline_accent ? `\n${heroBlock.headline_accent}` : ""}
                  </h1>
                  <p>{heroBlock.subtitle}</p>
                  <a className="cta solid" href="#products" onClick={(e) => e.preventDefault()}>
                    {heroBlock.cta_primary?.label}
                  </a>
                </div>
                {heroImg && <img src={heroImg} alt={heroBlock.image?.alt ?? ""} />}
              </section>
            </div>
          )}

          {blocks.collection_tiles && (
            <section className="section">
              <div className="eyebrow">{blocks.collection_tiles.kicker}</div>
              <h2>{blocks.collection_tiles.title}</h2>
              <div className="collection-cards">
                {collections.map((c, i) => (
                  <a key={c.slug} href="#collection" onClick={(e) => e.preventDefault()} className="collection-card">
                    {assetUrl(c.image?.image) && <img src={assetUrl(c.image?.image)!} alt={c.image?.alt ?? c.title} />}
                    <div className="meta">
                      <span className="n">{String(i + 1).padStart(2, "0")}</span>
                      <span className="t">{c.title}</span>
                      <span className="n">→</span>
                    </div>
                  </a>
                ))}
              </div>
            </section>
          )}

          {blocks.product_grid && (
            <div className={gridHighlight ? "tt-diff-ring" : undefined} style={{ position: "relative" }}>
              {gridHighlight && gridBadge && (
                <div className="tt-diff-tag" style={{ top: 88, right: "6%" }}>
                  {gridBadge}
                </div>
              )}
              <section className="section">
                <div className="eyebrow">{blocks.product_grid.kicker}</div>
                <h2>{blocks.product_grid.title}</h2>
                <div className="products">
                  {ph.featured.map((p) => (
                    <a key={p.slug} href="#product" onClick={(e) => e.preventDefault()} className="product">
                      {assetUrl(p.image?.image) && <img src={assetUrl(p.image?.image)!} alt={p.image?.alt ?? p.title} />}
                      <div className="name">{p.title}</div>
                      <div className="price">{money(p.price_amount, p.price_currency, locale) ?? ""}</div>
                    </a>
                  ))}
                </div>
              </section>
            </div>
          )}

          {blocks.story_feature && featuredStory && (
            <section className="spread">
              <div>
                <div className="eyebrow">{featuredStory.kicker}</div>
                <h2>{featuredStory.title}</h2>
                <p style={{ color: "#756e69" }}>{featuredStory.summary}</p>
                <a className="cta" href="#story" onClick={(e) => e.preventDefault()}>
                  {featuredStory.cta?.label}
                </a>
              </div>
              {assetUrl(featuredStory.cover?.image) && (
                <img src={assetUrl(featuredStory.cover?.image)!} alt={featuredStory.cover?.alt ?? featuredStory.title} />
              )}
            </section>
          )}

          {blocks.platform_showcase && (
            <section className="section">
              <div className="eyebrow">{blocks.platform_showcase.eyebrow}</div>
              <h2>{blocks.platform_showcase.title}</h2>
              <div className="values">
                {(blocks.platform_showcase.features ?? []).map((f: Entry, idx: number) => (
                  <div key={`${f.title ?? "f"}-${idx}`}>
                    <b>{f.title}</b>
                    <p>{f.copy}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>

        <footer className="footer">
          <div>
            <strong>{settings.brand_name}</strong>
            <p>{settings.footer_copy}</p>
          </div>
          {(settings.footer_columns ?? []).map((col: { title: string; links: { label: string }[] }) => (
            <div key={col.title}>
              <b style={{ color: "#171412", fontWeight: 400 }}>{col.title}</b>
              {col.links.map((l) => (
                <div key={l.label} style={{ marginTop: 6 }}>
                  {l.label}
                </div>
              ))}
            </div>
          ))}
          <div className="legal">{settings.footer_legal}</div>
        </footer>
      </>
    );
  }

  // VOLT storefront layout (exact apps/volt markup + globals.css)
  return (
    <>
      <header className="topbar">
        <a className="brand" href="#top" onClick={(e) => e.preventDefault()}>
          {settings.brand_name ?? "VOLT"}
        </a>
        <nav className="nav">
          {(settings.navigation ?? []).map((n: { label: string }) => (
            <a key={n.label} href="#products" onClick={(e) => e.preventDefault()}>
              {n.label}
            </a>
          ))}
        </nav>
        <div className="lang">
          {LOCALES.map((l) => (
            <a
              key={l}
              href={`#${l}`}
              onClick={(e) => e.preventDefault()}
              aria-current={l === locale ? "true" : "false"}
              lang={CS_LOCALE[l]}
            >
              {LOCALE_LABEL[l]}
            </a>
          ))}
        </div>
      </header>

      <main>
        {heroBlock && (
          <div className={heroChanged ? "tt-diff-ring" : undefined} style={{ position: "relative" }}>
            {heroChanged && heroBadge && <div className="tt-diff-tag">{heroBadge}</div>}
            <section className={heroImg ? "hero hero-bg" : "hero"}>
              {heroImg && <img className="bg" src={heroImg} alt="" aria-hidden="true" />}
              <div>
                <div className="eyebrow">{heroBlock.eyebrow}</div>
                <h1>
                  {heroBlock.headline}
                  {heroBlock.headline_accent && (
                    <>
                      <br />
                      <em>{heroBlock.headline_accent}</em>
                    </>
                  )}
                </h1>
                <p>{heroBlock.subtitle}</p>
                <a className="btn" href="#products" onClick={(e) => e.preventDefault()}>
                  {heroBlock.cta_primary?.label}
                </a>
                {heroBlock.cta_secondary?.label && (
                  <a className="btn line" href="#collections" onClick={(e) => e.preventDefault()}>
                    {heroBlock.cta_secondary.label}
                  </a>
                )}
              </div>
              {heroImg && <img src={heroImg} alt={heroBlock.image?.alt ?? ""} />}
            </section>
          </div>
        )}

        {blocks.collection_tiles && (
          <section className="section">
            <div className="eyebrow">{blocks.collection_tiles.kicker}</div>
            <h2>{blocks.collection_tiles.title}</h2>
            <div className="chips">
              {collections.map((c) => (
                <a key={c.slug} className="chip" href="#collection" onClick={(e) => e.preventDefault()}>
                  {assetUrl(c.image?.image) && <img src={assetUrl(c.image?.image)!} alt={c.image?.alt ?? c.title} />}
                  {c.title}
                </a>
              ))}
            </div>
          </section>
        )}

        {blocks.product_grid && (
          <div className={gridHighlight ? "tt-diff-ring" : undefined} style={{ position: "relative" }}>
            {gridHighlight && gridBadge && (
              <div className="tt-diff-tag" style={{ top: 52, right: "4%" }}>
                {gridBadge}
              </div>
            )}
            <section className="section">
              <div className="eyebrow">{blocks.product_grid.kicker}</div>
              <h2>{blocks.product_grid.title}</h2>
              <div className="sheets">
                {ph.featured.map((p) => (
                  <a key={p.slug} href="#product" onClick={(e) => e.preventDefault()} className="sheet">
                    {assetUrl(p.image?.image) && <img src={assetUrl(p.image?.image)!} alt={p.image?.alt ?? p.title} />}
                    <div className="bar">
                      <span>{p.brand_attributes?.component_category ?? ""}</span>
                      <span>{p.brand_attributes?.manufacturer ?? ""}</span>
                    </div>
                    <div className="body">
                      <h3>{p.title}</h3>
                      <div className="price">{money(p.price_amount, p.price_currency, locale) ?? strings.currency ?? ""}</div>
                    </div>
                  </a>
                ))}
              </div>
            </section>
          </div>
        )}

        {blocks.assistant_panel && (
          <section className="section">
            <div className="assist">
              <div className="panel">
                <div className="eyebrow">{blocks.assistant_panel.eyebrow}</div>
                <h2 style={{ fontSize: 30, fontWeight: 950, margin: "10px 0" }}>{blocks.assistant_panel.title}</h2>
                <p style={{ color: "#a5b1c7" }}>{blocks.assistant_panel.copy}</p>
                <ul style={{ color: "#dfe6f5", paddingLeft: 18 }}>
                  {(blocks.assistant_panel.points ?? []).map((pt: string) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
              </div>
              <div className="panel">
                <div className="eyebrow">{blocks.assistant_panel.secondary_eyebrow}</div>
                <h2 style={{ fontSize: 24, fontWeight: 900, margin: "10px 0" }}>
                  {blocks.assistant_panel.secondary_title}
                </h2>
                <p style={{ color: "#a5b1c7" }}>{blocks.assistant_panel.demo_response}</p>
              </div>
            </div>
          </section>
        )}

        {blocks.story_feature && featuredStory && (
          <section className="feature">
            <div className="panel">
              <div className="eyebrow">{featuredStory.kicker}</div>
              <h2 style={{ fontSize: 34, fontWeight: 950, letterSpacing: "-.03em", margin: "10px 0" }}>
                {featuredStory.title}
              </h2>
              <p style={{ color: "#a5b1c7" }}>{featuredStory.summary}</p>
              <a className="btn" href="#story" onClick={(e) => e.preventDefault()}>
                {featuredStory.cta?.label}
              </a>
            </div>
            {assetUrl(featuredStory.cover?.image) && (
              <img src={assetUrl(featuredStory.cover?.image)!} alt={featuredStory.cover?.alt ?? featuredStory.title} />
            )}
          </section>
        )}

        {blocks.platform_showcase && (
          <section className="section">
            <div className="eyebrow">{blocks.platform_showcase.eyebrow}</div>
            <h2>{blocks.platform_showcase.title}</h2>
            <div className="specgrid">
              {(blocks.platform_showcase.features ?? []).map((f: Entry, idx: number) => (
                <div key={`${f.title ?? "f"}-${idx}`}>
                  <b>{f.title}</b>
                  <p style={{ margin: "8px 0 0", color: "#a5b1c7" }}>{f.copy}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="footer">
        <div>
          <b>{settings.brand_name}</b>
          <p>{settings.footer_copy}</p>
        </div>
        {(settings.footer_columns ?? []).map((col: { title: string; links: { label: string }[] }) => (
          <div key={col.title}>
            <b>{col.title}</b>
            {col.links.map((l) => (
              <div key={l.label} style={{ marginTop: 6 }}>
                {l.label}
              </div>
            ))}
          </div>
        ))}
        <div className="legal">{settings.footer_legal}</div>
      </footer>
    </>
  );
}
