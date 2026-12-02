import { blueprint, slug } from "@/lib/solution-builder/blueprint";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { buildOutline } from "@/components/solution/Report";
import { decodeInput, encodeInput } from "@/lib/solution-builder/encode";
import { encodePages, findPages } from "@/lib/solution-builder/pages";
import { LaunchError, getBrowser, short, type Browser } from "@/lib/pdf-browser";

// Solution PDF: renders the report page with headless Chromium (playwright-core) and returns the PDF.
// Local only in practice: hosted copies (Launch, Vercel) have no Chromium, so this answers 503 and the UI falls back to print.
// The input is decoded, sanitized and re-encoded, so the browser only ever opens our own report URL.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const input = decodeInput(url.searchParams.get("i"));
  const bp = blueprint(input);
  const locale = /^(en|fr|de)$/.test(url.searchParams.get("locale") ?? "") ? url.searchParams.get("locale") : "en";
  let b: Browser;
  try {
    if (process.env.SOLUTION_PDF_ENABLED === "false") throw new Error("disabled");
    b = await getBrowser();
  } catch (e) {
    const detail = e instanceof LaunchError ? e.tried.join(" | ").slice(0, 700) : short(e);
    // Only a developer machine can be fixed by installing a browser; a hosted Linux container cannot.
    const desktop = process.platform === "darwin" || process.platform === "win32";
    return Response.json({
      error: desktop
        ? "No browser found for PDF generation on this machine. Install one with: npx playwright-core install chromium (or install Google Chrome). Until then, use Save as PDF below."
        : "The PDF file could not be generated on this deployment. Use Save as PDF below.",
      detail,
    }, { status: 503 });
  }
  const page = await b.newPage();
  const TITLE = bp.input.client;
  // Hosted behind an org login (Launch): open the report through the container's own address, not the protected public one.
  // On Launch the request says https://localhost:4000 (TLS ends at the platform's front door) while the app itself speaks plain http there.
  const isLocalHost = ["localhost", "127.0.0.1"].includes(url.hostname);
  const origin = isLocalHost ? `http://${url.host}` : process.env.NODE_ENV !== "production" ? url.origin : `http://127.0.0.1:${process.env.PORT ?? 3000}`;
  const base = `${origin}/${locale}/solution-builder/report?i=${encodeInput(bp.input)}`;
  const render = async (p: string): Promise<Buffer> => {
    const res = await page.goto(`${base}&p=${p}`, { waitUntil: "networkidle", timeout: 90000 });
    if (!res?.ok()) throw new Error(`Report page answered ${res?.status()} at ${new URL(res?.url() ?? origin).origin}`);
    if (!res.url().startsWith(origin)) throw new Error(`The report redirected away from ${origin} (a login page?)`);
    await page.locator(".sb-print-root h1").waitFor({ timeout: 20000 }); // never print anything but the report itself
    await page.emulateMedia({ media: "print" });
    return page.pdf({
      format: "A4", printBackground: true, margin: { top: "14mm", bottom: "16mm", left: "12mm", right: "12mm" },
      displayHeaderFooter: true, outline: true, tagged: true,
      headerTemplate: `<div style="font-size:8px;width:100%;padding:0 12mm;display:flex;justify-content:space-between;color:#637492;font-family:Inter,sans-serif"><span>${esc(TITLE)}</span><span>Contentstack AXP · Solution document</span></div>`,
      footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#637492;font-family:Inter,sans-serif">Solution document · page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
    });
  };
  try {
    // Pass 1 reserves the page-number column; pdftotext tells us where each heading landed; pass 2 fills the numbers in.
    let pdf = await render("reserve");
    const dir = await mkdtemp(path.join(tmpdir(), "solution-pdf-"));
    try {
      await writeFile(path.join(dir, "a.pdf"), pdf);
      const { stdout } = await promisify(execFile)("pdftotext", ["-layout", path.join(dir, "a.pdf"), "-"], { maxBuffer: 20_000_000 });
      const map = findPages(stdout, buildOutline(bp));
      if (Object.keys(map).length) pdf = await render(encodePages(map));
    } catch {
      // no pdftotext: keep the first pass, whose contents page has links but no page numbers
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
    const name = `solution-${slug(bp.input.client)}.pdf`;
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${url.searchParams.get("download") ? "attachment" : "inline"}; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return Response.json({ error: "The PDF could not be rendered on this deployment. Use the printable page instead.", detail: short(e) }, { status: 502 });
  } finally {
    await page.close().catch(() => {});
  }
}
