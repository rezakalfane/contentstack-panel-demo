import Link from "next/link";
import { assetUrl, href, money, t, type Entry, type Locale, cslp } from "@storefront/core";

// The homepage is built from the page's own blocks. Each block is rendered in SUMMIT's own layout.
export function Hero({ block, locale }: { block: Entry; locale: Locale }) {
  const img = assetUrl(block.image?.image);
  const lines = String(block.headline ?? "").split("\n");
  return (
    <section className="hero">
      {img && <img className="bg" src={img} alt={block.image?.alt ?? ""} />}
      <div className="copy">
        <div className="eyebrow" style={{ color: "#fff" }} {...cslp(block, "eyebrow")}>{block.eyebrow}</div>
        <h1 className="h-hero" {...cslp(block, "headline")}>{lines.map((l, i) => <span key={i}>{l}{i < lines.length - 1 && <br />}</span>)}{block.headline_accent && <><br /><span style={{ color: "#c7d2ff" }} {...cslp(block, "headline_accent")}>{block.headline_accent}</span></>}</h1>
        <p style={{ fontSize: 19, maxWidth: 620 }} {...cslp(block, "subtitle")}>{block.subtitle}</p>
        <div style={{ display: "flex", gap: 14, marginTop: 26, flexWrap: "wrap" }}>
          <Link className="btn" href={href(locale, block.cta_primary?.href_override ?? "/products")}>{block.cta_primary?.label} →</Link>
          <Link className="btn ghost" href={href(locale, "/collections")}>{block.cta_secondary?.label}</Link>
        </div>
      </div>
    </section>
  );
}

export function AffinityBand({ block }: { block: Entry }) {
  return (
    <div className="band" style={{ marginTop: 26 }}>
      <div><strong {...cslp(block, "title")}>{block.title}</strong><div style={{ color: "var(--muted)", fontSize: 14 }} {...cslp(block, "subtitle")}>{block.subtitle}</div></div>
    </div>
  );
}

export function CollectionTiles({ block, collections, locale }: { block: Entry; collections: Entry[]; locale: Locale }) {
  return (
    <section style={{ padding: "70px 5% 0" }}>
      <div className="eyebrow" {...cslp(block, "kicker")}>{block.kicker}</div>
      <h2 className="h2" {...cslp(block, "title")}>{block.title}</h2>
      <div className="tiles">
        {collections.map((c) => (
          <Link key={c.slug} href={href(locale, `/collections/${c.slug}`)} className="tile">
            {assetUrl(c.image?.image) && <img src={assetUrl(c.image?.image)!} alt={c.image?.alt ?? c.title} />}
            <span {...cslp(c, "title")}>{c.title}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function ProductCards({ products, locale, strings }: { products: Entry[]; locale: Locale; strings: Record<string, string> }) {
  return (
    <div className="cards">
      {products.map((p) => (
        <Link key={p.slug} href={href(locale, `/products/${p.slug}`)} className="card">
          {assetUrl(p.image?.image) && <img src={assetUrl(p.image?.image)!} alt={p.image?.alt ?? p.title} />}
          <div className="body">
            <h3 {...cslp(p, "title")}>{p.title}</h3>
            <div className="price">{money(p.price_amount, p.price_currency, locale) ?? ""}</div>
            <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 6 }}>{t(strings, "view_all")}</div>
          </div>
        </Link>
      ))}
    </div>
  );
}

export function ProductGrid({ block, products, locale, strings }: { block: Entry; products: Entry[]; locale: Locale; strings: Record<string, string> }) {
  return (
    <section style={{ padding: "80px 5% 0" }}>
      <div className="eyebrow" {...cslp(block, "kicker")}>{block.kicker}</div>
      <h2 className="h2" {...cslp(block, "title")}>{block.title}</h2>
      <ProductCards products={products} locale={locale} strings={strings} />
    </section>
  );
}

export function StoryFeature({ story, locale }: { story: Entry | undefined; locale: Locale }) {
  if (!story) return null;
  const img = assetUrl(story.cover?.image);
  const ctaLabel = story.cta?.label || (locale === "fr" ? "Lire l’article" : locale === "de" ? "Artikel lesen" : "Read story");
  return (
    <section className="feature" style={{ marginTop: 80 }}>
      {img && <img src={img} alt={story.cover?.alt ?? story.title} />}
      <div className="copy">
        <div className="eyebrow" style={{ color: "#c7d2ff" }} {...cslp(story, "kicker")}>{story.kicker}</div>
        <h2 className="h2" style={{ color: "#fff" }} {...cslp(story, "title")}>{story.title}</h2>
        <p style={{ color: "#dfe4f7" }} {...cslp(story, "summary")}>{story.summary}</p>
        <Link className="btn" href={href(locale, `/stories/${story.slug}`)}>{ctaLabel} →</Link>
      </div>
    </section>
  );
}

export function Showcase({ block }: { block: Entry }) {
  return (
    <section style={{ padding: "80px 5% 0" }}>
      <div className="eyebrow" {...cslp(block, "eyebrow")}>{block.eyebrow}</div>
      <h2 className="h2" {...cslp(block, "title")}>{block.title}</h2>
      <p style={{ color: "var(--muted)", maxWidth: 680 }} {...cslp(block, "copy")}>{block.copy}</p>
      <div className="features" style={{ marginTop: 20 }}>
        {(block.features ?? []).map((f: Entry, i: number) => (
          <div key={`${f.title ?? "feature"}-${i}`}><strong {...cslp(f, "title")}>{f.title}</strong><p style={{ color: "var(--muted)", margin: "8px 0 0" }} {...cslp(f, "copy")}>{f.copy}</p></div>
        ))}
      </div>
    </section>
  );
}
