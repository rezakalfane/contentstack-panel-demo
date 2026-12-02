#!/usr/bin/env node
// Save the Solution document as a PDF through the running site's /api/solution-pdf route (headless Chromium, with a
// contents page that has working links and page numbers).
//   node site/scripts/solution-pdf.mjs [--base http://localhost:3000] [--input <encoded>] [--out <file.pdf>]
import fs from "node:fs";
import path from "node:path";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg("--base", "http://localhost:3000");
const input = arg("--input", "");
const out = path.resolve(arg("--out", "solution.pdf"));

const res = await fetch(`${base}/api/solution-pdf${input ? `?i=${input}` : ""}`);
if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
fs.writeFileSync(out, Buffer.from(await res.arrayBuffer()));
console.log("wrote", out, `${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
