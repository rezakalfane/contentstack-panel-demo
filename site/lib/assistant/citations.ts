// Maps an upstream citation to what the browser may see. Anything not listed here is dropped: in particular the local
// file path of the source, internal document, chunk and collection ids, and any URL that is not a Contentstack https URL.

export interface PublicCitation {
  id: number;
  title: string;
  /** Section path inside the document ("A > B"), when the source has one. */
  section?: string;
  /** Original documentation URL. Present only when it passed `safeDocUrl`; never made up. */
  url?: string;
}

const DOC_HOSTS = ["contentstack.com"];

/** Returns the URL in normal form if it is an https Contentstack documentation URL; otherwise undefined. */
export function safeDocUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) return undefined;
  if (/[\u0000-\u001f\u007f\s]/.test(raw)) return undefined;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return undefined;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return undefined;
  const host = u.hostname.toLowerCase();
  if (!DOC_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return undefined;
  return u.href;
}

const text = (v: unknown, max: number): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

export function mapCitation(raw: unknown): PublicCitation | null {
  if (typeof raw !== "object" || raw === null) return null;
  const c = raw as Record<string, unknown>;
  const id = typeof c.id === "number" && Number.isInteger(c.id) && c.id > 0 && c.id < 1000 ? c.id : null;
  const title = text(c.title, 200);
  if (id === null || !title) return null;
  const section = text(c.sectionPath, 300) ?? (Array.isArray(c.headingPath) ? text(c.headingPath.filter((x) => typeof x === "string").join(" > "), 300) : undefined);
  const url = safeDocUrl(c.sourceUrl);
  return { id, title, ...(section ? { section } : {}), ...(url ? { url } : {}) };
}

export function mapCitations(list: unknown): PublicCitation[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<number>();
  const out: PublicCitation[] = [];
  for (const raw of list) {
    const c = mapCitation(raw);
    if (c && !seen.has(c.id)) {
      seen.add(c.id);
      out.push(c);
    }
  }
  return out;
}
