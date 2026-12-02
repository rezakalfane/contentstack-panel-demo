// SVG diagrams generated from the blueprint (no diagram runtime): the same markup renders on the page and in the PDF.
import catalog from "@/lib/solution-builder/catalog.json";
import type { Blueprint } from "@/lib/solution-builder/blueprint";

const C = { ink: "#1a1919", line: "#c9c7c7", paper: "#ffffff", ameth: "#ac75ff", amethSubtle: "#eae3f6", shade: "#654a8c", sky: "#899cfa", mint: "#b0f7ba", cement: "#637492", amber: "#f2c46d" };

function Box({ x, y, w, h, title, lines = [], fill = C.paper, stroke = C.line, dashed = false, titleColor = C.ink }: { x: number; y: number; w: number; h: number; title: string; lines?: string[]; fill?: string; stroke?: string; dashed?: boolean; titleColor?: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={10} fill={fill} stroke={stroke} strokeWidth={1.5} strokeDasharray={dashed ? "6 4" : undefined} />
      <text x={x + 12} y={y + 22} fontSize={13} fontWeight={700} fill={titleColor}>{title}</text>
      {lines.map((l, i) => (
        <text key={i} x={x + 12} y={y + 40 + i * 15} fontSize={11} fill={C.cement}>{l}</text>
      ))}
    </g>
  );
}

function Arrow({ x1, y1, x2, y2, label, color = C.cement }: { x1: number; y1: number; x2: number; y2: number; label?: string; color?: string }) {
  const mx = x1 + (x2 - x1) * 0.45, my = Math.min(y1, y2) + Math.abs(y2 - y1) * 0.45;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.5} markerEnd="url(#arrow)" />
      {label && <text x={mx} y={my - 6} fontSize={10} fill={color} textAnchor="middle" stroke="#fff" strokeWidth={3} paintOrder="stroke">{label}</text>}
    </g>
  );
}

const Defs = () => (
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill={C.cement} />
    </marker>
  </defs>
);

/** Platform architecture: authors and agents -> Contentstack org (one stack per brand + shared services) -> hosting -> visitors. */
export function ArchitectureDiagram({ bp }: { bp: Blueprint }) {
  const f = bp.input.features;
  const n = bp.brands.length;
  const rowH = 86, top = 70;
  const stacksH = n * rowH + 10;
  const services = [
    f.dam && { t: "Assets (DAM)", l: ["1 space,", "folder per brand"] },
    f.personalize && { t: "Personalize", l: [`${n} project(s),`, f.lytics ? "3 audiences + Lytics" : "3 audiences each"] },
    f.agents && { t: "Agent OS", l: ["3 agents, drafts only", "human approves"] },
    f.brandKit && { t: "Brand Kit", l: ["voice per brand", "+ Knowledge Vault"] },
    f.governance && { t: "Workflow", l: ["4 stages + Brand", "Check sidebar app"] },
  ].filter(Boolean) as { t: string; l: string[] }[];
  const perRow = 3;
  const svcRows = Math.ceil(services.length / perRow);
  const svcH = 70;
  const orgH = stacksH + (services.length ? svcRows * (svcH + 10) + 30 : 0) + 50;
  const H = top + orgH + 30;
  const W = 1000;
  const orgX = 230, orgW = 470, hostX = 760;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Solution architecture" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <Defs />
      <text x={0} y={24} fontSize={16} fontWeight={700} fill={C.ink}>{bp.input.client}: platform architecture</text>
      <text x={0} y={44} fontSize={11} fill={C.cement}>{n} brand(s) · {bp.locales.length} locale(s): {bp.locales.join(", ")} · hosting: {bp.hosting === "vercel" ? "Vercel" : "Contentstack Launch"}</text>
      <Box x={0} y={top + 10} w={180} h={70} title="Editors" lines={["Visual Editor, Live Preview", "approve in the workflow"]} fill={C.amethSubtle} stroke={C.ameth} />
      {f.agents && <Box x={0} y={top + 100} w={180} h={70} title="AI agents" lines={["draft, check, localize", "drafts only"]} fill={C.amethSubtle} stroke={C.ameth} dashed />}
      <Box x={0} y={top + (f.agents ? 190 : 100)} w={180} h={70} title="Content generation" lines={[`${bp.input.generation.model} (${bp.input.generation.effort})`, "sample copy, labelled"]} stroke={C.amber} dashed />
      <rect x={orgX} y={top} width={orgW} height={orgH} rx={14} fill="#faf8fe" stroke={C.ameth} strokeWidth={1.5} />
      <text x={orgX + 14} y={top + 24} fontSize={13} fontWeight={700} fill={C.shade}>Contentstack organization (EU)</text>
      {bp.brands.map((b, i) => (
        <g key={b.stack}>
          <Box x={orgX + 14} y={top + 38 + i * rowH} w={orgW - 28} h={rowH - 12} title={`${b.name} · stack ${b.stack}`} lines={[`${b.contentTypes.length} content types · ${b.attributes.length} brand attributes (${b.archetype.status})`, `${b.entryCount} entries x ${bp.locales.length} locale(s) · ${b.images} images · env: preview, production`]} stroke={b.status === "proven" ? C.ameth : C.amber} dashed={b.status !== "proven"} />
          <Arrow x1={orgX + orgW} y1={top + 38 + i * rowH + 30} x2={hostX} y2={top + 38 + i * rowH + 30} label="Delivery API" />
          <Box x={hostX} y={top + 38 + i * rowH} w={240} h={rowH - 12} title={`${b.name} site (proposed)`} lines={[b.site.replace("https://", ""), b.personalize ? "Personalize edge: hero by audience" : "static + ISR"]} fill="#fffaf0" stroke={C.amber} dashed />
        </g>
      ))}
      {services.map((s, i) => {
        const w = (orgW - 28 - (perRow - 1) * 10) / perRow;
        const row = Math.floor(i / perRow), col = i % perRow;
        return <Box key={s.t} x={orgX + 14 + col * (w + 10)} y={top + 38 + stacksH + 20 + row * (svcH + 10)} w={w} h={svcH} title={s.t} lines={s.l} fill={C.amethSubtle} stroke={C.ameth} />;
      })}
      <Arrow x1={180} y1={top + 45} x2={orgX} y2={top + 60} label="CMA" />
      {f.agents && <Arrow x1={180} y1={top + 135} x2={orgX} y2={top + 135} label="tools" />}
      <Arrow x1={180} y1={top + (f.agents ? 225 : 135)} x2={orgX} y2={top + (f.agents ? 205 : 140)} label="seed" />
      <text x={0} y={H - 8} fontSize={10} fill={C.cement}>Purple: proven in this demo · amber, dashed: proposed or AI-generated (sites need a storefront for generated stacks)</text>
    </svg>
  );
}

/** Content model: content types as boxes, reference fields as arrows (from the real shared model). */
export function ModelDiagram({ withPersonalize, withAgents }: { withPersonalize: boolean; withAgents: boolean }) {
  const pos: Record<string, [number, number]> = { page: [20, 70], site_settings: [20, 250], campaign: [270, 70], collection: [520, 70], product: [770, 160], story: [520, 250], home_personalization: [270, 250], editorial_brief: [770, 330] };
  const types = [...catalog.contentTypes.map((c) => ({ uid: c.uid, name: c.name, fields: c.fields })), ...(withPersonalize ? [catalog.featureContentTypes.home_personalization] : []), ...(withAgents ? [catalog.featureContentTypes.editorial_brief] : [])];
  const W = 1000, H = withAgents ? 430 : 360, bw = 200, bh = 90;
  const refs: [string, string, string][] = [];
  for (const t of types) for (const fl of t.fields as { uid: string; type: string; ref?: string[] | string }[]) {
    if (fl.type !== "reference") continue;
    const targets = fl.ref ? ([] as string[]).concat(fl.ref) : t.uid === "home_personalization" ? ["product"] : t.uid === "editorial_brief" ? ["story"] : [];
    for (const r of targets) if (pos[r] && pos[t.uid]) refs.push([t.uid, r, fl.uid]);
  }
  const center = (u: string): [number, number] => [pos[u][0] + bw / 2, pos[u][1] + bh / 2];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Content model" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <Defs />
      <text x={0} y={24} fontSize={16} fontWeight={700} fill={C.ink}>Content model (shared by every brand)</text>
      <text x={0} y={44} fontSize={11} fill={C.cement}>Arrows are reference fields. The page is assembled from modular blocks; brand_attributes is the only part that changes per industry.</text>
      {refs.map(([a, b, l], i) => {
        const [x1, y1] = center(a), [x2, y2] = center(b);
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
        const sx = x1 + (dx / len) * 70, sy = y1 + (dy / len) * 46, ex = x2 - (dx / len) * 80, ey = y2 - (dy / len) * 50;
        return <Arrow key={i} x1={sx} y1={sy} x2={ex} y2={ey} label={l} />;
      })}
      {types.map((t) => {
        const [x, y] = pos[t.uid] ?? [0, 0];
        const feature = t.uid === "home_personalization" || t.uid === "editorial_brief";
        return <Box key={t.uid} x={x} y={y} w={bw} h={bh} title={t.uid} lines={[`${t.fields.length} fields`, feature ? (t.uid === "home_personalization" ? "Personalize variants" : "agent mission record") : t.uid === "page" ? "blocks: hero, grid, story…" : t.uid === "product" ? "+ brand_attributes" : ""]} fill={feature ? C.amethSubtle : C.paper} stroke={C.ameth} />;
      })}
    </svg>
  );
}
