// The headless browser behind every PDF this site makes (the Solution PDF and an assistant answer). One browser per server instance,
// kept on globalThis so two routes never start two Chromiums (on Launch one Chromium already used most of the 1 GB it has).
// Order: Playwright's own Chromium, else the Google Chrome installed on the machine, else (Linux hosts such as Launch) a bundled serverless Chromium.

export type Browser = { newPage: () => Promise<any>; newContext: (o: object) => Promise<any>; isConnected: () => boolean }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A one-line, path-free reason for the visitor-facing "Why:" line. */
export const short = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").replace(/\/(Users|home)\/[^\s/]+/g, "~").slice(0, 220);

export class LaunchError extends Error {
  readonly tried: string[];
  constructor(tried: string[]) {
    super(tried.join(" | "));
    this.tried = tried;
  }
}

async function launch(): Promise<Browser> {
  const { chromium } = await import("playwright-core");
  const tried: string[] = [];
  try { return (await chromium.launch()) as unknown as Browser; } catch (e) { tried.push(`bundled Chromium: ${short(e)}`); }
  try { return (await chromium.launch({ channel: "chrome" })) as unknown as Browser; } catch (e) { tried.push(`installed Chrome: ${short(e)}`); }
  try {
    if (process.platform !== "linux") throw new Error("serverless Chromium is for Linux hosts only");
    // The package unpacks its system libraries only when it believes it runs on an Amazon Linux 2023 style host; this is its switch for other hosts.
    process.env.AWS_LAMBDA_JS_RUNTIME ??= "nodejs24.x";
    const sp = (await import("@sparticuz/chromium")).default;
    sp.setGraphicsMode = false; // no GPU or WebGL libraries needed for a print
    const executablePath = await sp.executablePath();
    return (await chromium.launch({ executablePath, args: sp.args, headless: true, timeout: 90000 })) as unknown as Browser;
  } catch (e) { tried.push(`serverless Chromium: ${short(e)}`); }
  throw new LaunchError(tried);
}

const g = globalThis as { __lpPdfBrowser?: Promise<Browser> | null };

/** The shared browser, started on first use and again if it has died. A failed start is not remembered. Throws LaunchError when none can start. */
export async function getBrowser(): Promise<Browser> {
  if (g.__lpPdfBrowser) {
    const b = await g.__lpPdfBrowser.catch(() => null);
    if (b?.isConnected()) return b;
  }
  const p = launch();
  g.__lpPdfBrowser = p;
  p.catch(() => { if (g.__lpPdfBrowser === p) g.__lpPdfBrowser = null; });
  return p;
}

// One render at a time through the shared browser (kept on globalThis like the browser itself).
const q = globalThis as { __lpPdfQueue?: Promise<unknown> };

/**
 * Prints a page given as a string to PDF. JavaScript is off and every request is refused: the page is only what the string says
 * (it is built from escaped text, and anything that wanted the network would be refused anyway). A4 and margins come from the page's own CSS.
 */
export function renderPdf(html: string): Promise<Uint8Array> {
  const job = async (): Promise<Uint8Array> => {
    const b = await getBrowser();
    const ctx = await b.newContext({ javaScriptEnabled: false, acceptDownloads: false });
    try {
      await ctx.route("**/*", (r: { abort: () => Promise<void> }) => r.abort());
      const page = await ctx.newPage();
      await page.setContent(html, { waitUntil: "load", timeout: 20000 });
      await page.emulateMedia({ media: "print" });
      return await page.pdf({ preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
    } finally {
      await ctx.close().catch(() => {});
    }
  };
  const run = (q.__lpPdfQueue ?? Promise.resolve()).then(job, job);
  q.__lpPdfQueue = run.catch(() => {});
  return run;
}
