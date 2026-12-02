# Contentstack Provisioning & Industry Templates

This directory contains the minimal runtime assets and scripts required to provision and seed Contentstack stacks from the **Launchpad EMEA Solution Builder** (or directly from the CLI).

## Layout

- `solution/` — Autonomous provisioning engine (`real_run.py`, `generate.py`, `guards.py`, `llm.py`, `rewrite.py`) and unit tests (`test_solution.py`, `test_real_run.py`).
- `seed/` — Idempotent Contentstack CMA seeder (`seed.py`) and brand model loader (`brand_support.py`).
- `provision/with-session.mjs` — Passes the active Contentstack CLI (`csdx`) auth session into provisioning runs without writing tokens to disk.
- `brands/{summit,maison,volt,beauty,home,food}/` — Six runnable industry templates (`model/`, `fixtures/`, `assets/manifest.json`, and HD editorial JPEGs in `assets/images/`).
- `shared/global_fields/` & `model/global_fields/` — Shared global fields (`seo`, `cta`, `media`, etc.) reused across all brand templates.
- `apps/brand-check-sidebar/` — Contentstack Developer Hub Sidebar Extension for editorial brand-compliance checks.

## CLI usage

```bash
# 1. Generate brand-adapted copy (writes to contentstack/solution/runs/<stack>/, gitignored)
python3 contentstack/solution/real_run.py \
  --scenario contentstack/solution/scenarios/fashion-1.json \
  --brand "Atelier Nord" --generate

# 2. Provision the EU Contentstack stack, upload DAM assets, seed entries, and bulk-publish
node contentstack/provision/with-session.mjs \
  python3 contentstack/solution/real_run.py \
  --scenario contentstack/solution/scenarios/fashion-1.json \
  --brand "Atelier Nord" --run --confirm-stack sb-atelier-nord
```

## Tests

```bash
python3 -m unittest contentstack/solution/test_solution.py contentstack/solution/test_real_run.py
```
