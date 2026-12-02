import { NextResponse } from "next/server";
import { blueprint, type SolutionInput } from "@/lib/solution-builder/blueprint";
import { canProvision, clearProvisionJobs, listProvisionJobs, startProvisionJob, storefrontBaseUrl } from "@/lib/solution-builder/provision-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    enabled: canProvision(),
    storefrontBaseUrl: storefrontBaseUrl(),
    jobs: listProvisionJobs(),
  });
}

export async function DELETE() {
  if (!canProvision()) {
    return NextResponse.json({ error: "Provisioning is only available in local mode." }, { status: 403 });
  }
  return NextResponse.json({
    enabled: true,
    storefrontBaseUrl: storefrontBaseUrl(),
    jobs: clearProvisionJobs(),
  });
}

export async function POST(req: Request) {
  let body: { input?: SolutionInput; brandName?: string; regenerate?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  if (!body?.input || !body?.brandName) {
    return NextResponse.json({ error: "Missing input or brandName" }, { status: 400 });
  }
  const bp = blueprint(body.input);
  if (bp.errors.length > 0) {
    return NextResponse.json({ error: bp.errors.join(" ") }, { status: 400 });
  }
  const brand = bp.brands.find((b) => b.name === body.brandName);
  if (!brand) {
    return NextResponse.json({ error: `Brand "${body.brandName}" not found in blueprint` }, { status: 404 });
  }

  const res = startProvisionJob({
    input: bp.input,
    brandName: brand.name,
    stack: brand.stack,
    industry: brand.archetype.id,
    regenerate: Boolean(body.regenerate),
  });
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json({ job: res.job }, { status: 202 });
}
