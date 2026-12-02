import { NextResponse } from "next/server";
import { localeSlugs } from "@/lib/locales";
import { getSiteConfig } from "@/lib/registry";

// /<stack> goes to the stack's master language. A route handler, not a page, because the language layout is the root layout.
export async function GET(request: Request, { params }: { params: Promise<{ stack: string }> }) {
  const { stack } = await params;
  const site = getSiteConfig(stack);
  if (!site) return new NextResponse("Unknown stack", { status: 404 });
  return NextResponse.redirect(new URL(`/${site.stack}/${localeSlugs(site.locales)[site.master]}`, request.url));
}
