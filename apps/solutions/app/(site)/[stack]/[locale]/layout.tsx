import type { Metadata } from "next";
import { LivePreviewInit } from "@storefront/core/src/LivePreviewInit";
import { Footer, Header } from "@/components/Chrome";
import { bucket } from "@/lib/content";
import { siteContext } from "@/lib/context";
import { cssVars } from "@/lib/theme";
import "../../../globals.css";

// Content is read per request from the stack's Delivery API (the shared loader caches each fetch for five minutes).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ stack: string; locale: string }> }): Promise<Metadata> {
  const { stack, locale } = await params;
  try {
    const c = await siteContext(stack, locale);
    const name = bucket(c.data, c.cs, "site_settings")[0]?.brand_name ?? c.site.brand;
    return { title: { default: name, template: `%s · ${name}` }, description: bucket(c.data, c.cs, "site_settings")[0]?.tagline };
  } catch {
    return { title: "Solution storefront" };
  }
}

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ stack: string; locale: string }> }) {
  const { stack, locale } = await params;
  const c = await siteContext(stack, locale);
  const vars = Object.fromEntries(cssVars(c.theme).split(";").filter(Boolean).map((p) => [p.slice(0, p.indexOf(":")), p.slice(p.indexOf(":") + 1)]));
  return (
    <html lang={c.slug} style={vars}>
      <body>
        <Header site={c.site} data={c.data} cs={c.cs} slug={c.slug} />
        {children}
        <Footer site={c.site} data={c.data} cs={c.cs} />
        {c.site.previewToken && (
          <LivePreviewInit
            apiKey={c.site.apiKey}
            environment={c.site.environment}
            host={process.env.CONTENTSTACK_APP_HOST ?? "eu-app.contentstack.com"}
            locale={c.cs}
          />
        )}
      </body>
    </html>
  );
}
