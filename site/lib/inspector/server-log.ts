import "server-only";
import { cache } from "react";
import type { InspectorActivity } from "./instrumentation";

/** Request-scoped activity log (React cache() is per server request): no global state, no cross-visitor leakage.
 * Only written when the Experience Inspector is enabled. */
export const INSPECTOR_SERVER_ENABLED = process.env.LAUNCHPAD_DEMO_MODE === "true";
export const requestActivity = cache((): InspectorActivity[] => []);
export function recordServerActivity(a: InspectorActivity): void {
  if (!INSPECTOR_SERVER_ENABLED) return;
  try {
    const log = requestActivity();
    log.push(a);
    if (log.length > 50) log.splice(0, log.length - 50);
  } catch {
    /* outside a request scope: ignore */
  }
}
