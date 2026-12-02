import { NextResponse } from "next/server";
import { z } from "zod";
import { guardMutation, isResponse, jsonError } from "@/lib/hub/security/request-guard";
import { liveConfigured, MODE_COOKIE, resolveStack, saveHubPrefs, STACK_COOKIE } from "@/lib/hub/server/data";
import { store } from "@/lib/hub/store/store";

const Body = z.object({
  mode: z.enum(["live", "demo"]),
  stack: z.enum(["summit", "maison", "volt"]).optional(),
});

export async function POST(req: Request) {
  const guard = guardMutation(req);
  if (isResponse(guard)) return guard;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return jsonError("mode must be 'live' or 'demo'", 400);
  const stackId = body.data.stack ?? (await resolveStack());
  const hasSavedLive = Boolean((await store.read("live", stackId)).snapshot);
  if (body.data.mode === "live" && !liveConfigured(stackId) && !hasSavedLive) {
    return jsonError("No active Contentstack CLI session (`csdx auth:login`) or CMA token found on this server", 409);
  }
  // Persist server-side so cross-site iframes (Contentstack Full Page Apps, where third-party SameSite=Lax
  // cookies are blocked by Chrome/Safari) reliably switch stacks and modes.
  await saveHubPrefs({ mode: body.data.mode, stack: stackId });
  const res = NextResponse.json({ mode: body.data.mode, stack: stackId });
  res.cookies.set(MODE_COOKIE, body.data.mode, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  res.cookies.set(STACK_COOKIE, stackId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
