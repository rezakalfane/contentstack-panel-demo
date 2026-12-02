import { notFound } from "next/navigation";
import { isLocale } from "@storefront/core";
import { getSiblingBrandCss, isSiblingBrand } from "@/lib/sibling-brand-data";

const DIFF_CSS = `
html,body{overscroll-behavior:contain}
.tt-diff-ring{position:relative;outline:2px solid #ac75ff;outline-offset:-2px}
.tt-diff-tag{position:absolute;top:16px;right:16px;z-index:4;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;background:rgba(21,16,52,.92);border:1px solid #ac75ff;color:#f3eaff;font:700 11px system-ui,sans-serif;letter-spacing:.03em;box-shadow:0 6px 20px rgba(0,0,0,.35)}
.tt-diff-tag::before{content:"";width:7px;height:7px;border-radius:50%;background:#ac75ff}
`;

export default async function BrandPreviewLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ brand: string; locale: string }>;
}) {
  const { brand, locale } = await params;
  if (!isSiblingBrand(brand) || !isLocale(locale)) notFound();
  const brandCss = getSiblingBrandCss(brand);

  return (
    <html lang={locale}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: brandCss + "\n" + DIFF_CSS }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
