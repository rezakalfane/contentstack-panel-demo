import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CS_LOCALE, isLocale, LOCALES } from "@storefront/core";
import { Footer, Header } from "@/components/Chrome";
import { TimeTravelProvider } from "@/components/TimeTravel";
import { getBrand } from "@/lib/data";
import { LivePreviewInit } from "@storefront/core/src/LivePreviewInit";
import { LIVE_PREVIEW } from "@storefront/core/src/preview";
import { describePersonalization } from "@storefront/core/src/personalization";
import { getPzState } from "@storefront/core/src/preview";
import { Inspector } from "@storefront/core/src/inspector/Inspector";
import { buildInspector } from "@storefront/core/src/inspector/model";
import "../globals.css";

// Rendered per request so the Live Preview hash (?live_preview=) can select a draft.
export const dynamic = "force-dynamic";

// This is the root layout (there is no app/layout.tsx), so <html lang> is the route locale: en, fr or de.
export const metadata: Metadata = { title: { default: "SUMMIT", template: "%s · SUMMIT" }, description: "Outdoor gear and experiences" };

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const summit = await getBrand();
  return (
    <html lang={locale}>
      <body>
        <TimeTravelProvider baseData={summit}>
          <Header data={summit} locale={locale} path={`/${locale}`} />
          {children}
          <Footer data={summit} locale={locale} />
        </TimeTravelProvider>
        <Inspector data={buildInspector({ data: summit, brand: "summit", theme: "summit", locale, environment: process.env.CONTENTSTACK_ENVIRONMENT, region: process.env.CONTENTSTACK_REGION, apiKey: process.env.CONTENTSTACK_API_KEY, appHost: process.env.CONTENTSTACK_APP_HOST, visualEditor: LIVE_PREVIEW, previewToken: !!process.env.CONTENTSTACK_PREVIEW_TOKEN, personalization: describePersonalization({ data: summit, locale, brand: "summit", state: await getPzState(), project: process.env.CONTENTSTACK_PERSONALIZE_PROJECT_NAME, experience: process.env.CONTENTSTACK_PERSONALIZE_EXPERIENCE_NAME }) })} />
        {LIVE_PREVIEW && <LivePreviewInit apiKey={process.env.CONTENTSTACK_API_KEY ?? ""} environment={process.env.CONTENTSTACK_ENVIRONMENT ?? "preview"} host={process.env.CONTENTSTACK_APP_HOST ?? "eu-app.contentstack.com"} locale={CS_LOCALE[locale]} />}
      </body>
    </html>
  );
}
