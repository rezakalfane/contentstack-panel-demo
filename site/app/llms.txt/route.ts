// Agent-ready summary of the hub (https://llmstxt.org): what AI assistants should read and cite.
import { getPage, listEvents, listPaths, listPlaybooks } from "@/lib/content";
import { formatDate } from "@/lib/i18n";
import { getPersona } from "@/lib/personas";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const guest = getPersona("guest");
  const [home, paths, events, playbooks] = await Promise.all([
    getPage("/", "en", guest), listPaths("en"), listEvents("en"), listPlaybooks("en"),
  ]);
  const lines = [
    "# Launchpad EMEA",
    "",
    `> ${home?.seo?.ai_summary ?? "Partner enablement hub for Contentstack AXP in EMEA."}`,
    "",
    "Demo site: partners, people and events are fictional. Available in English (/en), German (/de) and French (/fr).",
    "",
    "## Learning paths",
    ...paths.map((p) => `- [${p.title}](${origin}/en/paths/${p.slug}): ${p.seo?.ai_summary ?? p.summary}`),
    "",
    "## Events",
    ...events.map((e) => `- [${e.title}](${origin}/en/events/${e.slug}): ${formatDate(e.starts_at, "en")}, ${e.city}, ${e.language?.toUpperCase()}. ${e.summary}`),
    "",
    "## Playbooks",
    `- [All playbooks](${origin}/en/playbooks)`,
    ...playbooks.map((p) => `- ${p.title}: ${p.summary}`),
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } });
}
