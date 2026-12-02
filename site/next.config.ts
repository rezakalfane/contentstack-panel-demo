import type { NextConfig } from "next";

// Pages are rendered per request (persona, locale, Live Preview hash), so this app uses the
// request-time model instead of Cache Components.
// The Contentstack app frames the site for Live Preview and the Visual Editor, so allow that origin only (audit G4).
const APP_ORIGIN = `https://${process.env.CONTENTSTACK_APP_HOST ?? "eu-app.contentstack.com"}`;

const nextConfig: NextConfig = {
  // The Solution PDF route drives a local headless Chromium; never bundle it.
  serverExternalPackages: ["playwright-core", "@sparticuz/chromium"],
  // Hosted builds ship only the files the tracer can see. Playwright reads browsers.json dynamically and the serverless Chromium
  // reads its .br archives with fs, so neither is traced: include both packages for the PDF route (found on Launch, 2026-11-21).
  outputFileTracingIncludes: {
    "/api/solution-pdf": ["./node_modules/playwright-core/**/*", "./node_modules/@sparticuz/chromium/**/*"],
    // The assistant's answer/conversation PDF uses the same browser: it needs the same files traced in on a hosted build.
    "/api/assistant/pdf": ["./node_modules/playwright-core/**/*", "./node_modules/@sparticuz/chromium/**/*"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "Content-Security-Policy", value: `frame-ancestors 'self' ${APP_ORIGIN}` }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
