import { NextResponse } from "next/server";
import { loadHubWidgetData } from "@/lib/widgets/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await loadHubWidgetData();
  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "private, max-age=60",
    },
  });
}
