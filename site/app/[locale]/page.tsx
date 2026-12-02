import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AssistantPageConfig } from "@/components/assistant/AssistantPageConfig";
import { InspectorStateScript } from "@/components/InspectorStateScript";
import { BehavioralSlotBlock, Blocks } from "@/components/Blocks";
import { BuilderTeaser } from "@/components/solution/BuilderTeaser";
import { getBehavioralSlot, getPage } from "@/lib/content";
import { isLocale } from "@/lib/locales";
import { currentPersona, previewParams } from "@/lib/request";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const page = await getPage("/", locale, await currentPersona());
  return { title: { absolute: page?.seo?.meta_title ?? "Launchpad EMEA" }, description: page?.seo?.meta_description };
}

export default async function Home({ params, searchParams }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const preview = previewParams(await searchParams);
  const [page, slot] = await Promise.all([getPage("/", locale, await currentPersona(), preview), getBehavioralSlot(locale, preview)]);
  if (!page) notFound();
  const [first, ...rest] = page.components ?? [];
  return (
    <>
      <InspectorStateScript />
      <AssistantPageConfig locale={locale} pathname={`/${locale}`} page={page} />
      <Blocks blocks={first ? [first] : []} locale={locale} />
      <BehavioralSlotBlock slot={slot} locale={locale} />
      <Blocks blocks={rest} locale={locale} />
      <BuilderTeaser locale={locale} />
    </>
  );
}
