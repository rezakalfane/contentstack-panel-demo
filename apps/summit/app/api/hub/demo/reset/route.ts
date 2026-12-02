import { NextResponse } from "next/server";
import { guardMutation, isResponse } from "@/lib/hub/security/request-guard";
import { store } from "@/lib/hub/store/store";

export async function POST(req: Request) {
  const guard = guardMutation(req);
  if (isResponse(guard)) return guard;
  await store.reset("demo", "review");
  return NextResponse.json({ reset: true, note: "Demo review state cleared. Contentstack was not touched." });
}
