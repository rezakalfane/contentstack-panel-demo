import Link from "next/link";
import { assetUrl, href, money, t, type Entry, type Locale, cslp } from "@storefront/core";

export function Hero({ block, locale }: { block: Entry; locale: Locale }) {
  const img = assetUrl(block.image?.image);
  return (
    <section className="hero">
      <div>
        <div className="eyebrow" {...cslp(block, "eyebrow")}>{block.eyebrow}</div>
        <h1 style={{ whiteSpace: "pre-line" }} {...cslp(block, "headline")}>{block.headline}{block.headline_accent ? `\n${block.headline_accent}` : ""}</h1>
        <p {...cslp(block, "subtitle")}>{block.subtitle}</p>
        <Link className="cta solid" href={href(locale, block.cta_primary?.href_override ?? "/products")}>{block.cta_primary?.label}</Link>
      </div>
      {img && <img src={img} alt={block.image?.alt ?? ""} />}
    </section>
  );
}

export function AffinityBand(_: { block?: Entry }) {
  return null; // MAISON does not show the MAISON audience band
}

export function CollectionTiles({ block, collections, locale }: { block: Entry; collections: Entry[]; locale: Locale }) {
  return (
    <section className="section">
      <div className="eyebrow" {...cslp(block, "kicker")}>{block.kicker}</div>
      <h2 {...cslp(block, "title")}>{block.title}</h2>
      <div className="collection-cards">
        {collections.map((c, i) => (
          <Link key={c.slug} href={href(locale, `/collections/${c.slug}`)} className="collection-card">
            {assetUrl(c.image?.image) && <img src={assetUrl(c.image?.image)!} alt={c.image?.alt ?? c.title} />}
            <div className="meta">
              <span className="n">{String(i + 1).padStart(2, "0")}</span>
              <span className="t" {...cslp(c, "title")}>{c.title}</span>
              <span className="n">→</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function ProductCards({ products, locale }: { products: Entry[]; locale: Locale; strings?: Record<string, string> }) {
  return (
    <div className="products">
      {products.map((p) => (
        <Link key={p.slug} href={href(locale, `/products/${p.slug}`)} className="product">
          {assetUrl(p.image?.image) && <img src={assetUrl(p.image?.image)!} alt={p.image?.alt ?? p.title} />}
          <div className="name" {...cslp(p, "title")}>{p.title}</div>
          <div className="price">{money(p.price_amount, p.price_currency, locale) ?? ""}</div>
        </Link>
      ))}
    </div>
  );
}

export function ProductGrid({ block, products, locale, strings }: { block: Entry; products: Entry[]; locale: Locale; strings: Record<string, string> }) {
  return (
    <section className="section">
      <div className="eyebrow" {...cslp(block, "kicker")}>{block.kicker}</div>
      <h2 {...cslp(block, "title")}>{block.title}</h2>
      <ProductCards products={products} locale={locale} strings={strings} />
    </section>
  );
}

export function StoryFeature({ story, locale }: { story: Entry | undefined; locale: Locale }) {
  if (!story) return null;
  const img = assetUrl(story.cover?.image);
  return (
    <section className="spread">
      <div>
        <div className="eyebrow" {...cslp(story, "kicker")}>{story.kicker}</div>
        <h2 {...cslp(story, "title")}>{story.title}</h2>
        <p style={{ color: "#756e69" }} {...cslp(story, "summary")}>{story.summary}</p>
        <Link className="cta" href={href(locale, `/stories/${story.slug}`)}>{story.cta?.label}</Link>
      </div>
      {img && <img src={img} alt={story.cover?.alt ?? story.title} />}
    </section>
  );
}

export function Showcase({ block }: { block: Entry }) {
  return (
    <section className="section">
      <div className="eyebrow" {...cslp(block, "eyebrow")}>{block.eyebrow}</div>
      <h2 {...cslp(block, "title")}>{block.title}</h2>
      <div className="values">
        {(block.features ?? []).map((f: Entry) => <div key={f.title}><b {...cslp(f, "title")}>{f.title}</b><p {...cslp(f, "copy")}>{f.copy}</p></div>)}
      </div>
    </section>
  );
}
