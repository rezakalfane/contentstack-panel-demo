// Node graph of the Expedition Studio setup, drawn from the real snapshot (agents, versions, tools, last run status).
// Dashed links = tools configured on the Orchestrator (agents added as tools). They are drawn as configured, not as executed:
// the Orchestrator has not run, so the real hand-offs are listed in the "Executed order" strip below the graph.
type Agent = { title: string; version: number; active: boolean; tools: { name: string; type: string }[] };
type Exec = { execution_id: string; agent: string; status: string; started: string };

const COLOR: Record<string, string> = { success: "#34d399", failed: "#f87171", blocked: "#fbbf24", none: "#6b7280" };
const SHORT: Record<string, string> = {
  "Nature Researcher": "NR", "Gear Specialist": "GS", "Nature Storyteller": "NS", "Conservation Guardian": "CG", "Localization Specialist": "LS",
};
const ORDER = ["Nature Researcher", "Gear Specialist", "Nature Storyteller", "Conservation Guardian", "Localization Specialist"];

export function StudioGraph({ agents, executions, brief, story }: {
  agents: Agent[]; executions: Exec[];
  brief: { title: string; status: string };
  story: Record<string, { stage?: string; version?: number; missing?: boolean }>;
}) {
  const by = (n: string) => agents.find((a) => a.title === n);
  const stat = (n: string) => {
    const r = executions.filter((e) => e.agent === n);
    return { runs: r.length, ok: r.filter((e) => e.status === "success").length, last: r.length ? r[r.length - 1].status : "none" };
  };
  const orch = by("Expedition Orchestrator");
  const orchCms = (orch?.tools ?? []).filter((t) => t.type !== "agent");
  const subs = ORDER.map((n) => by(n)).filter(Boolean) as Agent[];
  const nodes = [...orchCms.map((t) => ({ kind: "cms" as const, name: t.name, agent: undefined as Agent | undefined })), ...subs.map((a) => ({ kind: "agent" as const, name: a.title, agent: a }))];
  const W = 1200, step = W / (nodes.length + 1), cy = 420, port = { x: 600, y: 268 };
  const locales = ["en-us", "fr-fr", "de-de"].map((l) => `${l.slice(0, 2)} ${story[l]?.missing ? "missing" : story[l]?.stage ?? "?"}`);

  return (
    <div className="xg">
      <svg viewBox={`0 0 ${W} 640`} role="img" aria-label="Expedition Studio setup graph">
        <defs>
          <marker id="xg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#8b93a7" /></marker>
          <pattern id="xg-dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="#2a2e3a" /></pattern>
        </defs>
        <rect width={W} height="640" rx="12" fill="#15171e" />
        <rect width={W} height="640" rx="12" fill="url(#xg-dots)" />

        {/* flow: brief -> orchestrator -> drafts */}
        <line x1="258" y1="222" x2="466" y2="222" stroke="#8b93a7" strokeWidth="1.6" markerEnd="url(#xg-arrow)" />
        <line x1="744" y1="222" x2="946" y2="222" stroke="#8b93a7" strokeWidth="1.6" markerEnd="url(#xg-arrow)" />

        <Box x={44} y={182} w={214} h={80} icon="▶" accent="#f59e0b" title="Brief" sub="editorial_brief entry" note={`status: ${brief.status}`} />
        <g>
          <rect x="470" y="160" width="274" height="108" rx="12" fill="#1f222b" stroke="#3a3f4f" />
          <rect x="486" y="176" width="34" height="34" rx="9" fill="#2b2547" /><text x="503" y="199" textAnchor="middle" fontSize="16" fill="#a78bfa">⚙</text>
          <text x="530" y="190" fontSize="16" fontWeight="700" fill="#f3f4f6">Expedition Orchestrator</text>
          <text x="530" y="208" fontSize="12" fill="#9ca3af">Supervisor · V{orch?.version} · agents as tools</text>
          <text x="486" y="248" fontSize="11" fill="#9ca3af">Tools</text>
          <text x="660" y="248" fontSize="11" fill={COLOR.none}>never run</text>
          <circle cx={port.x} cy={port.y - 2} r="5" fill="#9ca3af" />
        </g>
        <Box x={950} y={182} w={214} h={80} icon="⚑" accent="#34d399" title="Story drafts" sub="story entry · unpublished" note={locales.join(" · ")} />

        {/* tool links */}
        {nodes.map((n, i) => {
          const x = step * (i + 1);
          return <path key={n.name} d={`M ${port.x} ${port.y} C ${port.x} 330, ${x} 330, ${x} ${cy - 34}`} fill="none" stroke="#6b7280" strokeWidth="1.4" strokeDasharray="5 5" />;
        })}

        {nodes.map((n, i) => {
          const x = step * (i + 1);
          const s = n.kind === "agent" ? stat(n.name) : { runs: 0, ok: 0, last: "none" };
          const ring = n.kind === "agent" ? COLOR[s.last] : "#60a5fa";
          const label = n.kind === "agent" ? n.name : n.name.replace("Get Single Entry", "Get brief").replace("Update an Entry", "Update brief");
          return (
            <g key={n.name}>
              <circle cx={x} cy={cy} r="32" fill="#1f222b" stroke={ring} strokeWidth="2.5" />
              <text x={x} y={cy + 6} textAnchor="middle" fontSize="15" fontWeight="700" fill={n.kind === "agent" ? "#93c5fd" : "#86efac"}>{n.kind === "agent" ? SHORT[n.name] : "CMS"}</text>
              <text x={x} y={cy + 56} textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#f3f4f6">{label}</text>
              <text x={x} y={cy + 72} textAnchor="middle" fontSize="11" fill="#9ca3af">
                {n.kind === "agent" ? `V${n.agent!.version} · ${s.ok}/${s.runs} runs ok` : n.kind === "cms" ? "Agent tool" : ""}
              </text>
              {(n.agent?.tools ?? []).map((t, j) => (
                <g key={j}>
                  <rect x={x - 62} y={cy + 86 + j * 24} width="124" height="20" rx="10" fill="#222633" stroke="#343a4d" />
                  <text x={x} y={cy + 100 + j * 24} textAnchor="middle" fontSize="10.5" fill="#cbd5e1">{t.name.length > 22 ? t.name.slice(0, 21) + "…" : t.name}</text>
                </g>
              ))}
            </g>
          );
        })}

        <g fontSize="11" fill="#9ca3af">
          <line x1="40" y1="612" x2="76" y2="612" stroke="#8b93a7" strokeWidth="1.6" /><text x="84" y="616">data flow</text>
          <line x1="170" y1="612" x2="206" y2="612" stroke="#6b7280" strokeWidth="1.4" strokeDasharray="5 5" /><text x="214" y="616">tool link, configured (agent-as-tool not executed)</text>
          {(["success", "failed", "blocked", "none"] as const).map((k, i) => (
            <g key={k}><circle cx={560 + i * 120} cy="611" r="6" fill="none" stroke={COLOR[k]} strokeWidth="2.5" /><text x={572 + i * 120} y="616">{k === "none" ? "never run" : `last run ${k}`}</text></g>
          ))}
        </g>
      </svg>
    </div>
  );
}

function Box({ x, y, w, h, icon, accent, title, sub, note }: { x: number; y: number; w: number; h: number; icon: string; accent: string; title: string; sub: string; note: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="12" fill="#1f222b" stroke="#3a3f4f" />
      <rect x={x + 14} y={y + 14} width="34" height="34" rx="9" fill="#2a2a22" /><text x={x + 31} y={y + 37} textAnchor="middle" fontSize="16" fill={accent}>{icon}</text>
      <text x={x + 58} y={y + 29} fontSize="15" fontWeight="700" fill="#f3f4f6">{title}</text>
      <text x={x + 58} y={y + 46} fontSize="11" fill="#9ca3af">{sub}</text>
      <text x={x + 14} y={y + 70} fontSize="10.5" fill="#cbd5e1">{note.length > 44 ? note.slice(0, 43) + "…" : note}</text>
    </g>
  );
}

export function ExecutedOrder({ executions }: { executions: Exec[] }) {
  return (
    <ol className="xg-order">
      {executions.map((e, i) => (
        <li key={e.execution_id} title={`${e.agent} · ${e.status}`}>
          <span className="xg-n">{i + 1}</span>
          <span className="xg-dot" style={{ background: COLOR[e.status] ?? COLOR.none }} />
          {e.agent}
        </li>
      ))}
    </ol>
  );
}
