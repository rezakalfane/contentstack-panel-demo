import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  transpilePackages: ["@storefront/core"],
  serverExternalPackages: ["playwright-core"],
  // The root path goes to English. A redirect here, not a root page, because the locale layout is the root layout.
  async redirects() {
    return [{ source: "/", destination: "/en", permanent: false }];
  },
  // Allow Contentstack Admin UI to embed Full Page apps (/calendar, /compare, /radar, /intelligence) in an iframe.
  async headers() {
    const csp = [
      {
        key: "Content-Security-Policy",
        value: "frame-ancestors 'self' https://*.contentstack.com https://*.contentstack.io https://*.contentstackapps.com",
      },
    ];
    return [
      { source: "/calendar/:path*", headers: csp },
      { source: "/compare/:path*", headers: csp },
      { source: "/radar/:path*", headers: csp },
      { source: "/intelligence/:path*", headers: csp },
      { source: "/widgets/:path*", headers: csp },
    ];
  },
};

export default nextConfig;
