import { NextResponse } from "next/server";
import { getEnv, publicIntegrationStatus } from "@/lib/hub/security/env";
import { resolveStack } from "@/lib/hub/server/data";

export const dynamic = "force-dynamic";

/** Booleans and labels only — no secrets. */
export async function GET() {
  const stackId = await resolveStack();
  return NextResponse.json(publicIntegrationStatus(getEnv(), stackId));
}
