import type { LinkBase } from "@/lib/hub/domain/cs-links";

export interface WidgetReleaseCard {
  uid: string;
  name: string;
  description: string;
  scheduledAt: string;
  scheduledMs: number;
  brand: "summit" | "maison" | "volt";
  brandLabel: string;
  brandAccent: string;
  stackKey: string;
  itemCount: number;
  thumb: string;
  status: "ready" | "warnings" | "blocked";
  blockers: number;
  warnings: number;
  note: string;
}

export interface WidgetGuardrailItem {
  id: string;
  severity: "fail" | "warn";
  category: string;
  brand: "summit" | "maison" | "volt";
  brandLabel: string;
  locale: string;
  title: string;
  detail: string;
  releaseName: string;
  thumb: string | null;
  missingMedia?: boolean;
  fixHref?: string;
}

export interface WidgetParityRow {
  brand: "summit" | "maison" | "volt";
  label: string;
  accent: string;
  thumb: string;
  en: { score: number; blockers: number; warnings: number };
  fr: { score: number; blockers: number; warnings: number };
  de: { score: number; blockers: number; warnings: number };
  totalHotspots: number;
  pins: { x: number; y: number; hot: boolean }[];
}

export interface TimelineWidgetPayload {
  fetchedAt: string;
  cached: boolean;
  enabled: boolean;
  reason?: string;
  appHost: string;
  releases: WidgetReleaseCard[];
  guardrails: WidgetGuardrailItem[];
  guardrailSummary: {
    totalBlockers: number;
    totalWarnings: number;
    readyReleases: number;
    totalReleases: number;
  };
  parity: WidgetParityRow[];
}

export interface HubWidgetPayload {
  fetchedAt: string;
  mode: "live" | "demo";
  stackLabel: string;
  stackName: string;
  completedAt: string;
  sourceEntryCount: number;
  masterLocale: string;
  links: LinkBase | null;
  localization: {
    overallPct: number | null;
    openCount: number;
    perLocale: { code: string; name: string; pct: number | null; complete: number; eligible: number }[];
    queue: {
      id: string;
      title: string;
      fieldLabel: string;
      contentTypeTitle: string;
      locale: string;
      severity: "critical" | "high" | "medium" | "low";
      thumb: string;
      editHref?: string;
    }[];
  };
  health: {
    score: number | null;
    blockers: number;
    openIssues: number;
    trend: { label: string; value: number }[];
    rules: { id: string; title: string; count: number; tone: "danger" | "amber" | "info" | "success" }[];
  };
  seo: {
    seoScore: number | null;
    aiScore: number | null;
    quickWins: number;
    topQuickWin: {
      id: string;
      ruleId: string;
      title: string;
      message: string;
      thumb: string;
    } | null;
    byType: { uid: string; title: string; seo: number | null; ai: number | null; open: number }[];
  };
  blastRadius: {
    entries: number;
    assets: number;
    edges: number;
    brokenCount: number;
    orphanCount: number;
    hubs: {
      id: string;
      title: string;
      contentTypeTitle: string;
      transitive: number;
      direct: number;
      color: string;
      issues: number;
      thumb: string;
      editHref?: string;
    }[];
  };
  schema: {
    score: number | null;
    typesCount: number;
    fieldsCount: number;
    globalFieldCandidates: number;
    topOverlapLabel: string | null;
    topTypes: {
      uid: string;
      title: string;
      entries: number;
      fields: number;
      filledPct: number;
      riskScore: number;
      riskBand: "low" | "medium" | "high";
      note: string;
      thumbs: string[];
    }[];
  };
}
