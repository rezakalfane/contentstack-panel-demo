# Solution Builder — End-to-End Autonomous Stack Provisioning

This guide documents how the **Launchpad EMEA Solution Builder** (`http://localhost:3000/en/solution-builder`) turns a client brief into a live, localized, media-rich Contentstack EU stack and interactive **Visual Experience** storefront (`http://localhost:3004/<stack>`) with **zero manual steps**.

---

## 1. End-to-End Architecture

```mermaid
flowchart LR
  subgraph UI["Launchpad UI (:3000)"]
    SB["Solution Builder Wizard\n(6 Industries · Locales · Features)"]
    PS["Provision Stacks Panel\n(Async · Persist in localStorage)"]
    TM["Compare Templates Modal\n(All 6 Runnable Archetypes)"]
    SB --> PS
    SB --> TM
  end

  subgraph API["Next.js Server Runner"]
    ROUTE["/api/solution-provision\nGET · POST · DELETE"]
    RUNNER["provision-runner.ts\nParallel --generate\nSerialized 65s --run Queue"]
    JOBS["Disk Job Store\nruns/_jobs/<stack>.json"]
    ROUTE --> RUNNER
    RUNNER --> JOBS
  end

  subgraph AI["OpenAI Responses API"]
    LLM["gpt-6-luna\nRewrites & Translates\nReference Fixtures"]
  end

  subgraph CS["Contentstack EU"]
    CMA["CMA v3\nStack · Locales · Env (:3004)\nLive Preview · Visual Builder\nTaxonomies · Models · Entries"]
    DAM["Assets v2 (DAM)\nAuto-linked Space\nUpload HD JPEGs"]
    BULK["Bulk Publish (api_version 3.2)\nAssets + Entries (chunks of 10)\npublish_with_reference: true"]
    CMA --> DAM --> BULK
  end

  subgraph WEB["Solutions Storefront (:3004)"]
    GAL["Multi-Stack Gallery (/)"]
    SITE["Dynamic Storefront\n/<stack>/<locale>\nLive Preview + data-cslp"]
    GAL --> SITE
  end

  PS -- "POST /api/solution-provision" --> ROUTE
  RUNNER -- "Step 1: --generate" --> LLM
  RUNNER -- "Step 2: --run --confirm-stack" --> CMA
  BULK -- "Delivery CDN + Preview API" --> SITE
```

---

## 2. Async Provisioning & Rate-Limit Choreography

Contentstack enforces **1 stack creation per minute per organization**. The runner lets multiple brands generate AI content (`gpt-6-luna`) in parallel, then automatically serializes Contentstack provisioning with a live 65-second cooldown and automatic `429` retry. All state is persisted to disk (`contentstack/solution/runs/_jobs/<stack>.json`) and form selections are saved in `localStorage`, so you can safely leave the page and come back at any time.

```mermaid
sequenceDiagram
  actor User
  participant UI as Solution Builder (:3000)
  participant API as /api/solution-provision
  participant Py as real_run.py
  participant AI as OpenAI (gpt-6-luna)
  participant CS as Contentstack EU (CMA + AM v2)
  participant Web as Solutions App (:3004)

  User->>UI: Click "Provision" → "Confirm"
  UI->>API: POST { input, brandName, regenerate }
  API-->>UI: 202 Accepted (Job queued, saved to _jobs/<stack>.json)

  par Phase 1: AI Content Generation (runs in parallel across brands)
    API->>Py: python3 real_run.py --scenario ... --brand ... --generate
    Py->>AI: Rewrite reference fixtures + translate target locales
    AI-->>Py: Validated JSON fixtures (runs/<stack>/fixtures/)
  and Live Polling (survives navigation & refresh)
    UI->>API: GET /api/solution-provision (every 2s)
    API-->>UI: { status, progress %, step, logs[] }
  end

  rect rgb(245, 243, 255)
    Note over API,CS: Phase 2: Serialized Contentstack Provisioning (65s cooldown / auto-retry on 429)
    API->>Py: node with-session.mjs python3 real_run.py --run --confirm-stack sb-<slug>
    Py->>CS: 1. Create stack sb-<slug> & add target locales
    Py->>CS: 2. Configure preview env → http://localhost:3004/<stack>/<locale>
    Py->>CS: 3. Enable Live Preview & Visual Experience (POST /v3/stacks/settings)
    Py->>CS: 4. Issue Delivery + Preview tokens (.credentials/<stack>.env)
    Py->>CS: 5. Upload HD JPEGs → auto-linked Assets Space (eu-am-api)
    Py->>CS: 6. Create Taxonomies, Global Fields & 6 Content Types
    Py->>CS: 7. Inject asset UIDs into fixtures & seed localized entries
    Py->>CS: 8. Bulk Publish (api_version: 3.2, publish_with_reference: true)
    Py-->>API: Write runs/<stack>/site.json → Job 100% Completed
  end

  UI-->>User: Green "Open ↗" link → http://localhost:3004/<stack>
  User->>Web: Open Storefront or Contentstack Visual Experience
  Web->>CS: Fetch Delivery CDN + Live Preview drafts (with data-cslp tags)
```

---

## 3. Live UI Walkthrough

### 3.1 Solution Builder & Async Provision Stacks Panel
Select client details, pick any combination of the **6 runnable industries**, toggle **Focus** mode (`⌘.`) for full-width presentation, generate the **Solution PDF**, and provision one or multiple stacks directly below the action bar.

![Solution Builder with Provision Stacks panel](screenshots/solution-builder/01-solution-builder-provision.png)

### 3.2 Compare Templates Modal (All 6 Runnable Industries)
Clicking **Compare templates** in Step 2 (*Brands*) opens a side-by-side reference of the shared 6-Content-Type foundation and every industry's `brand_attributes`, taxonomies, audiences, color palette, and brand voice.

![Compare Templates Modal](screenshots/solution-builder/02-templates-comparison-modal.png)

### 3.3 Multi-Stack Solutions Gallery (`http://localhost:3004`)
Every provisioned stack writes `contentstack/solution/runs/<stack>/site.json` and immediately appears in the Solutions Gallery with its industry theme and language badges.

![Solutions Gallery](screenshots/solution-builder/03-solutions-gallery.png)

### 3.4 Complete Live Storefront with HD Assets & Visual Experience
Opening `http://localhost:3004/sb-alpina/it` renders live Contentstack Delivery CDN content, high-resolution DAM imagery (`eu-images.contentstack.com`), localized copy, and click-to-edit `data-cslp` tags for **Contentstack Visual Experience** (note the purple **Start Editing** button).

![Live Provisioned Storefront with HD CDN Images](screenshots/solution-builder/04-live-storefront-hd.png)

---

## 4. Template & Asset Organization

All 6 templates share the **same 6 Content Types** (`product`, `collection`, `story`, `campaign`, `site_settings`, `page`) and **4 shared Global Fields** (`seo`, `cta`, `media`, `editorial_metadata`). Each template adds its own `brand_attributes` Global Field, taxonomies, EN/FR/DE reference fixtures, and HD studio JPEGs (`≥ 1200 px` wide):

| Industry | Template Directory | Reference Brand | HD Assets (`assets/images/`) | Storefront Theme (`:3004`) |
| :--- | :--- | :--- | :--- | :--- |
| **Outdoor** | `contentstack/brands/summit/` | **SUMMIT** | 9 HD JPEGs (`hero`, `backpack`, `jacket`, `hiking`, `camping`, `ski`, `biking`, `guide`, `community`) | Forest green on warm stone |
| **Fashion** | `contentstack/brands/maison/` | **MAISON** | 6 HD JPEGs (`hero`, `knitwear`, `leather`, `outerwear`, `silk`, `journal`) | Warm gold on ivory (serif) |
| **Electronics** | `contentstack/brands/volt/` | **VOLT** | 6 HD JPEGs (`hero`, `gpu`, `cpu`, `board`, `ram`, `setup`) | Electric blue on obsidian |
| **Beauty** | `contentstack/brands/beauty/` | **LUMIÈRE** | 6 HD JPEGs (`hero`, `barrier-repair-serum`, `botanical-cleansing-balm`, `sheer-mineral-tint`, `cedar-neroli-eau`, `story-formula`) | Dusty rose on blush white (serif) |
| **Home** | `contentstack/brands/home/` | **NORDHAUS** | 6 HD JPEGs (`hero`, `fjord-oak-dining-table`, `atelier-linen-sofa`, `sola-bedside-lamp`, `veranda-teak-chair`, `story-daylight`) | Warm oak on sand |
| **Food** | `contentstack/brands/food/` | **TERROIR** | 6 HD JPEGs (`hero`, `early-harvest-olive-oil`, `piedmont-hazelnut-praline`, `bergamot-sparkling-tea`, `harvest-tasting-box`, `story-growers`) | Terracotta amber on cream (serif) |

---

## 5. Safety Guardrails & Honest Scope Boundary

### Built-In Safety Guardrails
- **Strict `sb-*` namespace:** Both `provision-runner.ts` and `guards.py` enforce `/^sb-[a-z0-9-]+$/`; the 4 core demo stacks (`launchpad`, `summit-experience`, `maison-experience`, `volt-experience`) are refused by name and by API key.
- **Preview-only publishing:** Entries and assets are only ever published to the `preview` environment (never `production`).
- **Idempotent re-runs:** Existing stacks, locales, tokens, assets (`sha256:<12>` tag), and entries are detected and resumed without duplicating or deleting data.
- **Local-only execution:** `/api/solution-provision` automatically disables itself (`enabled: false`) on hosted deployments where local CLI scripts are absent.

### Automated vs. Blueprint-Only Scope
| Capability | Status | Notes |
| :--- | :--- | :--- |
| Stack, Locales, Environments (`:3004`), Tokens | **Automated** | Created via EU CMA v3 (`with-session.mjs`) |
| Live Preview & Visual Experience | **Automated** | Enabled via `POST /v3/stacks/settings` + `data-cslp` tags in `apps/solutions` |
| HD Assets Upload, Entry Linking & Bulk Publish | **Automated** | Uploaded to auto-linked Space (`eu-am-api`), linked to entries, bulk-published (`api_version: 3.2`) |
| Taxonomies, Global Fields, 6 Content Types, Localized Entries | **Automated** | Rewritten & translated by `gpt-6-luna`, validated by `seed.py` |
| Live Multi-Stack Storefront (`:3004`) | **Automated** | Auto-discovered from `runs/<stack>/site.json` |
| Personalize, Lytics, Workflows, Agent OS, Brand Kit, Vercel/Launch | **Blueprint-only** | Scoped and estimated in Solution PDF; not provisioned by `real_run.py` |

---

## 6. Key Implementation Files

- **Web UI & Modals:** `site/components/solution/SolutionBuilder.tsx`, `site/components/solution/TemplatesModal.tsx`
- **Async Provisioning API & Queue:** `site/app/api/solution-provision/route.ts`, `site/lib/solution-builder/provision-runner.ts`
- **CLI Provisioning Engine:** `contentstack/solution/real_run.py`, `contentstack/solution/guards.py`, `contentstack/seed/brand_support.py`
- **Template Generators:** `contentstack/brands/_generate.py`, `contentstack/brands/_generate_extra_templates.py`
- **Solutions Storefront (`:3004`) & Visual Experience:** `apps/solutions/proxy.ts`, `apps/solutions/lib/data.ts`, `apps/solutions/app/(site)/[stack]/[locale]/layout.tsx`, `apps/solutions/components/Blocks.tsx`
