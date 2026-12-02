import { NextResponse } from "next/server";
import { guardMutation, isResponse, jsonError } from "@/lib/hub/security/request-guard";
import { resolveStack } from "@/lib/hub/server/data";
import { cancelLiveScan, getProgress, startLiveScan } from "@/lib/hub/server/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  const stackId = await resolveStack();
  return NextResponse.json(await getProgress(stackId));
}

/** Starts a READ-ONLY scan of the active Launchpad EMEA stack. */
export async function POST(req: Request) {
  const guard = guardMutation(req);
  if (isResponse(guard)) return guard;
  const stackId = await resolveStack();
  const r = await startLiveScan(stackId);
  if (!r.started) return jsonError(r.reason, r.reason.includes("already") ? 409 : 400);
  return NextResponse.json(r.progress, { status: 202 });
}

export async function DELETE(req: Request) {
  const guard = guardMutation(req);
  if (isResponse(guard)) return guard;
  const stackId = await resolveStack();
  return NextResponse.json({ cancelled: await cancelLiveScan(stackId) });
}
