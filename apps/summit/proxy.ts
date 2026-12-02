import { makeProxy } from "@storefront/core/src/brand-proxy";

// Forwards the Live Preview query and the Contentstack Personalize decision (?audience=...) to server components.
export const proxy = makeProxy("summit", process.env.CONTENTSTACK_PERSONALIZE_PROJECT_UID);
// Only page requests (not assets, API, Full Page Apps, or isolated sibling-brand preview routes).
export const config = { matcher: ["/((?!_next|api|calendar|compare|radar|intelligence|widgets|dashboard-mockup|preview-brand|presentation|.*\\..*).*)"] };
