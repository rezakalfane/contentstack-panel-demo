import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { assistantAvailable } from "../../lib/assistant/upstream.ts";
import { ENV } from "./helpers.ts";

describe("hosted hybrid: the assistant is offered only where the knowledge service is configured", () => {
  test("configured: available", () => assert.equal(assistantAvailable(ENV), true));
  test("no service configured (a hosted copy without Atlas): not available", () => {
    assert.equal(assistantAvailable({}), false);
    assert.equal(assistantAvailable({ KNOWLEDGE_API_URL: ENV.KNOWLEDGE_API_URL }), false);
  });
  test("ASSISTANT_ENABLED=false switches it off even when everything is configured", () => {
    assert.equal(assistantAvailable({ ...ENV, ASSISTANT_ENABLED: "false" }), false);
    assert.equal(assistantAvailable({ ...ENV, ASSISTANT_ENABLED: " FALSE " }), false);
    assert.equal(assistantAvailable({ ...ENV, ASSISTANT_ENABLED: "true" }), true);
  });
});
