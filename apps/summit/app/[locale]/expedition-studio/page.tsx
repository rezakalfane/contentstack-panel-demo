import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@storefront/core";
import snapshot from "@/lib/studio-snapshot.json";
import { ExecutedOrder, StudioGraph } from "./StudioGraph";
import { AgentTeam } from "./AgentTeam";
import { Markdown } from "./Markdown";

// SUMMIT Expedition Studio. Everything below is read from lib/studio-snapshot.json, which
// contentstack/studio/snapshot.py writes from the real Agent OS execution log and the Contentstack
// Management API. Nothing is typed in by hand and nothing is simulated.
export const metadata: Metadata = { title: "Expedition Studio" };

type Tool = { name: string; status: string; ms: number | null };
type Exec = {
  execution_id: string; agent: string; status: string; started: string; duration_ms: number | null;
  agent_version: number | null; task_status: string | null; confidence: number | null; tools: Tool[];
  findings?: { topic: string; scope: string; claim: string; source_title: string; source_url: string }[];
  unsupported?: { claim: string; reason: string }[];
  review?: { verdict: string | null; checked_sentences: number | null; unsupported_count: number | null; issues: { severity: string; category: string; quote: string; problem: string }[] };
  output_text?: string;
};
type StoryLocale = { missing?: boolean; locale?: string; title?: string; kicker?: string; summary?: string; body?: string; version?: number; stage?: string; published?: boolean; edit_url?: string };

const S = snapshot as unknown as {
  taken_at: string; sources: string[]; project: { name: string; id: string };
  brief: { uid: string; title: string; region: string; season: string; audience: string; theme: string; instructions: string; locales: string[]; status: string; stage: string; edit_url: string };
  workflow: { name: string; stages: string[] }[];
  agents: { title: string; version: number; active: boolean; tools: { name: string; type: string }[] }[];
  executions: Exec[]; story: Record<string, StoryLocale>;
};

const STAGES = ["Draft", "Brand Check", "Review", "Approved"];
const when = (iso: string) => new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC";
const secs = (ms: number | null) => (ms == null ? "n/a" : `${(ms / 1000).toFixed(1)} s`);
const last = (name: string, ok?: (e: Exec) => boolean) => [...S.executions].reverse().find((e) => e.agent === name && (!ok || ok(e)));

export default async function StudioPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const execs = S.executions;
  const research = last("Nature Researcher", (e) => !!e.findings?.length);
  const gear = last("Gear Specialist", (e) => e.status === "success");
  const guardians = execs.filter((e) => e.agent === "Conservation Guardian" && e.review);
  const counts = execs.reduce<Record<string, number>>((a, e) => ({ ...a, [e.status]: (a[e.status] ?? 0) + 1 }), {});
  const orchestrator = execs.filter((e) => e.agent === "Expedition Orchestrator");
  const locales = ["en-us", "fr-fr", "de-de"];

  return (
    <main className="xs">
      <style>{CSS}</style>
      <header className="xs-head">
        <div className="eyebrow">Expedition Studio</div>
        <h1>{S.brief.title}</h1>
        <p className="xs-note">
          Read from the Agent OS execution log and the Contentstack Management API. Snapshot taken <b>{when(S.taken_at)}</b>. {execs.length} recorded executions ({Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ")}).
          {orchestrator.length === 0 && <> <b>The Expedition Orchestrator has not been run yet.</b> Hand-offs between agents below were triggered one by one over their HTTP triggers.</>}
        </p>
      </header>

      <section className="xs-sec">
        <h2>Setup graph</h2>
        <StudioGraph agents={S.agents} executions={execs} brief={{ title: S.brief.title, status: S.brief.status }} story={S.story} />
        <p className="xs-small">Drawn from the configuration and run log. Ring colour is the last recorded run of each agent; the Orchestrator has not run, so its tool links show configuration only.</p>
        <h3 className="xs-h3">Executed order (agents were triggered one by one from a script, not by the Orchestrator)</h3>
        <ExecutedOrder executions={execs} />
      </section>

      <section className="xs-sec">
        <h2>Who does what</h2>
        <p className="xs-note">Six agents work in Contentstack Agent OS, in this order, and a person decides at the end. Each agent has a narrow job and a short list of things it must never do.</p>
        <AgentTeam agents={S.agents} executions={execs} />
      </section>

      <section className="xs-sec">
        <h2>1 · Expedition brief</h2>
        <div className="xs-grid">
          {([["Region", S.brief.region], ["Season", S.brief.season], ["Audience", S.brief.audience], ["Theme", S.brief.theme], ["Requested locales", (S.brief.locales ?? []).join(" / ")], ["Brief status", S.brief.status], ["Workflow stage", S.brief.stage]] as const).map(([k, v]) => (
            <div key={k} className="xs-kv"><span>{k}</span><b>{v}</b></div>
          ))}
        </div>
        <p className="xs-small">{S.brief.instructions}</p>
        <a className="xs-link" href={S.brief.edit_url} target="_blank" rel="noreferrer">Open the brief in Contentstack</a>
      </section>

      <section className="xs-sec">
        <h2>2 · Agent steps</h2>
        <table className="xs-table">
          <thead><tr><th>Time</th><th>Agent</th><th>Version</th><th>Status</th><th>Duration</th><th>Tools called</th></tr></thead>
          <tbody>
            {execs.map((e) => (
              <tr key={e.execution_id}>
                <td>{when(e.started).slice(11, 19)}</td>
                <td>{e.agent}</td>
                <td>V{e.agent_version}</td>
                <td><span className={`xs-pill xs-${e.status}`}>{e.status}</span></td>
                <td>{secs(e.duration_ms)}</td>
                <td>{e.tools.length ? e.tools.map((t, i) => <span key={i} className={t.status === "success" ? "" : "xs-bad"}>{t.name}{i < e.tools.length - 1 ? ", " : ""}</span>) : "none"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="xs-small">Failed and blocked runs are listed as the platform reported them. Several failures show an output but no recorded task status; that is reported as returned.</p>
      </section>

      <section className="xs-sec">
        <h2>3 · Research findings</h2>
        {research ? (
          <>
            <p className="xs-small">From {research.agent} V{research.agent_version}, run {research.execution_id}: {research.findings!.length} sourced findings, {research.unsupported?.length ?? 0} items flagged as unsupported. Retrieval of the source pages was done by a script outside Agent OS; the agent selected and cited from that text.</p>
            <ul className="xs-list">
              {research.findings!.map((f, i) => (
                <li key={i}><span className={`xs-tag xs-${f.scope}`}>{f.scope}</span> <span className="xs-tag">{f.topic}</span> {f.claim} <a href={f.source_url} target="_blank" rel="noreferrer">source</a></li>
              ))}
            </ul>
            {!!research.unsupported?.length && (
              <details><summary>Flagged as unsupported ({research.unsupported.length})</summary>
                <ul className="xs-list">{research.unsupported.map((u, i) => <li key={i}><b>{u.claim}</b> {u.reason}</li>)}</ul>
              </details>
            )}
          </>
        ) : <p className="xs-small">No successful research run recorded.</p>}
        {gear?.output_text && <details><summary>Gear Specialist output ({gear.agent} V{gear.agent_version}, real products only)</summary><Markdown text={gear.output_text} /></details>}
      </section>

      <section className="xs-sec">
        <h2>4 · Conservation review</h2>
        {guardians.length === 0 && <p className="xs-small">No review recorded.</p>}
        {guardians.map((g) => (
          <div key={g.execution_id} className="xs-review">
            <div><span className={`xs-pill xs-${g.review!.verdict}`}>{g.review!.verdict}</span> {g.agent} V{g.agent_version} · platform status <b>{g.status}</b> · {when(g.started).slice(11, 19)}
              {g.review!.checked_sentences != null && <> · {g.review!.checked_sentences} sentences checked</>}{g.review!.unsupported_count != null && <> · {g.review!.unsupported_count} unsupported</>} · {g.review!.issues.length} issues</div>
            {g.review!.issues.length > 0 && (
              <details><summary>Issues ({g.review!.issues.length})</summary>
                <ul className="xs-list">{g.review!.issues.map((it, i) => <li key={i}><span className={`xs-tag xs-sev-${it.severity}`}>{it.severity}</span> <span className="xs-tag">{it.category}</span> {it.problem}{it.quote && <><br /><i>“{it.quote}”</i></>}</li>)}</ul>
              </details>
            )}
          </div>
        ))}
        <p className="xs-small">The first review (V4) passed a draft that contained leftover citation markers and unsupported statements; the instructions were tightened, the next review failed it with 40 issues, the Storyteller revised the same entry, and the final review passed. A later run was blocked by a bad tool parameter and is listed above.</p>
      </section>

      <section className="xs-sec">
        <h2>5 · Generated content (Contentstack drafts)</h2>
        <div className="xs-flow">
          {STAGES.map((st) => <span key={st} className="xs-stage">{st}</span>)}
        </div>
        <div className="xs-cols">
          {locales.map((l) => {
            const s = S.story[l];
            if (!s || s.missing) return <div key={l} className="xs-card"><h3>{l}</h3><p className="xs-small">Not created.</p></div>;
            return (
              <div key={l} className="xs-card">
                <h3>{l} <span className={`xs-pill xs-stage-${(s.stage ?? "").replace(" ", "")}`}>{s.stage}</span></h3>
                <p className="xs-small">Version {s.version} · {s.published ? "published" : "unpublished draft"}</p>
                <b>{s.title}</b>
                <p className="xs-small">{s.kicker}</p>
                <p>{s.summary}</p>
                <details><summary>Read the story ({(s.body ?? "").split(/\s+/).length} words)</summary><Markdown text={s.body ?? ""} /></details>
                <a className="xs-link" href={s.edit_url} target="_blank" rel="noreferrer">Open draft in Contentstack</a>
              </div>
            );
          })}
        </div>
        <p className="xs-small">Human approval is required: no agent has publishing permission and no entry is published. The localized versions are still at Draft; only the en-us version has reached Review.</p>
      </section>

      <section className="xs-sec">
        <h2>6 · Agents and tools</h2>
        <div className="xs-cols">
          {S.agents.map((a) => (
            <div key={a.title} className="xs-card"><h3>{a.title}</h3><p className="xs-small">V{a.version} · {a.active ? "published" : "draft"}</p>
              <ul className="xs-list">{a.tools.map((t, i) => <li key={i}>{t.name} <span className="xs-tag">{t.type}</span></li>)}</ul></div>
          ))}
        </div>
        <p className="xs-small">Workflow: {S.workflow.map((w) => `${w.name} (${w.stages.join(" → ")})`).join("; ")}.</p>
      </section>
    </main>
  );
}

const CSS = `
.xs{padding:32px 5% 24px;max-width:1180px;margin:0 auto}
.xs-head h1{font-size:clamp(28px,4vw,48px);margin:6px 0 8px}
.xs-note{color:var(--muted);max-width:860px}
.xs-sec{margin-top:40px}
.xs-sec h2{font-size:22px;margin:0 0 12px;padding-top:6px;border-top:2px solid var(--line)}
.xs-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:10px}
.xs-kv{background:var(--panel);border-radius:var(--radius);padding:12px 14px;display:flex;flex-direction:column;gap:2px}
.xs-kv span{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}
.xs-small{color:var(--muted);font-size:14px}
.xs-link,.xs a{color:var(--accent);font-weight:700}
.xs-table{width:100%;border-collapse:collapse;font-size:14px}
.xs-table th,.xs-table td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
.xs-pill{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:800;background:var(--panel)}
.xs-success,.xs-PASS{background:#d9f3e3;color:#13633a}.xs-failed,.xs-FAIL{background:#fde0e0;color:#8f1d1d}.xs-blocked{background:#fdeccb;color:#8a5a00}
.xs-stage-Draft{background:#e5e7eb}.xs-stage-BrandCheck{background:#ede4fb;color:#5b21b6}.xs-stage-Review{background:#fdeccb;color:#8a5a00}.xs-stage-Approved{background:#d9f3e3;color:#13633a}
.xs-bad{color:#8f1d1d}
.xs-list{padding-left:18px;margin:8px 0}.xs-list li{margin:6px 0}
.xs-tag{display:inline-block;font-size:11px;font-weight:800;padding:1px 8px;border-radius:6px;background:var(--panel);color:var(--muted);text-transform:uppercase}
.xs-vanoise{background:#e0ecff;color:#1d4ed8}.xs-national{background:#fdeccb;color:#8a5a00}.xs-sev-high{background:#fde0e0;color:#8f1d1d}.xs-sev-medium{background:#fdeccb;color:#8a5a00}
.xs-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;margin:12px 0}
.xs-card{border:1px solid var(--line);border-radius:var(--radius);padding:16px}.xs-card h3{margin:0 0 6px;font-size:17px}
.xs-flow{display:flex;gap:8px;flex-wrap:wrap}.xs-stage{padding:4px 12px;border:1px dashed var(--line);border-radius:999px;font-size:13px;font-weight:700}
.xs-pre{white-space:pre-wrap;font:13px/1.5 ui-monospace,monospace;background:var(--panel);border-radius:var(--radius);padding:12px;max-height:420px;overflow:auto}
.xs-review{margin:10px 0;padding:10px 12px;background:var(--panel);border-radius:var(--radius)}
details>summary{cursor:pointer;font-weight:700;margin:6px 0}
.xs-md{font-size:15px;line-height:1.65;max-height:520px;overflow:auto;padding:4px 14px 10px;background:var(--panel);border-radius:var(--radius)}
.xs-md h3{font-size:19px;margin:18px 0 4px}.xs-md h4{font-size:16px;margin:16px 0 4px}.xs-md h5,.xs-md h6{font-size:14px;margin:12px 0 2px}
.xs-md p{margin:8px 0}.xs-md ul,.xs-md ol{margin:6px 0;padding-left:22px}.xs-md li{margin:3px 0}.xs-md a{word-break:break-all}
.xs-md code{background:#e9ecf6;border-radius:4px;padding:1px 5px;font-size:.88em}.xs-md pre{white-space:pre-wrap;background:#e9ecf6;border-radius:8px;padding:10px;overflow:auto}.xs-md hr{border:0;border-top:1px solid var(--line);margin:14px 0}
.xs-team{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:14px;margin-top:12px}
.xs-agent{border:1px solid var(--line);border-radius:var(--radius);padding:18px;background:#fff;display:flex;flex-direction:column;gap:6px}
.xs-agent h3{margin:2px 0 0;font-size:18px}.xs-role{margin:0;font-weight:600}
.xs-agent-top{display:flex;justify-content:space-between;align-items:center}
.xs-step{font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--accent)}
.xs-agent dl{margin:6px 0 0;display:grid;grid-template-columns:78px 1fr;gap:6px 10px;font-size:14px}.xs-agent dt{color:var(--muted);font-weight:700}.xs-agent dd{margin:0}
.xs-none{background:#e5e7eb}.xs-human{background:var(--panel)}
.xg svg{width:100%;height:auto;display:block;border-radius:12px}
.xs-h3{font-size:14px;margin:16px 0 6px;color:var(--muted)}
.xg-order{display:flex;flex-wrap:wrap;gap:6px;list-style:none;padding:0;margin:0}
.xg-order li{display:flex;align-items:center;gap:6px;font-size:12px;padding:3px 10px 3px 4px;border:1px solid var(--line);border-radius:999px;background:var(--panel)}
.xg-n{background:var(--ink);color:#fff;border-radius:999px;font-size:10px;font-weight:800;min-width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center}
.xg-dot{width:8px;height:8px;border-radius:50%}
`;
