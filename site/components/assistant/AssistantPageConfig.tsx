import { pageAssistant } from "@/lib/assistant/page-config";
import type { RawAssistantConfig } from "@/lib/assistant/config";
import type { Locale } from "@/lib/locales";
import { AssistantRegistrar } from "./AssistantRegistrar";

/** Put this in a page. `page` is the CMS entry the page already fetched (or null for pages without one). */
export async function AssistantPageConfig({ locale, pathname, page }: { locale: Locale; pathname: string; page?: { assistant?: RawAssistantConfig } | null }) {
  return <AssistantRegistrar config={await pageAssistant(locale, pathname, page)} />;
}
