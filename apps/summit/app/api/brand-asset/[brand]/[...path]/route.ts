import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getSiblingAssetDir, isSiblingBrand } from "@/lib/sibling-brand-data";

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ brand: string; path: string[] }> },
) {
  const { brand, path: segs } = await context.params;
  if (!isSiblingBrand(brand) || !Array.isArray(segs) || segs.length === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const root = path.resolve(getSiblingAssetDir(brand));
  const target = path.resolve(root, ...segs);
  if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ext = path.extname(target).toLowerCase();
  const contentType = MIME[ext] ?? "application/octet-stream";
  const buf = fs.readFileSync(target);
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
