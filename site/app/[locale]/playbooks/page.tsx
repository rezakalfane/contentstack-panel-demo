import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssistantPageConfig } from "@/components/assistant/AssistantPageConfig";
import { InspectorStateScript } from "@/components/InspectorStateScript";
import { Blocks } from "@/components/Blocks";
import { getPage } from "@/lib/content";
import type { Block } from "@/lib/content/types";
import { t } from "@/lib/i18n";
import { isLocale } from "@/lib/locales";
import { currentPersona, previewParams } from "@/lib/request";

export async function generateMetadata({ params }: PageProps<"/[locale]/playbooks">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const page = await getPage("/playbooks", locale, await currentPersona());
  return { title: page?.seo?.meta_title ? { absolute: page.seo.meta_title } : "Playbooks", description: page?.seo?.meta_description };
}

/** Playbooks page; ?industry=<taxonomy term> filters the playbook list (taxonomy demo). */
export default async function Playbooks({ params, searchParams }: PageProps<"/[locale]/playbooks">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const page = await getPage("/playbooks", locale, await currentPersona(), previewParams(sp));
  if (!page) notFound();
  const industry = typeof sp.industry === "string" ? sp.industry : undefined;
  const d = t(locale);

  const all = page.components?.flatMap((b) => ("playbook_list" in b ? b.playbook_list.playbooks ?? [] : [])) ?? [];
  const industries = [...new Set(all.flatMap((p) => p.taxonomies?.filter((x) => x.taxonomy_uid === "industries").map((x) => x.term_uid) ?? []))];
  const blocks: Block[] = (page.components ?? []).map((b) =>
    "playbook_list" in b && industry
      ? { playbook_list: { ...b.playbook_list, playbooks: b.playbook_list.playbooks?.filter((p) => p.taxonomies?.some((x) => x.term_uid === industry)) } }
      : b,
  );
  const [hero, ...rest] = blocks;

  return (
    <>
      <InspectorStateScript />
      <AssistantPageConfig locale={locale} pathname={`/${locale}/playbooks`} page={page} />
      <Blocks blocks={hero ? [hero] : []} locale={locale} />
      <div className="mx-auto flex w-full max-w-6xl flex-wrap gap-2 px-4 pt-10 sm:px-6">
        <Link href={`/${locale}/playbooks`} className={`rounded-full px-4 py-1.5 text-sm ring-1 ring-line ${!industry ? "bg-ink text-paper" : "bg-white"}`}>{d.allIndustries}</Link>
        {industries.map((i) => (
          <Link key={i} href={`/${locale}/playbooks?industry=${i}`} className={`rounded-full px-4 py-1.5 text-sm capitalize ring-1 ring-line ${industry === i ? "bg-ink text-paper" : "bg-white"}`}>
            {i.replace("_", " ")}
          </Link>
        ))}
      </div>
      <Blocks blocks={rest} locale={locale} />
    </>
  );
}
