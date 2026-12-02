// Copies the shared seed fixtures (../contentstack/fixtures) into content/fixtures so the
// site and the seed script read the same content. Runs before dev and build.
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "..", "..", "contentstack", "fixtures");
const dest = join(here, "..", "content", "fixtures");
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
const files = readdirSync(src).filter((f) => f.endsWith(".json"));
for (const f of files) cpSync(join(src, f), join(dest, f));
console.log(`synced ${files.length} fixture files`);

// Experience Inspector catalog: experience/variant/audience NAMES from contentstack/personalize/state.json
// (non-secret ids, no tokens), so the inspector never guesses names from alias order.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const statePath = join(here, "..", "..", "contentstack", "personalize", "state.json");
const catalogPath = join(here, "..", "lib", "inspector", "catalog.json");
const catalog = { experiences: {} };
if (existsSync(statePath)) {
  const st = JSON.parse(readFileSync(statePath, "utf8"));
  if (st.experience) {
    const variants = {};
    for (const [key, v] of Object.entries(st.variants ?? {}))
      variants[v.shortUid] = { name: v.name, audience: st.audiences?.[key]?.name ?? v.name, audienceSource: "Personalize", persona: st.audiences?.[key]?.value };
    catalog.experiences[st.experience.shortUid] = { name: st.experience.name, kind: "persona", slots: ["page.hero", "announcement"], variants };
  }
  if (st.lytics_experience) {
    catalog.experiences[st.lytics_experience.shortUid] = { name: st.lytics_experience.name, kind: "behavioral", slots: ["behavioral_slot"],
      variants: { 0: { name: "Developer Interest (Lytics)", audience: "Developer Interest — Demo", audienceSource: "Lytics", lyticsSlug: "developer_interest_demo" } },
      // Configured in the Lytics UI (doc 14); copied here because there is no Lytics API token to read it at runtime.
      rule: { audience: "Developer Interest — Demo", field: "developer_resources", allOf: ["developer-foundations", "build-day-munich"],
        segmentQL: 'FILTER AND(developer_resources CONTAINS "developer-foundations", developer_resources CONTAINS "build-day-munich") FROM user' } };
  }
}
writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n");
console.log(`inspector catalog: ${Object.keys(catalog.experiences).length} experiences`);
