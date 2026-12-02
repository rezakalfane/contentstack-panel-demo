# Launchpad EMEA — Contentstack Multi-Brand & Solution Builder

A multi-brand Contentstack AXP reference implementation combining a partner enablement hub (**Launchpad EMEA**), three live industry storefronts (**SUMMIT**, **MAISON**, **VOLT**), an autonomous **Solution Builder** that provisions new Contentstack stacks across six industries, and **Contentstack Developer Hub** apps for cross-brand release governance.

## Repository structure

| Path | Description |
|---|---|
| `site/` | **Launchpad EMEA** — Next.js partner enablement hub with live Contentstack Delivery, Live Preview, Personalize + Lytics Experience Inspector, and the **Solution Builder** (`/en/solution-builder`) |
| `apps/summit`, `apps/maison`, `apps/volt` | Three multi-locale (`en-us`, `fr-fr`, `de-de`) brand storefronts built on the shared `packages/storefront` package. `apps/summit` also hosts the Developer Hub Full Page Apps (`/calendar`, `/radar`, `/compare`) and Campaign Sign-Off PDF export |
| `apps/solutions` | Dynamic storefront gallery (`:3004`) that renders any stack provisioned by the Solution Builder live from Contentstack Delivery + Live Preview / Visual Experience |
| `packages/storefront/` | Shared Contentstack Delivery, Live Preview, Personalize Edge, and Experience Inspector library |
| `contentstack/` | Autonomous Solution Builder provisioning engine (`solution/`), idempotent stack/entry seeder (`seed/`), CLI session wrapper (`provision/with-session.mjs`), 6 runnable industry templates with HD editorial assets (`brands/{summit,maison,volt,beauty,home,food}`), shared global fields (`shared/`, `model/global_fields/`), and the Brand Check Sidebar extension (`apps/brand-check-sidebar/`) |
| `docs/solution-builder-provisioning.md` | Illustrated architecture and usage guide for the Solution Builder & autonomous stack provisioning |

## Key capabilities

- **Multi-brand composable architecture**: shared content model across 6 industry templates (`outdoor`, `fashion`, `electronics`, `beauty`, `home`, `food`) with industry-specific global field attributes, taxonomies, and HD editorial assets.
- **Autonomous Solution Builder**: configure brands, industries, locales, and capabilities in the Launchpad UI, export a Solution PDF, and provision live EU Contentstack stacks end-to-end (stack creation, environments, Live Preview & Visual Experience settings, Contentstack Assets Space upload, schema & localized entry seeding, and bulk publishing with references).
- **Personalization & Experience Inspector**: dual-experience Contentstack Personalize (persona + Lytics behavioral audiences) with a live in-page inspector.
- **Cross-brand Release Governance**: Developer Hub Full Page Apps for a unified Release Calendar, Readiness & Conflict Guardrails, live thermal Parity & Drift Radar, Audience × Time side-by-side Compare, and 1-click Campaign Sign-Off Pack PDF generation.

## Local development

```bash
npm install

# Launchpad EMEA + Solution Builder (http://localhost:3000)
cd site && npm run dev

# Brand storefronts (:3001 MAISON, :3002 SUMMIT + Release Governance, :3003 VOLT, :3004 Solutions)
npm run dev:maison
npm run dev:summit
npm run dev:volt
npm run dev:solutions
```

Copy the relevant `.env.example` to `.env.local` in each app before running in live mode. See `docs/solution-builder-provisioning.md` and `contentstack/README.md` for provisioning details.
