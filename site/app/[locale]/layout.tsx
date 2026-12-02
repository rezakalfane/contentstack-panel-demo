import type { Metadata } from "next";
import { Inter, Inter_Tight } from "next/font/google";
import { notFound } from "next/navigation";
import { AnnouncementBar, Footer, Header } from "@/components/Chrome";
import { EditorVariantSync } from "@/components/EditorVariantSync";
import { ExperienceInspector } from "@/components/ExperienceInspector";
import { INSPECTOR_ENABLED } from "@/lib/inspector/state";
import { requestActivity } from "@/lib/inspector/server-log";
import { LAYOUT_CONTENT_TYPES } from "@/lib/inspector/slots";
import { defaultAssistant } from "@/lib/assistant/page-config";
import { AssistantProvider } from "@/components/assistant/AssistantProvider";
import { assistantAvailable } from "@/lib/assistant/upstream";
import { LivePreviewInit } from "@/components/LivePreviewInit";
import { PersonalizeTracker } from "@/components/PersonalizeTracker";
import { ConsentControl, LyticsTracker } from "@/components/LyticsTracker";
import { lyticsAccountId } from "@/lib/lytics";
import { t } from "@/lib/i18n";
import { DATA_MODE, getAnnouncement, getSettings, listProductPages } from "@/lib/content";
import { livePreviewEnabled } from "@/lib/content/live";
import { CS_LOCALE, isLocale } from "@/lib/locales";
import { getVariantAliases, personalizeStatus, variantPersonaMap } from "@/lib/personalize";
import { getPersona } from "@/lib/personas";
import { currentPersona, currentPreviewQuery } from "@/lib/request";
import "../globals.css";

// Headings: Contentstack uses a custom face (Tercia); Inter Tight with tight tracking is the closest free match. Body is Inter, same as theirs.
const display = Inter_Tight({ weight: ["400", "500"], subsets: ["latin"], variable: "--font-inter-tight" });
const sans = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "Launchpad EMEA", template: "%s · Launchpad EMEA" },
  description: "Partner enablement hub for Contentstack AXP in EMEA (demo).",
};

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  let persona = await currentPersona();
  // Visual Editor / Live Preview: the editor picks the variant, and tells the page only client-side (post message
  // "get-variant-id"). Start from the base entry (anonymous) and let <EditorVariantSync> update the header.
  const pq = new URLSearchParams(await currentPreviewQuery());
  const editorVariant = DATA_MODE === "live" && livePreviewEnabled && !!pq.get("live_preview");
  if (editorVariant) persona = getPersona("anonymous");
  const [settings, announcement, previewQuery, pzStatus, assistantDefaults, products] = await Promise.all([getSettings(locale), getAnnouncement(locale, persona), currentPreviewQuery(), personalizeStatus(), defaultAssistant(locale), listProductPages(locale)]);
  const preview = DATA_MODE === "live" && livePreviewEnabled;
  // Analytics only for real visitors: live mode, Personalize active, never in Live Preview / Visual Editor.
  const track = DATA_MODE === "live" && !editorVariant && pzStatus === "active" && !!process.env.CONTENTSTACK_PERSONALIZE_PROJECT_UID;
  const aliases = track ? await getVariantAliases() : [];
  // Lytics: live mode only, never in Live Preview / Visual Editor; loads only after consent (client side).
  const lyticsId = lyticsAccountId(!!pq.get("live_preview"));
  const d = t(locale);
  // Experience Inspector: the layout's own Delivery records (announcement, settings), emitted after its fetches resolve.
  // The page's state script renders concurrently and can serialize before these records exist.
  const layoutActivity = INSPECTOR_ENABLED && !editorVariant ? requestActivity().filter((r) => r.kind === "http" && LAYOUT_CONTENT_TYPES.includes(r.correlation?.contentType ?? "")) : [];

  return (
    // data-lp-inspector enables the in-tab activity buffer before any tracker runs (demo mode only). An attribute, not an
    // inline script: on a client-side locale switch the layout re-renders in the browser, where React never executes
    // scripts (and reports them as an error); attributes are rendered and updated normally.
    <html lang={locale} className={`${display.variable} ${sans.variable} h-full antialiased`} data-lp-inspector={INSPECTOR_ENABLED && !editorVariant ? "on" : undefined}>
      <body className="flex min-h-full flex-col">
        {layoutActivity.length > 0 && (
          <script type="application/json" data-inspector-layout-activity dangerouslySetInnerHTML={{ __html: JSON.stringify(layoutActivity).replace(/</g, "\\u003c") }} />
        )}
        <AssistantProvider locale={locale} defaults={assistantDefaults} disabled={!assistantAvailable(process.env)}>
        <AnnouncementBar a={announcement} locale={locale} />
        <Header settings={settings} locale={locale} persona={persona} previewQuery={previewQuery} products={products} pzStatus={editorVariant ? "editor variant" : pzStatus} />
        {editorVariant && <EditorVariantSync variantToPersona={variantPersonaMap()} />}
        {INSPECTOR_ENABLED && !editorVariant && <ExperienceInspector />}
        {lyticsId && (
          <>
            <LyticsTracker accountId={lyticsId} locale={locale} />
            <ConsentControl labels={{ text: d.consentText, accept: d.consentAccept, decline: d.consentDecline, on: d.consentOn, off: d.consentOff }} />
          </>
        )}
        {track && (
          <PersonalizeTracker
            projectUid={process.env.CONTENTSTACK_PERSONALIZE_PROJECT_UID!}
            edgeUrl={process.env.CONTENTSTACK_PERSONALIZE_EDGE_API_URL ?? "https://eu-personalize-edge.contentstack.com"}
            aliases={aliases}
          />
        )}
        <main className="flex-1">{children}</main>
        <Footer settings={settings} mode={DATA_MODE} locale={locale} />
        </AssistantProvider>
        {preview && (
          <LivePreviewInit
            apiKey={process.env.CONTENTSTACK_API_KEY ?? ""}
            environment={process.env.CONTENTSTACK_ENVIRONMENT ?? "preview"}
            host={process.env.CONTENTSTACK_APP_HOST ?? "eu-app.contentstack.com"}
            locale={CS_LOCALE[locale]}
          />
        )}
      </body>
    </html>
  );
}
