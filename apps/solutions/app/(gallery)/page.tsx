import Link from "next/link";
import { languageName } from "@/lib/locales";
import { loadSites, type Site } from "@/lib/registry";
import { themeFor } from "@/lib/theme";

export const dynamic = "force-dynamic";

async function isStackLive(s: Site): Promise<boolean> {
  if (!s.token) return false;
  try {
    const res = await fetch(`https://eu-cdn.contentstack.com/v3/environments?limit=1`, {
      headers: { api_key: s.apiKey, access_token: s.token },
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    // 401/404/412/422 means the stack or its delivery token was deleted in Contentstack
    if (res.status === 401 || res.status === 404 || res.status === 412 || res.status === 422) return false;
    return true;
  } catch {
    return true; // fail-open if network is unreachable
  }
}

export default async function Gallery() {
  const allSites = loadSites();
  const checks = await Promise.all(allSites.map((s) => isStackLive(s)));
  const sites = allSites.filter((_, i) => checks[i]);
  const builder = process.env.NEXT_PUBLIC_SOLUTION_BUILDER_URL ?? "http://localhost:3000/en/solution-builder";
  return (
    <main className="gal">
      <div className="eyebrow">Solution Builder</div>
      <h1>Solution storefronts</h1>
      <p className="muted">One storefront for every run: pick a stack, then a language. Content is read live from each stack&apos;s Contentstack Delivery API.</p>
      {sites.length === 0 ? (
        <p className="warn">No stack found. Run <code>contentstack/solution/real_run.py --run</code> (it writes <code>runs/&lt;stack&gt;/site.json</code>), or set <code>STOREFRONT_SITES</code>. <a href={builder} style={{ textDecoration: "underline" }}>Open the Solution Builder</a></p>
      ) : (
        <div className="gcards">
          {sites.map((s) => {
            const th = themeFor(s.industry);
            return (
              <Link key={s.stack} href={s.token ? `/${s.stack}` : "#"} className="gcard" aria-disabled={!s.token} style={{ background: th.vars["--panel"], color: th.vars["--ink"], borderColor: th.vars["--accent"] }}>
                <div className="eyebrow" style={{ color: th.vars["--accent"] }}>{th.label}</div>
                <h2 style={{ fontFamily: th.serif ? 'Georgia,"Times New Roman",serif' : undefined }}>{s.brand}</h2>
                <div className="muted" style={{ color: th.vars["--muted"] }}>{s.client || s.stack} · <code>{s.stack}</code></div>
                <div className="chips">{s.locales.map((l) => <span key={l} className="chip" style={{ borderColor: th.vars["--line"] }}>{languageName(l)}</span>)}</div>
                {!s.token && <div className="warn">No delivery token for this stack: it cannot be opened.</div>}
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
