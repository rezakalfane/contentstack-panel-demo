import { ProductCards } from "@/components/Blocks";
import { bucket } from "@/lib/content";
import { siteContext } from "@/lib/context";

export const dynamic = "force-dynamic";

export default async function Products({ params }: { params: Promise<{ stack: string; locale: string }> }) {
  const { stack, locale } = await params;
  const { data, cs, base } = await siteContext(stack, locale);
  const block = Object.assign({}, ...(bucket(data, cs, "page")[0]?.components ?? [])).product_grid;
  return (
    <main>
      <section className="section" style={{ borderTop: 0 }}>
        <div className="eyebrow">{block?.kicker}</div>
        <h1 style={{ fontSize: 44, margin: "8px 0 28px" }}>{block?.title ?? "Products"}</h1>
        <ProductCards products={bucket(data, cs, "product")} ctx={{ base, cs }} />
      </section>
    </main>
  );
}
