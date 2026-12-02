import Link from "next/link";
import { href, type Locale } from "@storefront/core";

// Homepage entry to the Expedition Studio page. Static, localized copy about the setup (no run data).
const COPY: Record<Locale, { eyebrow: string; title: string; text: string; cta: string; steps: string[]; note: string }> = {
  en: {
    eyebrow: "Expedition Studio",
    title: "How a story gets made: agents do the work, a person decides",
    text: "See the six AI agents behind our nature stories: who researches, who writes, who checks the facts and who has the last word. Real runs, real drafts, and nothing is published without a person.",
    cta: "Open the Expedition Studio",
    steps: ["Research", "Gear", "Story", "Review", "Translate", "Human decision"],
    note: "Drafts only · no agent publishes",
  },
  fr: {
    eyebrow: "Expedition Studio",
    title: "Comment naît un récit : les agents travaillent, une personne décide",
    text: "Découvrez les six agents IA derrière nos récits de nature : qui recherche, qui rédige, qui vérifie les faits et qui a le dernier mot. De vraies exécutions, de vrais brouillons, et rien n'est publié sans une personne.",
    cta: "Ouvrir l'Expedition Studio",
    steps: ["Recherche", "Matériel", "Récit", "Contrôle", "Traduction", "Décision humaine"],
    note: "Brouillons uniquement · aucun agent ne publie",
  },
  de: {
    eyebrow: "Expedition Studio",
    title: "So entsteht eine Geschichte: Agenten arbeiten, ein Mensch entscheidet",
    text: "Lernen Sie die sechs KI-Agenten hinter unseren Naturgeschichten kennen: wer recherchiert, wer schreibt, wer die Fakten prüft und wer das letzte Wort hat. Echte Läufe, echte Entwürfe, und nichts wird ohne einen Menschen veröffentlicht.",
    cta: "Expedition Studio öffnen",
    steps: ["Recherche", "Ausrüstung", "Geschichte", "Prüfung", "Übersetzung", "Entscheidung durch Mensch"],
    note: "Nur Entwürfe · kein Agent veröffentlicht",
  },
};

export function StudioBanner({ locale }: { locale: Locale }) {
  const c = COPY[locale] ?? COPY.en;
  return (
    <section className="xb" aria-label={c.eyebrow}>
      <style>{CSS}</style>
      <div className="xb-copy">
        <div className="eyebrow xb-eyebrow">{c.eyebrow}</div>
        <h2 className="xb-title">{c.title}</h2>
        <p className="xb-text">{c.text}</p>
        <Link className="btn xb-cta" href={href(locale, "/expedition-studio")}>{c.cta} <span aria-hidden="true">→</span></Link>
      </div>
      <div className="xb-flow">
        <ol aria-label={c.steps.join(", ")}>
          {c.steps.map((s, i) => (
            <li key={s} className={i === c.steps.length - 1 ? "xb-human" : ""}><span className="xb-dot">{i + 1}</span>{s}</li>
          ))}
        </ol>
        <div className="xb-note">{c.note}</div>
      </div>
    </section>
  );
}

const CSS = `
.xb{margin:72px 5% 0;border-radius:var(--radius);overflow:hidden;color:#fff;display:grid;grid-template-columns:1.15fr 1fr;gap:0;position:relative;
  background:radial-gradient(900px 380px at 100% 0%,#7135bf66,transparent 60%),radial-gradient(700px 320px at 0% 100%,#2b6cb055,transparent 60%),linear-gradient(135deg,#0f1530,#151b3e 55%,#1c2250)}
.xb::before{content:"";position:absolute;inset:0;opacity:.18;pointer-events:none;
  background:linear-gradient(160deg,transparent 58%,#fff 58.2%,transparent 58.6%),linear-gradient(200deg,transparent 66%,#fff 66.2%,transparent 66.6%),linear-gradient(170deg,transparent 74%,#fff 74.2%,transparent 74.6%)}
.xb-copy{position:relative;padding:52px 48px}
.xb-eyebrow{color:#c7b6ff}
.xb-title{font-size:clamp(26px,3vw,40px);line-height:1.1;font-weight:900;letter-spacing:-.025em;margin:10px 0 14px}
.xb-text{color:#c9d0ea;max-width:560px;margin:0 0 26px;font-size:16px}
.xb-cta{height:50px;gap:10px;background:#fff;color:var(--ink);transition:transform .15s,box-shadow .15s}
.xb-cta:hover{transform:translateY(-2px);box-shadow:0 10px 28px #0006}
.xb-flow{position:relative;padding:48px 48px 48px 8px;display:flex;flex-direction:column;justify-content:center;gap:16px}
.xb-flow ol{list-style:none;margin:0;padding:0 0 0 22px;position:relative;display:flex;flex-direction:column;gap:12px}
.xb-flow ol::before{content:"";position:absolute;left:35px;top:14px;bottom:14px;width:2px;background:linear-gradient(#8b7bff,#8b7bff55)}
.xb-flow li{position:relative;display:flex;align-items:center;gap:14px;padding:10px 16px 10px 10px;border:1px solid #ffffff22;border-radius:999px;background:#ffffff10;backdrop-filter:blur(4px);font-weight:700;font-size:15px}
.xb-dot{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:#7135bf;font-size:13px;font-weight:800}
.xb-human{border-color:#fbbf2488;background:#fbbf2418}.xb-human .xb-dot{background:#fbbf24;color:#151b3e}
.xb-note{padding-left:22px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#aab3d1}
@media (max-width:900px){.xb{grid-template-columns:1fr}.xb-copy{padding:36px 26px 12px}.xb-flow{padding:12px 26px 36px}}
`;
