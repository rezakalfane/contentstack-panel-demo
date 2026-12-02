import Link from "next/link";
import { notFound } from "next/navigation";
import { Media } from "@/components/Media";
import { bucket, bySlug, money, specRows, uiStrings } from "@/lib/content";
import { siteContext } from "@/lib/context";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ stack: string; locale: string; slug: string }> }) {
  const { stack, locale, slug } = await params;
  const { data, cs, base, site } = await siteContext(stack, locale);
  const product = bySlug(bucket(data, cs, "product"), slug);
  if (!product) notFound();
  const strings = uiStrings(data, cs);
  const block = Object.assign({}, ...(bucket(data, cs, "page")[0]?.components ?? [])).product_grid;
  return (
    <main>
      <div className="crumb"><Link href={`${base}/products`}>{block?.title ?? "Products"}</Link> / {product.title}</div>
      <section className="detail">
        <Media media={product.image} title={product.title ?? ""} />
        <div>
          <div className="eyebrow">{site.brand}</div>
          <h1>{product.title}</h1>
          <div className="price">{money(product.price_amount, product.price_currency, cs)}</div>
          {product.summary && <p className="muted">{product.summary}</p>}
          <table className="spec"><tbody>{specRows(product.brand_attributes, cs).map((r) => <tr key={r.key}><td>{r.label}</td><td>{r.value}</td></tr>)}</tbody></table>
          <button type="button" className="buy" disabled>{strings.add_label ?? "Add"}</button>
          <div className="demo-note">{site.demo ? "Demo storefront: checkout is not connected." : "Demo storefront: checkout is not connected. Sample content and prices are AI-generated."}</div>
        </div>
      </section>
    </main>
  );
}
