import { isLocale, type Locale } from "@storefront/core";
import { BRAND_AUDIENCES } from "@storefront/core/src/personalization";
import { getBrand } from "@/lib/data";
import { captureBeforeAfterAndPrintPdf } from "@/lib/signoff-browser";
import { buildSignOffPackHtml } from "@/lib/signoff-html";
import { loadLiveTimeline } from "@/lib/timeline-server";
import {
  auditReleases,
  computeMultiBrandDiffs,
  type BrandId,
  type BrandMeta,
  type ReleaseDiffSummary,
} from "@/lib/timeline-types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const VALID_BRANDS = new Set<BrandId>(["summit", "maison", "volt"]);

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "campaign"
  );
}

function audienceLabel(brand: BrandId, key: string): string {
  if (!key || key === "default") return "All Visitors";
  return BRAND_AUDIENCES[brand]?.find((a) => a.key === key)?.name ?? key;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const sp = url.searchParams;

  const rawBrand = sp.get("brand") ?? "summit";
  const brandId: BrandId = VALID_BRANDS.has(rawBrand as BrandId) ? (rawBrand as BrandId) : "summit";
  const rawLocale = sp.get("locale") ?? "en";
  const locale: Locale = isLocale(rawLocale) ? rawLocale : "en";

  const beforeAt = sp.get("beforeAt")?.trim() || null;
  const afterAt = sp.get("afterAt")?.trim() || null;
  const releaseUid = sp.get("releaseUid")?.trim() || null;
  const beforeAudience = sp.get("beforeAudience")?.trim() || "default";
  const afterAudience = sp.get("afterAudience")?.trim() || "default";
  const download = sp.get("download") === "1";
  const format = sp.get("format") === "bundle" ? "bundle" : "pdf";

  const [baseData, timeline] = await Promise.all([
    getBrand(),
    loadLiveTimeline({ scope: "all" }),
  ]);

  if (!timeline.enabled) {
    return Response.json(
      { error: timeline.reason ?? "Live Contentstack timeline is unavailable on this server." },
      { status: 503 },
    );
  }

  const brandMeta: BrandMeta =
    timeline.brands?.find((b) => b.id === brandId) ?? {
      id: "summit",
      label: "SUMMIT",
      stackName: "summit-experience",
      stackKey: timeline.stackKey ?? process.env.CONTENTSTACK_API_KEY ?? "",
      accent: "#6C5CE7",
      storefrontUrl: "http://localhost:3002",
    };

  const brandReleases = timeline.releases
    .filter((r) => (r.brand ?? "summit") === brandId)
    .sort((a, b) => a.scheduledMs - b.scheduledMs);

  const allSummaries = computeMultiBrandDiffs(
    baseData,
    brandReleases,
    locale,
    timeline.baseDataByBrand,
  );
  const audits = auditReleases(timeline.releases);

  // Resolve target "after" release (explicit releaseUid, matching afterAt timestamp, or first brand release)
  let afterSummary: ReleaseDiffSummary | undefined;
  if (releaseUid) {
    afterSummary = allSummaries.find((s) => s.release.uid === releaseUid);
  } else if (afterAt) {
    const parsedAfter = Date.parse(afterAt);
    if (!Number.isNaN(parsedAfter)) {
      afterSummary = allSummaries.find((s) => Math.abs(s.release.scheduledMs - parsedAfter) < 60_000);
    }
  }

  let beforeLabel = "Today (Live)";
  if (beforeAt) {
    const parsedBefore = Date.parse(beforeAt);
    if (!Number.isNaN(parsedBefore)) {
      const match = brandReleases.find((r) => Math.abs(r.scheduledMs - parsedBefore) < 60_000);
      beforeLabel = match ? match.name : beforeAt.slice(0, 10);
    }
  }

  const effectiveAfterAt = afterSummary?.release.scheduledAt ?? afterAt;
  const afterLabel = afterSummary
    ? afterSummary.release.name
    : effectiveAfterAt
      ? effectiveAfterAt.slice(0, 10)
      : "Today (Live)";

  const beforeAudName = audienceLabel(brandId, beforeAudience);
  const afterAudName = audienceLabel(brandId, afterAudience);

  // Keep the request hostname (`localhost` in Next.js dev so `/_next/static` chunks never hit cross-origin dev blocks)
  const isLocalHost = ["localhost", "127.0.0.1"].includes(url.hostname);
  const origin = isLocalHost ? `http://${url.host}` : url.origin;
  const basePath = brandId === "summit" ? `/${locale}` : `/preview-brand/${brandId}/${locale}`;

  const beforeQs = new URLSearchParams({
    embed: "compare",
    side: "left",
    diff: "0",
    audience: beforeAudience,
  });
  if (beforeAt) beforeQs.set("at", beforeAt);

  const afterQs = new URLSearchParams({
    embed: "compare",
    side: "right",
    diff: "1",
    audience: afterAudience,
  });
  if (effectiveAfterAt) afterQs.set("at", effectiveAfterAt);

  const beforeUrl = `${origin}${basePath}?${beforeQs.toString()}`;
  const afterUrl = `${origin}${basePath}?${afterQs.toString()}`;

  const title = afterSummary
    ? afterSummary.release.name
    : `${brandMeta.label} (${beforeAudName} → ${afterAudName})`;
  const subtitle =
    afterSummary?.release.description ||
    `Visual & content verification comparing ${beforeLabel} (${beforeAudName}) against ${afterLabel} (${afterAudName}) in ${locale.toUpperCase()}.`;

  try {
    const { pdfBytes, html } = await captureBeforeAfterAndPrintPdf({
      beforeUrl,
      afterUrl,
      headerTitle: `${brandMeta.label} · ${title}`,
      headerSubtitle: `${brandMeta.stackName} (${locale.toUpperCase()}) · ${timeline.environment}`,
      buildHtml: ({ before, after }) =>
        buildSignOffPackHtml({
          brand: brandMeta,
          locale,
          environment: timeline.environment,
          generatedAtIso: new Date().toISOString(),
          title,
          subtitle,
          beforeLabel,
          afterLabel,
          beforeAudienceLabel: beforeAudName,
          afterAudienceLabel: afterAudName,
          release: afterSummary?.release,
          audit: afterSummary ? audits[afterSummary.release.uid] : undefined,
          changes: afterSummary?.changes ?? [],
          entries: afterSummary?.entries ?? [],
          desktopBeforeDataUrl: before.desktopDataUrl,
          desktopAfterDataUrl: after.desktopDataUrl,
          mobileBeforeDataUrl: before.mobileDataUrl,
          mobileAfterDataUrl: after.mobileDataUrl,
        }),
    });

    const filename = `signoff-${brandId}-${slugify(title)}-${locale}.pdf`;
    if (format === "bundle") {
      return Response.json(
        {
          filename,
          html,
          pdfBase64: Buffer.from(pdfBytes).toString("base64"),
        },
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return Response.json(
      { error: "Failed to generate Campaign Sign-Off Pack PDF.", detail },
      { status: 502 },
    );
  }
}
