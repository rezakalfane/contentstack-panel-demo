import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AssistantEntry } from "@/components/assistant/AssistantEntry";
import { AssistantRegistrar } from "@/components/assistant/AssistantRegistrar";
import { pageAssistant } from "@/lib/assistant/page-config";
import { Blocks } from "@/components/Blocks";
import { InspectorStateScript } from "@/components/InspectorStateScript";
import { getPage } from "@/lib/content";
import { isLocale } from "@/lib/locales";
import { currentPersona, previewParams } from "@/lib/request";

export async function generateMetadata({ params }: PageProps<"/[locale]/products/[product]">): Promise<Metadata> {
  const { locale, product } = await params;
  if (!isLocale(locale)) return {};
  const page = await getPage(`/products/${product}`, locale, await currentPersona());
  return { title: page?.seo?.meta_title ? { absolute: page.seo.meta_title } : undefined, description: page?.seo?.meta_description };
}

/** A product page: a `page` entry at /products/<slug>. Its assistant configuration gives the Ask AI panel its product context. */
export default async function ProductPage({ params, searchParams }: PageProps<"/[locale]/products/[product]">) {
  const { locale, product } = await params;
  if (!isLocale(locale)) notFound();
  const page = await getPage(`/products/${product}`, locale, await currentPersona(), previewParams(await searchParams));
  if (!page) notFound();
  const assistant = await pageAssistant(locale, `/${locale}/products/${product}`, page);
  return (
    <>
      <InspectorStateScript />
      <AssistantRegistrar config={assistant} />
      <Blocks blocks={page.components ?? []} locale={locale} />
      <AssistantEntry ui={assistant.ui} />
    </>
  );
}
