// Headless Chromium/Chrome runner for Campaign Sign-Off Pack PDFs.
// Reuses the monorepo's existing playwright-core installation (in site/node_modules) and keeps a single
// warm browser instance on globalThis so repeated exports finish in ~1.5-2s.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

type PwBrowser = {
  newContext: (opts?: Record<string, unknown>) => Promise<PwContext>;
  isConnected: () => boolean;
};

type PwContext = {
  newPage: () => Promise<PwPage>;
  close: () => Promise<void>;
};

type PwPage = {
  goto: (url: string, opts?: Record<string, unknown>) => Promise<unknown>;
  setViewportSize: (size: { width: number; height: number }) => Promise<void>;
  setContent: (html: string, opts?: Record<string, unknown>) => Promise<void>;
  addStyleTag: (opts: { content: string }) => Promise<unknown>;
  waitForSelector: (selector: string, opts?: Record<string, unknown>) => Promise<unknown>;
  waitForTimeout: (ms: number) => Promise<void>;
  evaluate: <T>(fn: () => T | Promise<T>) => Promise<T>;
  screenshot: (opts?: Record<string, unknown>) => Promise<Buffer>;
  emulateMedia: (opts: { media: "print" | "screen" | null }) => Promise<void>;
  pdf: (opts?: Record<string, unknown>) => Promise<Buffer>;
  close: () => Promise<void>;
};

const g = globalThis as {
  __summitSignoffBrowserV2?: Promise<PwBrowser> | null;
  __summitSignoffQueue?: Promise<unknown>;
};

function loadPlaywrightCore(): { chromium: { launch: (opts?: Record<string, unknown>) => Promise<PwBrowser> } } {
  // Try standard resolution first, then sibling `site/package.json` where playwright-core is installed.
  const candidates = [
    path.resolve(process.cwd(), "package.json"),
    path.resolve(process.cwd(), "..", "..", "site", "package.json"),
    path.resolve(process.cwd(), "site", "package.json"),
  ];
  const pkgName = ["playwright", "core"].join("-");
  for (const pkgPath of candidates) {
    if (!fs.existsSync(pkgPath)) continue;
    try {
      const req = createRequire(pkgPath);
      return req(pkgName);
    } catch {
      // try next candidate
    }
  }
  throw new Error(
    "playwright-core was not found. Install it in `site/` or `apps/summit/` to enable Sign-Off Pack PDF generation.",
  );
}

async function launchBrowser(): Promise<PwBrowser> {
  const { chromium } = loadPlaywrightCore();
  const tried: string[] = [];

  // On macOS, installed Google Chrome launches fastest; disable GPU compositing to prevent headless tile artifacts.
  const strategies: Array<{ label: string; opts?: Record<string, unknown> }> = [
    { label: "installed Chrome", opts: { channel: "chrome", headless: true, args: ["--disable-gpu"] } },
    { label: "bundled Chromium", opts: { headless: true, args: ["--disable-gpu"] } },
  ];

  for (const s of strategies) {
    try {
      return await chromium.launch(s.opts);
    } catch (err) {
      tried.push(`${s.label}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  throw new Error(`Unable to launch headless browser (${tried.join(" | ")})`);
}

async function getBrowser(): Promise<PwBrowser> {
  if (g.__summitSignoffBrowserV2) {
    const existing = await g.__summitSignoffBrowserV2.catch(() => null);
    if (existing?.isConnected()) return existing;
  }
  const p = launchBrowser();
  g.__summitSignoffBrowserV2 = p;
  p.catch(() => {
    if (g.__summitSignoffBrowserV2 === p) g.__summitSignoffBrowserV2 = null;
  });
  return p;
}

export type CapturedPane = {
  desktopDataUrl: string;
  mobileDataUrl: string;
};

async function captureUrl(ctx: PwContext, url: string): Promise<CapturedPane> {
  const page = await ctx.newPage();
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
    await page.waitForSelector('html[data-compare-ready="true"]', { timeout: 12_000 }).catch(() => {});
    // Hide Next.js dev indicator badge so executive PDF screenshots are 100% clean
    await page.addStyleTag({ content: "nextjs-portal,[data-nextjs-toast]{display:none!important}" }).catch(() => {});
    // Ensure web fonts & decoded images are painted cleanly before snapshotting
    await page
      .evaluate(async () => {
        if (document.fonts?.ready) await document.fonts.ready;
        const imgs = Array.from(document.images);
        await Promise.all(
          imgs.map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((res) => {
                  img.addEventListener("load", () => res(), { once: true });
                  img.addEventListener("error", () => res(), { once: true });
                  setTimeout(res, 2500);
                }),
          ),
        );
      })
      .catch(() => {});
    await page.waitForTimeout(180);

    const desktopBuf = await page.screenshot({
      type: "jpeg",
      quality: 84,
      clip: { x: 0, y: 0, width: 1280, height: 800 },
    });

    await page.setViewportSize({ width: 390, height: 780 });
    await page.waitForTimeout(160);
    const mobileBuf = await page.screenshot({
      type: "jpeg",
      quality: 84,
      clip: { x: 0, y: 0, width: 390, height: 780 },
    });

    return {
      desktopDataUrl: `data:image/jpeg;base64,${desktopBuf.toString("base64")}`,
      mobileDataUrl: `data:image/jpeg;base64,${mobileBuf.toString("base64")}`,
    };
  } finally {
    await page.close().catch(() => {});
  }
}

export async function captureBeforeAfterAndPrintPdf(opts: {
  beforeUrl: string;
  afterUrl: string;
  buildHtml: (captures: { before: CapturedPane; after: CapturedPane }) => string;
  headerTitle: string;
  headerSubtitle: string;
}): Promise<{ pdfBytes: Uint8Array; html: string }> {
  const job = async (): Promise<{ pdfBytes: Uint8Array; html: string }> => {
    const browser = await getBrowser();
    const captureCtx = await browser.newContext({
      deviceScaleFactor: 1,
      ignoreHTTPSErrors: true,
    });

    let before: CapturedPane;
    let after: CapturedPane;
    try {
      before = await captureUrl(captureCtx, opts.beforeUrl);
      after = await captureUrl(captureCtx, opts.afterUrl);
    } finally {
      await captureCtx.close().catch(() => {});
    }

    const html = opts.buildHtml({ before, after });
    const printCtx = await browser.newContext({ javaScriptEnabled: false, acceptDownloads: false });
    try {
      const page = await printCtx.newPage();
      await page.setContent(html, { waitUntil: "load", timeout: 20_000 });
      await page.emulateMedia({ media: "print" });

      const esc = (s: string) =>
        s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

      const pdfBuf = await page.pdf({
        format: "A4",
        printBackground: true,
        margin: { top: "14mm", bottom: "15mm", left: "12mm", right: "12mm" },
        displayHeaderFooter: true,
        headerTemplate: `<div style="font-size:8px;width:100%;padding:0 12mm;display:flex;justify-content:space-between;align-items:center;color:#647696;font-family:Inter,-apple-system,sans-serif"><span><strong>${esc(opts.headerTitle)}</strong></span><span>${esc(opts.headerSubtitle)}</span></div>`,
        footerTemplate: `<div style="font-size:8px;width:100%;padding:0 12mm;display:flex;justify-content:space-between;align-items:center;color:#647696;font-family:Inter,-apple-system,sans-serif"><span>Contentstack Campaign Sign-Off Pack · Launchpad EMEA</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
      });
      return { pdfBytes: new Uint8Array(pdfBuf), html };
    } finally {
      await printCtx.close().catch(() => {});
    }
  };

  // Serialize PDF jobs through the shared browser to avoid RAM spikes during live demos
  const run = (g.__summitSignoffQueue ?? Promise.resolve()).then(job, job);
  g.__summitSignoffQueue = run.catch(() => {});
  return run;
}
