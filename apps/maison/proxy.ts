import { makeProxy } from "@storefront/core/src/brand-proxy";

// Forwards the Live Preview query and the Contentstack Personalize decision (?audience=...) to server components.
export const proxy = makeProxy("maison", process.env.CONTENTSTACK_PERSONALIZE_PROJECT_UID);
// Only page requests (not assets or API).
export const config = { matcher: ["/((?!_next|presentation|.*\\..*).*)"] };
