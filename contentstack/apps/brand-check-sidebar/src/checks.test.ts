import { test } from "node:test";
import assert from "node:assert/strict";
import { runChecks } from "./checks.ts";
const by = (c: ReturnType<typeof runChecks>, id: string) => c.find((x) => x.id === id)!;

test("flags banned words and exclamation marks", () => {
  const c = runChecks({ locale: "en-us", body: "The ultimate trail! Unleash it." });
  assert.equal(by(c, "banned").level, "fail");
  assert.equal(by(c, "bang").level, "warn");
});
test("accepts clean text with sources", () => {
  const c = runChecks({ locale: "en-us", body: "Calm text.\n\n## Sources\n- https://example.org/a" });
  assert.equal(by(c, "banned").level, "pass");
  assert.equal(by(c, "sources").level, "pass");
});
test("detects stripped accents in a long French text only", () => {
  const long = "mot ".repeat(100);
  assert.equal(by(runChecks({ locale: "fr-fr", body: long }), "accents").level, "fail");
  assert.equal(by(runChecks({ locale: "fr-fr", body: long + " cœur" }), "accents").level, "fail"); // one accent in 100 words is still stripped
  assert.equal(by(runChecks({ locale: "fr-fr", body: "été ".repeat(100) }), "accents").level, "pass");
  assert.equal(by(runChecks({ locale: "de-de", body: "Täler ".repeat(30) + "und ".repeat(70) }), "accents").level, "pass");
  // the real stripped German draft: 2 umlauts in 766 words (0.3 per 100) must fail
  assert.equal(by(runChecks({ locale: "de-de", body: "ä ö " + "wort ".repeat(764) }), "accents").level, "fail");
  assert.equal(runChecks({ locale: "en-us", body: long }).some((x) => x.id === "accents"), false);
});
