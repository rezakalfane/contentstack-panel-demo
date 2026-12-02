import Link from "next/link";
import { assetUrl, href, money, t, type Entry, type Locale, cslp } from "@storefront/core";

export function Hero({ block, locale }: { block: Entry; locale: Locale }) {
  const img = assetUrl(block.image?.image);
  return (
    <section className={img ? "hero hero-bg" : "hero"}>
      {img && <img className="bg" src={img} alt="" aria-hidden="true" />}
      <div>
        <div className="eyebrow" {...cslp(block, "eyebrow")}>{block.eyebrow}</div>
        <h1 {...cslp(block, "headline")}>{block.headline}{block.headline_accent && <><br /><em {...cslp(block, "headline_accent")}>{block.headline_accent}</em></>}</h1>
        <p {...cslp(block, "subtitle")}>{block.subtitle}</p>
        <Link className="btn" href={href(locale, block.cta_primary?.href_override ?? "/products")}>{block.cta_primary?.label}</Link>
        <Link className="btn line" href={href(locale, "/collections")}>{block.cta_secondary?.label}</Link>
      </div>
      {img && <img src={img} alt={block.image?.alt ?? ""} />}
    </section>
  );
}

export function AffinityBand(_: { block?: Entry }) {
  return null; // VOLT does not show the SUMMIT audience band
}

export function CollectionTiles({ block, collections, locale }: { block: Entry; collections: Entry[]; locale: Locale }) {
  return (
    <section className="section">
      <div className="eyebrow" {...cslp(block, "kicker")}>{block.kicker}</div>
      <h2 {...cslp(block, "title")}>{block.title}</h2>
      <div className="chips">
        {collections.map((c) => (
          <Link key={c.slug} className="chip" href={href(locale, `/collections/${c.slug}`)}>
            {assetUrl(c.image?.image) && <img src={assetUrl(c.image?.image)!} alt={c.image?.alt ?? c.title} />}
            {c.title}
          </Link>
        ))}
      </div>
    </section>
  );
}

export function ProductCards({ products, locale, strings }: { products: Entry[]; locale: Locale; strings?: Record<string, string> }) {
  return (
    <div className="sheets">
      {products.map((p) => (
        <Link key={p.slug} href={href(locale, `/products/${p.slug}`)} className="sheet">
          {assetUrl(p.image?.image) && <img src={assetUrl(p.image?.image)!} alt={p.image?.alt ?? p.title} />}
          <div className="bar"><span>{p.brand_attributes?.component_category ?? ""}</span><span>{p.brand_attributes?.manufacturer ?? ""}</span></div>
          <div className="body">
            <h3 {...cslp(p, "title")}>{p.title}</h3>
            <div className="price">{money(p.price_amount, p.price_currency, locale) ?? ""}</div>
          </div>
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
    <section className="feature">
      <div className="panel">
        <div className="eyebrow" {...cslp(story, "kicker")}>{story.kicker}</div>
        <h2 style={{ fontSize: 34, fontWeight: 950, letterSpacing: "-.03em", margin: "10px 0" }} {...cslp(story, "title")}>{story.title}</h2>
        <p style={{ color: "#a5b1c7" }} {...cslp(story, "summary")}>{story.summary}</p>
        <Link className="btn" href={href(locale, `/stories/${story.slug}`)}>{story.cta?.label}</Link>
      </div>
      {img && <img src={img} alt={story.cover?.alt ?? story.title} />}
    </section>
  );
}

export function AssistantPanel({ block, locale }: { block: Entry; locale: Locale }) {
  // Static copy only. No assistant service is connected to this storefront, so no input is offered.
  return (
    <section className="section">
      <div className="assist">
        <div className="panel">
          <div className="eyebrow" {...cslp(block, "eyebrow")}>{block.eyebrow}</div>
          <h2 style={{ fontSize: 30, fontWeight: 950, margin: "10px 0" }} {...cslp(block, "title")}>{block.title}</h2>
          <p style={{ color: "#a5b1c7" }} {...cslp(block, "copy")}>{block.copy}</p>
          <ul style={{ color: "#dfe6f5", paddingLeft: 18 }}>{(block.points ?? []).map((p: string) => <li key={p}>{p}</li>)}</ul>
        </div>
        <div className="panel">
          <div className="eyebrow" {...cslp(block, "secondary_eyebrow")}>{block.secondary_eyebrow}</div>
          <h2 style={{ fontSize: 24, fontWeight: 900, margin: "10px 0" }} {...cslp(block, "secondary_title")}>{block.secondary_title}</h2>
          <p style={{ color: "#a5b1c7" }} {...cslp(block, "demo_response")}>{block.demo_response}</p>
        </div>
      </div>
    </section>
  );
}

export function Showcase({ block }: { block: Entry }) {
  return (
    <section className="section">
      <div className="eyebrow" {...cslp(block, "eyebrow")}>{block.eyebrow}</div>
      <h2 {...cslp(block, "title")}>{block.title}</h2>
      <div className="specgrid">
        {(block.features ?? []).map((f: Entry) => <div key={f.title}><b {...cslp(f, "title")}>{f.title}</b><p style={{ margin: "8px 0 0", color: "#a5b1c7" }} {...cslp(f, "copy")}>{f.copy}</p></div>)}
      </div>
    </section>
  );
}
