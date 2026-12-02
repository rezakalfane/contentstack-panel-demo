// Personalization zones marked in the DOM with data-pz-slot (P3D.1). Content type = the Contentstack type rendered there.
// scope = who renders it: "page" (re-rendered and refetched on every navigation) or "layout" (stays mounted across
// client navigation; refetched only on a full load). Delivery evidence is only taken from the matching scope (P3D.4).
export type SlotScope = "page" | "layout";
export const SLOT_META: Record<string, { name: string; contentType: string; scope: SlotScope }> = {
  "page.hero": { name: "Hero", contentType: "page", scope: "page" },
  announcement: { name: "Announcement bar", contentType: "announcement", scope: "layout" },
  behavioral_slot: { name: "Behavioral resources", contentType: "behavioral_slot", scope: "page" },
};
/** Content types fetched by the layout (app/[locale]/layout.tsx): settings + announcement. */
export const LAYOUT_CONTENT_TYPES = ["site_settings", "announcement"];
export function slotMeta(slot: string) {
  return SLOT_META[slot] ?? { name: slot, contentType: "unknown", scope: "page" as SlotScope };
}
