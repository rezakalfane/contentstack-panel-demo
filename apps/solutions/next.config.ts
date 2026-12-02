import type { NextConfig } from "next";

// One app for every Solution Builder stack: /<stack>/<language>/... (the stack list comes from the registry at request time).
const nextConfig: NextConfig = {
  transpilePackages: ["@storefront/core"],
};

export default nextConfig;
