import { NextResponse, type NextRequest } from "next/server";
import { loadTimelineWidgetData } from "@/lib/widgets/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const refresh = request.nextUrl.searchParams.get("refresh") === "1";
  const payload = await loadTimelineWidgetData(refresh);
  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "private, max-age=60",
    },
  });
}
