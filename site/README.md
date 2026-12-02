# Launchpad EMEA: site

A fictional partner enablement hub for Contentstack AXP: role-based learning paths, Build Days, playbooks and partner tiers, in English, German and French. Next.js 16 (App Router, TypeScript, Tailwind 4). The fonts are Instrument Serif and Inter, and the palette follows the Contentstack style.

> This is a demo site. The partners, people and events are fictional, and it is not an official Contentstack website.

## Run

```bash
npm install
npm run dev          # http://localhost:3000 → redirects to /en
npm run build        # also runs the type check
```

`predev` and `prebuild` copy the shared fixtures from `../contentstack/fixtures` into `content/fixtures/`, which is gitignored. The seed script reads the same files, so the site and the stack always show the same content.

## Routes

| Route | What it shows |
|---|---|
| `/en`, `/de`, `/fr` | Home page built from modular blocks: hero, feature grid, paths, events, playbooks, tiers, FAQ, CTA |
| `/[locale]/paths/[slug]` | Learning path: modules, outcome, certification, expert, next Build Day |
| `/[locale]/events/[slug]` | Event: agenda, host, capacity |
| `/[locale]/playbooks` | Playbooks page; `?industry=retail\|travel\|manufacturing\|media` filters by taxonomy |
| `/llms.txt` | A summary of the hub written for AI agents (paths, events, playbooks) |

## Personas (simulated Personalize)

Use the **Viewing as** menu, or add `?persona=` to the URL. The choice is saved in a cookie.

| id | Persona | Audiences | What changes |
|---|---|---|---|
| `guest` | Visitor | none | Base content |
| `new-dev` | **Lena**, a developer at a new partner agency in Munich | new_partner, developer | Hero says "first 30 days"; developer paths listed first |
| `new-seller` | Tom | new_partner, seller | Onboarding hero; seller paths listed first |
| `elite-dev` | Aisha | elite_partner, developer | Co-sell hero; elite announcement |
| `elite-seller` | Marc | elite_partner, seller | Co-sell hero; seller paths listed first; elite announcement |

In fixtures mode, the `variants` stored in the fixtures are merged in order: tier first, then role. In live mode the Personalize Edge SDK (EU) picks the variant in `proxy.ts` and the Delivery API returns it; impressions and one conversion are tracked, and the Experience Inspector (demo mode) shows each decision with its evidence (`docs/contentstack-implementation/09`, `11`, `12`, `16`).

## Data modes

- `DATA_MODE=fixtures` (the default): works offline and needs no credentials.
- `DATA_MODE=live`: uses the Contentstack Delivery SDK (`lib/content/live.ts`), creating a new stack per request so `livePreviewQuery` stays isolated. It includes references for the page blocks and falls back to published content when a Live Preview hash is stale. With `CONTENTSTACK_LIVE_PREVIEW=true` it also adds edit tags (`data-cslp`) and starts the Live Preview SDK in SSR builder mode (`components/LivePreviewInit.tsx`). **This mode is written but untested.** It needs a stack seeded by `../contentstack/seed/seed.py`, plus a delivery token and a preview token. Those tokens can only be created in the Contentstack app.

Copy `.env.example` to `.env.local` and fill in the values. Never commit `.env.local`.

## Layout

```
app/[locale]/layout.tsx      root layout: fonts, announcement, header (persona + locale menus), footer
app/[locale]/…               pages listed above
app/llms.txt/route.ts        agent-ready summary
proxy.ts                     locale redirect, persona header/cookie, Personalize decision (Edge SDK)
lib/content/                 index (mode switch), fixtures, live (Delivery SDK), merge, types
components/Blocks.tsx        one renderer per modular block
```

## Ask AI (Atlas Knowledge) and hosting

The Ask AI panel calls Atlas Knowledge from the server route `/api/assistant` (`lib/assistant/`). It needs `KNOWLEDGE_API_URL` and `KNOWLEDGE_API_KEY` and a running Atlas, which only exists on the author's machine. `ASSISTANT_ENABLED=false`, or a missing service configuration, switches the whole assistant off: no button, entry card or panel (`assistantAvailable()`, covered by `tests/assistant/availability.test.ts`). `npm test` runs the assistant unit tests.

## Hosting on Contentstack Launch

Hosting recipe and the known traps (the `prebuild` fixture sync needs the repo's parent folder, so the deployed copy is staged without it): `../docs/contentstack-implementation/31-hosting.md`. The hosted copy is `DATA_MODE=live`, demo mode on, Ask AI off, Live Preview off.

## Routes added since the first version

| Route | What |
|---|---|
| `/api/assistant` | Ask AI adapter (server only) |
| `/[locale]/...` | Inspector drawer and overlay in demo mode (`LAUNCHPAD_DEMO_MODE=true`) |
