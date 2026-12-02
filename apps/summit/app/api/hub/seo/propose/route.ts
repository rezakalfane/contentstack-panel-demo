import { NextResponse } from "next/server";
import { z } from "zod";
import { guardMutation, isResponse, jsonError } from "@/lib/hub/security/request-guard";
import { getSeoView, resolveMode, resolveStack } from "@/lib/hub/server/data";
import { proposeSeoText, ServiceError } from "@/lib/hub/server/proposals";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

const Body = z.object({ findingId: z.string().min(1), consentToSendContent: z.boolean().default(false) });

export async function POST(req: Request) {
  const guard = guardMutation(req);
  if (isResponse(guard)) return guard;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return jsonError("Invalid request", 400);
  const stackId = await resolveStack();
  const mode = await resolveMode(stackId);
  const view = await getSeoView(mode, stackId);
  const finding = view?.findings.find((f) => f.id === body.data.findingId);
  if (!view || !finding) return jsonError("Finding not found in the current dataset", 404);
  try {
    return NextResponse.json({ proposal: await proposeSeoText(mode, finding, { consentToSendContent: body.data.consentToSendContent, stackId }) });
  } catch (err) {
    if (err instanceof ServiceError) return jsonError(err.message, err.status, { code: err.code });
    return jsonError("Unexpected error generating suggestion", 500);
  }
}
