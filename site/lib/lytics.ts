import "server-only";
import { DATA_MODE } from "./content";
import { livePreviewEnabled } from "./content/live";

/** Lytics account id when behavioral tracking may run: live mode, configured, not a Live Preview / Visual Editor request. */
export function lyticsAccountId(isPreview: boolean): string {
  if (DATA_MODE !== "live" || isPreview) return "";
  if (livePreviewEnabled && isPreview) return "";
  return process.env.CONTENTSTACK_LYTICS_ACCOUNT_ID ?? "";
}
