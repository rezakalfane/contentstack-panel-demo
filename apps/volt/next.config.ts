import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@storefront/core"],
  // The root path goes to English. A redirect here, not a root page, because the locale layout is the root layout.
  async redirects() {
    return [{ source: "/", destination: "/en", permanent: false }];
  },
};

export default nextConfig;
