import { makeProxy } from "@storefront/core/src/brand-proxy";

// Forwards Contentstack Live Preview & Visual Experience query parameters to server components.
export const proxy = makeProxy("solutions", undefined);

export const config = { matcher: ["/((?!_next|.*\\..*).*)"] };
