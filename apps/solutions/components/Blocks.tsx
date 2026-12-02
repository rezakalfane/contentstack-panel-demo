import Link from "next/link";
import { money, type Entry } from "@/lib/content";
import { Media } from "./Media";

type Ctx = { base: string; cs: string };

const cslp = (entry: Entry | undefined, field: string) => (entry?.$?.[field] as Record<string, string> | undefined) ?? {};

export function Hero({ block, ctx }: { block: Entry; ctx: Ctx }) {
  return (
    <section className="hero">
      <div>
        <div className="eyebrow" {...cslp(block, "eyebrow")}>{block.eyebrow}</div>
        <h1 {...cslp(block, "headline")}>{block.headline}{block.headline_accent ? `\n${block.headline_accent}` : ""}</h1>
        <p {...cslp(block, "subtitle")}>{block.subtitle}</p>
        {block.cta_primary?.label && <Link className="cta solid" href={`${ctx.base}/products`} {...cslp(block.cta_primary, "label")}>{block.cta_primary.label}</Link>}
        {block.cta_secondary?.label && <Link className="cta" href={`${ctx.base}/collections`} style={{ marginLeft: 10 }} {...cslp(block.cta_secondary, "label")}>{block.cta_secondary.label}</Link>}
      </div>
      <Media media={block.image} title={block.headline ?? "Hero"} />
    </section>
  );
}

export function AffinityBand({ block }: { block: Entry }) {
  const text = block.title ?? block.headline ?? block.copy;
  return text ? <div className="band" {...cslp(block, block.title ? "title" : block.headline ? "headline" : "copy")}>{text}</div> : null;
}

export function CollectionTiles({ block, collections, ctx }: { block: Entry; collections: Entry[]; ctx: Ctx }) {
  return (
    <section className="section" id="collections">
      <div className="eyebrow" {...cslp(block, "kicker")}>{block.kicker}</div>
      <h2 {...cslp(block, "title")}>{block.title}</h2>
      <div className="cards">
        {collections.map((c, i) => (
          <Link key={c.slug} href={`${ctx.base}/collections/${c.slug}`} className="card">
            <Media media={c.image} title={c.title ?? ""} wide />
            <div className="meta"><span className="n">{String(i + 1).padStart(2, "0")}</span><span className="t" {...cslp(c, "title")}>{c.title}</span><span className="n">→</span></div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function ProductCards({ products, ctx }: { products: Entry[]; ctx: Ctx }) {
  return (
    <div className="cards">
      {products.map((p) => (
        <Link key={p.slug} href={`${ctx.base}/products/${p.slug}`} className="card">
          <Media media={p.image} title={p.title ?? ""} />
          <div className="name" {...cslp(p, "title")}>{p.title}</div>
          <div className="price" {...cslp(p, "price_amount")}>{money(p.price_amount, p.price_currency, ctx.cs) ?? ""}</div>
        </Link>
      ))}
    </div>
  );
}

export function ProductGrid({ block, products, ctx }: { block: Entry; products: Entry[]; ctx: Ctx }) {
  return (
    <section className="section" id="products">
      <div className="eyebrow" {...cslp(block, "kicker")}>{block.kicker}</div>
      <h2 {...cslp(block, "title")}>{block.title}</h2>
      <ProductCards products={products} ctx={ctx} />
    </section>
  );
}

export function StoryFeature({ story, ctx }: { story: Entry | undefined; ctx: Ctx }) {
  if (!story) return null;
  return (
    <section className="spread" id="journal">
      <div>
        <div className="eyebrow" {...cslp(story, "kicker")}>{story.kicker}</div>
        <h2 {...cslp(story, "title")}>{story.title}</h2>
        <p className="muted" {...cslp(story, "summary")}>{story.summary}</p>
        <Link className="cta" href={`${ctx.base}/stories/${story.slug}`} {...cslp(story.cta, "label")}>{story.cta?.label ?? story.title}</Link>
      </div>
      <Media media={story.cover} title={story.title ?? "Story"} wide />
    </section>
  );
}

export function Showcase({ block }: { block: Entry }) {
  return (
    <section className="section" id="technology">
      <div className="eyebrow" {...cslp(block, "eyebrow")}>{block.eyebrow}</div>
      <h2 {...cslp(block, "title")}>{block.title}</h2>
      <div className="values">
        {(block.features ?? []).map((f: Entry) => <div key={f.title}><b {...cslp(f, "title")}>{f.title}</b><p {...cslp(f, "copy")}>{f.copy}</p></div>)}
      </div>
    </section>
  );
}
