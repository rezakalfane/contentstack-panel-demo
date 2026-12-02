// Shapes follow the Contentstack Delivery API response for the model in contentstack/model.
// References are arrays (as delivered with includeReference). `$` holds Live Preview edit tags.

import type { RawAssistantConfig } from "../assistant/config.ts";

export type Tags = Record<string, Record<string, string> | undefined>;

export interface Base {
  uid: string;
  title: string;
  slug: string;
  _content_type_uid?: string;
  $?: Tags;
}

export interface Cta { label?: string; href?: string; style?: "primary" | "secondary" | "ghost"; $?: Tags }
export interface Seo { meta_title?: string; meta_description?: string; ai_summary?: string }
export interface TaxonomyTag { taxonomy_uid: string; term_uid: string }

export interface Expert extends Base { role?: string; location?: string; bio?: string }
export interface Faq extends Base { answer?: string }
export interface PartnerTier extends Base {
  level?: string; summary?: string;
  requirements?: { text: string }[]; benefits?: { text: string }[];
}
export interface LearningPath extends Base {
  role: "developer" | "seller" | "architect" | "agent_builder";
  level?: string; duration_hours?: number; summary?: string; outcome?: string; certification?: string;
  modules?: { title: string; kind: "video" | "lab" | "quiz" | "live"; minutes?: number; $?: Tags }[];
  expert?: Expert[]; taxonomies?: TaxonomyTag[]; seo?: Seo;
}
export interface EventEntry extends Base {
  format: "build_day" | "office_hours" | "webinar" | "bootcamp";
  city?: string; language?: string; starts_at?: string; capacity?: number; summary?: string;
  agenda?: { time: string; title: string; $?: Tags }[];
  host?: Expert[]; taxonomies?: TaxonomyTag[]; seo?: Seo;
}
export interface Playbook extends Base {
  summary?: string; body?: string; deal_stage?: string; taxonomies?: TaxonomyTag[];
}
export interface Announcement extends Base { text?: string; href?: string }
/** Home slot personalized only by the Lytics experience (isolated from persona variants). */
export interface BehavioralSlot extends Base { eyebrow?: string; heading?: string; text?: string; cta?: Cta }
export interface SiteSettings extends Base {
  assistant?: RawAssistantConfig; tagline?: string; navigation?: { label: string; href: string }[]; header_cta?: Cta; footer_text?: string;
}

export type Block =
  | { hero: { eyebrow?: string; heading?: string; subheading?: string; primary_cta?: Cta; secondary_cta?: Cta; visual?: string; $?: Tags } }
  | { feature_grid: { heading?: string; intro?: string; items?: { icon?: string; title?: string; text?: string; $?: Tags }[]; $?: Tags } }
  | { path_list: { heading?: string; intro?: string; paths?: LearningPath[]; $?: Tags } }
  | { event_list: { heading?: string; intro?: string; events?: EventEntry[]; $?: Tags } }
  | { playbook_list: { heading?: string; intro?: string; playbooks?: Playbook[]; $?: Tags } }
  | { tier_compare: { heading?: string; tiers?: PartnerTier[]; $?: Tags } }
  | { text: { heading?: string; body?: string; $?: Tags } }
  | { faq_list: { heading?: string; faqs?: Faq[]; $?: Tags } }
  | { cta_banner: { heading?: string; text?: string; cta?: Cta; $?: Tags } };

export interface Page extends Base { url: string; seo?: Seo; components?: Block[]; assistant?: RawAssistantConfig }

/** Live Preview query parameters forwarded from the URL (live mode only). */
export interface PreviewParams {
  live_preview?: string;
  content_type_uid?: string;
  entry_uid?: string;
  preview_timestamp?: string;
  release_id?: string;
}
