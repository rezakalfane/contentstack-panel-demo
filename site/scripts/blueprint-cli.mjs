#!/usr/bin/env node
// Print the Solution Builder blueprint for an input file, as JSON (used by contentstack/solution/real_run.py so the real run
// follows exactly the plan the page shows).   node --experimental-strip-types site/scripts/blueprint-cli.mjs <input.json>
import fs from "node:fs";
import { blueprint } from "../lib/solution-builder/blueprint.ts";
import { sanitize } from "../lib/solution-builder/encode.ts";

const file = process.argv[2];
if (!file) { console.error("usage: blueprint-cli.mjs <input.json>"); process.exit(2); }
const bp = blueprint(sanitize(JSON.parse(fs.readFileSync(file, "utf8"))));
process.stdout.write(JSON.stringify({
  input: bp.input, errors: bp.errors, locales: bp.locales, hosting: bp.hosting,
  brands: bp.brands.map((b) => ({ name: b.name, slug: b.slug, stack: b.stack, industry: b.archetype.id, status: b.status, reference: b.archetype.reference ?? null, entries: b.entries, images: b.images })),
  totals: bp.totals, calls: bp.calls,
}, null, 1));
