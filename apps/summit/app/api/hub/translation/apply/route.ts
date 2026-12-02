import { NextResponse } from "next/server";
import { z } from "zod";
import { CmaClient } from "@/lib/hub/adapters/cma-client";
import { createLiveAdapter } from "@/lib/hub/adapters/live-adapter";
import { applyReviewedProposal } from "@/lib/hub/adapters/live-writer";
import { getEnv, resolveCmaBase } from "@/lib/hub/security/env";
import { guardMutation, isResponse, jsonError } from "@/lib/hub/security/request-guard";
import { evaluateWritePolicy } from "@/lib/hub/security/write-policy";
import { resolveMode, resolveStack } from "@/lib/hub/server/data";
import { findProposal, ServiceError, stepProposal } from "@/lib/hub/server/proposals";
import { makeLiveClient } from "@/lib/hub/server/sync";
import { getHubStack } from "@/lib/hub/stacks";

export const dynamic = "force-dynamic";

const Body = z.object({ proposalId: z.string().min(1), target: z.enum(["demo", "cms"]), confirm: z.boolean().default(false) });

export async function POST(req: Request) {
  const guard = guardMutation(req);
  if (isResponse(guard)) return guard;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return jsonError("Invalid request", 400);
  const stackId = await resolveStack();
  const stack = getHubStack(stackId);
  const mode = await resolveMode(stackId);
  const env = getEnv();

  try {
    const proposal = await findProposal(mode, body.data.proposalId, stackId);

    if (body.data.target === "demo") {
      if (mode !== "demo") return jsonError("'Apply to demo' only exists in DEMO mode. Live data is never modified by this action.", 409);
      return NextResponse.json({ proposal: await stepProposal(mode, proposal.id, { type: "apply_to_demo", actorId: guard.actorId }, stackId) });
    }

    if (proposal.task === "seo") {
      return jsonError("Live CMS write is not available for SEO suggestions. Copy the approved text into Contentstack.", 409, { code: "seo_write_unsupported" });
    }

    const decision = evaluateWritePolicy(env, mode, { entryUid: proposal.pointer.entryUid }, body.data.confirm);
    if (!decision.allowed) return jsonError(decision.reason, 403, { code: decision.code });

    const read = makeLiveClient(stackId);
    const base = resolveCmaBase(env, stackId);
    if ("error" in read || "error" in base || !env.CONTENTSTACK_WRITE_TOKEN) return jsonError("Write client could not be configured", 503);
    const adapter = createLiveAdapter({
      client: read.client,
      region: base.region,
      stackName: stack.stackName,
      branch: stack.branch,
      masterLocale: env.CONTENTSTACK_MASTER_LOCALE,
      environment: stack.environment || env.CONTENTSTACK_ENVIRONMENT,
    });
    const writeClient = new CmaClient({ base: base.base, apiKey: stack.apiKey, token: env.CONTENTSTACK_WRITE_TOKEN, branch: stack.branch });

    await stepProposal(mode, proposal.id, { type: "write_start", actorId: guard.actorId }, stackId);
    const result = await applyReviewedProposal({ env, mode, adapter, writeClient }, proposal, body.data.confirm);
    const updated = await stepProposal(
      mode,
      proposal.id,
      { type: "write_result", actorId: guard.actorId, ok: result.ok, readBackVerified: result.ok, error: result.ok ? undefined : result.message },
      stackId,
    );
    if (!result.ok) return jsonError(result.message, result.code === "conflict" ? 409 : 502, { code: result.code, proposal: updated });
    return NextResponse.json({ proposal: updated, entryVersion: result.entryVersion, note: "Draft updated. NOT published." });
  } catch (err) {
    if (err instanceof ServiceError) return jsonError(err.message, err.status, { code: err.code });
    return jsonError("Unexpected error", 500);
  }
}
