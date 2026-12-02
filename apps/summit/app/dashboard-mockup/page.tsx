"use client";

import {
  ArrowUpRight,
  Bell,
  Boxes,
  ChevronDown,
  Database,
  FileText,
  GitBranch,
  GripVertical,
  HelpCircle,
  Image as ImageIcon,
  ImageOff,
  Layers,
  LayoutGrid,
  Maximize2,
  Pencil,
  Plus,
  Radar,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  Sparkles,
} from "lucide-react";
import { useState } from "react";

type Preset = "all8" | "demo5";
type BrandFilter = "all" | "SUMMIT" | "MAISON" | "VOLT";

const TIMELINE_DAYS = [
  { label: "25 Nov", sub: "TODAY", today: true },
  { label: "4 Dec", brand: "SUMMIT", color: "#6C5CE7", title: "Winter Launch", idx: 0 },
  { label: "7 Dec", brand: "SUMMIT", color: "#DC2626", title: "Wild Vanoise", idx: 1 },
  { label: "12 Dec", brand: "MAISON", color: "#B45309", title: "Resort Capsule", idx: 2 },
  { label: "18 Dec", brand: "VOLT", color: "#0284C7", title: "Creators Drop", idx: 3 },
  { label: "24 Dec", brand: "SUMMIT", color: "#D97706", title: "Holiday Dispatch", idx: 4 },
  { label: "29 Dec", brand: "VOLT", color: "#0284C7", title: "Esports Ready", idx: 5 },
  { label: "5 Jan", brand: "SUMMIT", color: "#6C5CE7", title: "January Sale", idx: 6 },
];

const RELEASES = [
  {
    id: "winter",
    date: "4 Dec",
    inDays: "in 9d",
    brand: "SUMMIT" as const,
    color: "#6C5CE7",
    name: "Winter Season Launch",
    items: 7,
    status: "ready" as const,
    note: "Built for the storm · EN/FR/DE",
    thumb: "/presentation/summit/ski-snow.jpg",
  },
  {
    id: "vanoise",
    date: "7 Dec",
    inDays: "in 12d",
    brand: "SUMMIT" as const,
    color: "#6C5CE7",
    name: "Wild Vanoise launch",
    items: 19,
    status: "blocked" as const,
    blockers: 6,
    note: "Editorial story + 4 products",
    thumb: "/presentation/summit/mont-blanc-trek.webp",
  },
  {
    id: "maison-resort",
    date: "12 Dec",
    inDays: "in 17d",
    brand: "MAISON" as const,
    color: "#B45309",
    name: "MAISON Resort Capsule",
    items: 6,
    status: "ready" as const,
    note: "Timeless, in warm tones",
    thumb: "/api/brand-asset/maison/hero.jpg",
  },
  {
    id: "volt-creators",
    date: "18 Dec",
    inDays: "in 23d",
    brand: "VOLT" as const,
    color: "#0284C7",
    name: "VOLT Creators Drop",
    items: 6,
    status: "ready" as const,
    note: "Render faster, create more",
    thumb: "/api/brand-asset/volt/story-desk-setup.jpg",
  },
  {
    id: "holiday",
    date: "24 Dec",
    inDays: "in 29d",
    brand: "SUMMIT" as const,
    color: "#6C5CE7",
    name: "Holiday Dispatch",
    items: 4,
    status: "warn" as const,
    warns: 1,
    note: "Overlaps Home (4 Dec & 5 Jan)",
    thumb: "/presentation/summit/hero.jpg",
  },
  {
    id: "volt-esports",
    date: "29 Dec",
    inDays: "in 34d",
    brand: "VOLT" as const,
    color: "#0284C7",
    name: "VOLT Esports Ready",
    items: 6,
    status: "ready" as const,
    note: "Win on frames · EN/FR/DE",
    thumb: "/api/brand-asset/volt/hero.jpg",
  },
];

const GUARDRAILS = [
  {
    sev: "fail",
    cat: "Media",
    locale: "EN",
    title: "Missing story cover visual",
    detail: "Wild Vanoise story has no hero_image asset attached.",
    thumb: null,
  },
  {
    sev: "fail",
    cat: "Workflow",
    locale: "FR",
    title: "Wild Vanoise story still in Draft",
    detail: "Stage is Draft (requires Approved before 7 Dec go-live).",
    thumb: "/presentation/summit/mont-blanc-trek.webp",
  },
  {
    sev: "fail",
    cat: "Brand Check",
    locale: "FR",
    title: "Stripped French accents detected",
    detail: "3 missing diacritics in body copy (editorial rule BC-04).",
    thumb: "/presentation/summit/products/alpine-pro-shell-jacket.webp",
  },
  {
    sev: "warn",
    cat: "Overlap",
    locale: "ALL",
    title: "Home pinned in 3 scheduled releases",
    detail: "4 Dec (v12) → 24 Dec (v13) → 5 Jan (v14) version stack.",
    thumb: "/presentation/summit/ski-snow.jpg",
  },
];

const PARITY_MATRIX = [
  {
    brand: "SUMMIT",
    color: "#6C5CE7",
    thumb: "/presentation/summit/hero.jpg",
    en: 100,
    fr: 91,
    de: 88,
    drift: 2,
    pins: [
      { x: 26, y: 42, hot: true },
      { x: 72, y: 65, hot: false },
    ],
  },
  {
    brand: "MAISON",
    color: "#B45309",
    thumb: "/api/brand-asset/maison/hero.jpg",
    en: 100,
    fr: 96,
    de: 94,
    drift: 1,
    pins: [{ x: 64, y: 38, hot: false }],
  },
  {
    brand: "VOLT",
    color: "#0284C7",
    thumb: "/api/brand-asset/volt/hero.jpg",
    en: 100,
    fr: 95,
    de: 92,
    drift: 1,
    pins: [{ x: 40, y: 58, hot: false }],
  },
];

const LOC_QUEUE = [
  {
    title: "Wild Vanoise — Alpine Biodiversity",
    field: "Title",
    type: "Editorial Brief",
    locale: "DE-DE",
    sev: "CRITICAL",
    thumb: "/presentation/summit/mont-blanc-trek.webp",
  },
  {
    title: "Wild Vanoise — Alpine Biodiversity",
    field: "Title",
    type: "Editorial Brief",
    locale: "FR-FR",
    sev: "CRITICAL",
    thumb: "/presentation/summit/mont-blanc-trek.webp",
  },
  {
    title: "Winter Season Hero Banner",
    field: "Subheadline",
    type: "Page",
    locale: "DE-DE",
    sev: "HIGH",
    thumb: "/presentation/summit/ski-snow.jpg",
  },
  {
    title: "Alpine Pro Shell Jacket",
    field: "Care Notes",
    type: "Product",
    locale: "FR-FR",
    sev: "MEDIUM",
    thumb: "/presentation/summit/products/alpine-pro-shell-jacket.webp",
  },
];

const HEALTH_RULES = [
  { id: "LOC-001", label: "Missing explicit locale", count: 2, tone: "danger" as const },
  { id: "LOC-002", label: "Copied source value", count: 1, tone: "amber" as const },
  { id: "LOC-003", label: "Possibly stale translation", count: 0, tone: "success" as const },
  { id: "PUB-001", label: "Unpublished localized draft", count: 3, tone: "info" as const },
];

const SEO_TYPES = [
  { type: "Page", seo: 92, ai: 84, open: 2 },
  { type: "Story", seo: 81, ai: 74, open: 5 },
  { type: "Product", seo: 88, ai: 79, open: 4 },
  { type: "Collection", seo: 84, ai: null, open: 2 },
];

const BLAST_HUBS = [
  {
    title: "Home",
    type: "Page",
    dependents: 14,
    direct: 6,
    color: "#6C5CE7",
    issues: 1,
    thumb: "/presentation/summit/hero.jpg",
  },
  {
    title: "Winter Trail Collection",
    type: "Collection",
    dependents: 9,
    direct: 4,
    color: "#0284C7",
    issues: 0,
    thumb: "/presentation/summit/hiking.jpg",
  },
  {
    title: "Alpine Pro Shell Jacket",
    type: "Product",
    dependents: 6,
    direct: 3,
    color: "#0D945D",
    issues: 1,
    thumb: "/presentation/summit/products/alpine-pro-shell-jacket.webp",
  },
  {
    title: "Hike Pro Boots",
    type: "Product",
    dependents: 5,
    direct: 2,
    color: "#0D945D",
    issues: 0,
    thumb: "/presentation/summit/products/summit-hike-pro-boots.webp",
  },
];

const SCHEMA_RISK = [
  {
    type: "Page",
    entries: 4,
    fields: 24,
    filledPct: 88,
    risk: 82,
    band: "high" as const,
    note: "15 inbound refs · 3 locales",
    thumbs: ["/presentation/summit/hero.jpg", "/presentation/summit/ski-snow.jpg"],
  },
  {
    type: "Product",
    entries: 6,
    fields: 18,
    filledPct: 76,
    risk: 58,
    band: "medium" as const,
    note: "9 inbound refs · 2 unused fields",
    thumbs: [
      "/presentation/summit/products/alpine-pro-shell-jacket.webp",
      "/presentation/summit/products/summit-hike-pro-boots.webp",
      "/presentation/summit/products/summit-trail-35l-backpack.webp",
    ],
  },
  {
    type: "Story",
    entries: 3,
    fields: 16,
    filledPct: 92,
    risk: 41,
    band: "low" as const,
    note: "SEO fields duplicated with Page",
    thumbs: ["/presentation/summit/mont-blanc-trek.webp", "/presentation/summit/camping.jpg"],
  },
];

function RadialGauge({ value, color, label, size = 64 }: { value: number; color: string; label: string; size?: number }) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - value / 100);
  return (
    <div className="flex flex-col items-center">
      <div className="relative grid place-items-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EDF1F7" strokeWidth="6" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="absolute text-[15px] font-bold text-[#222222]">{value}</span>
      </div>
      <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.04em] text-[#647696]">{label}</span>
    </div>
  );
}

function WidgetCard({
  num,
  title,
  width,
  cachedLabel = "Cached · 2m ago",
  href,
  actionLabel,
  headerExtra,
  children,
}: {
  num: number;
  title: string;
  width: "full" | "half";
  cachedLabel?: string;
  href: string;
  actionLabel: string;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`flex flex-col rounded-[6px] border border-[#DDE3EE] bg-white shadow-[0_1px_2px_rgba(20,30,55,0.04)] ${
        width === "full" ? "lg:col-span-2" : ""
      }`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF1F7] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <GripVertical size={13} className="shrink-0 text-[#B0BCCE]" aria-hidden />
          <span className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] bg-[#F5F3FF] text-[10px] font-bold text-[#6C5CE7]">
            {num}
          </span>
          <h2 className="truncate text-[13px] font-bold text-[#222222]">{title}</h2>
          <span className="hidden rounded-[4px] border border-[#DDE3EE] bg-[#F4F6FA] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.05em] text-[#647696] sm:inline">
            {width}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {headerExtra}
          <span
            title="Served instantly from local cache; click Refresh to resync"
            className="hidden items-center gap-1 rounded-[4px] border border-[#EDF1F7] bg-[#F9FAFD] px-1.5 py-0.5 text-[10px] font-medium text-[#647696] xl:inline-flex"
          >
            <Database size={10} className="text-[#0D945D]" /> {cachedLabel}
          </span>
          <button
            type="button"
            title="Force refresh this widget"
            aria-label={`Refresh ${title}`}
            className="grid h-[26px] w-[26px] cursor-pointer place-items-center rounded-[4px] border border-[#DDE3EE] bg-white text-[#647696] hover:bg-[#F4F6FA] hover:text-[#222222]"
          >
            <RefreshCw size={11} />
          </button>
          <a
            href={href}
            className="inline-flex h-[26px] items-center gap-1 rounded-[4px] border border-[#DDE3EE] bg-white px-2 text-[11px] font-semibold text-[#6C5CE7] hover:border-[#C7BFF7] hover:bg-[#F5F3FF]"
          >
            {actionLabel} <ArrowUpRight size={11} />
          </a>
          <button
            type="button"
            aria-label={`Expand ${title}`}
            className="rounded-[4px] p-1 text-[#8795AE] hover:bg-[#F4F6FA] hover:text-[#222222]"
          >
            <Maximize2 size={12} />
          </button>
        </div>
      </header>
      <div className="flex-1 p-4">{children}</div>
    </section>
  );
}

export default function DashboardMockupPage() {
  const [preset, setPreset] = useState<Preset>("all8");
  const [brandFilter, setBrandFilter] = useState<BrandFilter>("all");
  const [selectedRelId, setSelectedRelId] = useState<string>("vanoise");
  const [appsOpen, setAppsOpen] = useState(false);

  const showWidget = (n: number) => preset === "all8" || [1, 2, 3, 4, 6].includes(n);
  const visibleReleases = RELEASES.filter((r) => brandFilter === "all" || r.brand === brandFilter);
  const selectedRel = visibleReleases.find((r) => r.id === selectedRelId) ?? visibleReleases[0] ?? RELEASES[0]!;

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#222222]">
      {/* Authentic Contentstack Headless CMS Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#DDE3EE] bg-white">
        <div className="flex h-[52px] items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-5 overflow-x-auto">
            <div className="flex shrink-0 items-center gap-2 pr-2">
              <div className="grid h-7 w-7 place-items-center rounded-[5px] bg-[#6C5CE7] text-white">
                <Layers size={15} />
              </div>
              <div className="leading-tight">
                <div className="text-[11px] font-bold text-[#222222]">Contentstack</div>
                <div className="text-[10px] text-[#647696]">Headless CMS</div>
              </div>
            </div>

            <nav className="flex items-center gap-1 text-[12px] font-medium text-[#475161]">
              <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#F5F3FF] px-2.5 py-1.5 font-semibold text-[#6C5CE7]">
                <LayoutGrid size={13} /> Dashboard
              </span>
              {[
                { label: "Entries", icon: FileText },
                { label: "Assets", icon: ImageIcon },
                { label: "Content Models", icon: Boxes },
                { label: "Visual Experience", icon: Sparkles },
                { label: "Releases", icon: Rocket },
                { label: "Settings", icon: Settings },
              ].map((item) => (
                <span key={item.label} className="hidden items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[#475161] hover:bg-[#F4F6FA] md:inline-flex">
                  <item.icon size={13} className="text-[#647696]" /> {item.label}
                </span>
              ))}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAppsOpen((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-[4px] px-2.5 py-1.5 font-semibold text-[#6C5CE7] hover:bg-[#F5F3FF]"
                >
                  Apps <ChevronDown size={13} />
                </button>
                {appsOpen && (
                  <div className="absolute left-0 top-9 z-40 w-56 rounded-[6px] border border-[#DDE3EE] bg-white p-1.5 shadow-[0_10px_28px_rgba(20,30,55,0.14)]">
                    {[
                      ["Release Calendar", "/calendar"],
                      ["Intelligence Overview", "/intelligence/overview?embed=1"],
                      ["Localization", "/intelligence/localization?embed=1"],
                      ["Content health", "/intelligence/health?embed=1"],
                      ["SEO & AI Audit", "/intelligence/seo?embed=1"],
                      ["Reference Graph", "/intelligence/graph?embed=1"],
                      ["Schema governance", "/intelligence/schema?embed=1"],
                      ["Insights", "/intelligence/insights?embed=1"],
                    ].map(([label, href]) => (
                      <a
                        key={label}
                        href={href}
                        className="block rounded-[4px] px-2.5 py-1.5 text-[12px] font-medium text-[#222222] hover:bg-[#F5F3FF] hover:text-[#6C5CE7]"
                      >
                        {label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-3 text-[#647696]">
            <Search size={15} />
            <Bell size={15} />
            <HelpCircle size={15} />
            <span className="grid h-7 w-7 place-items-center rounded-full border border-[#DDE3EE] bg-[#F4F6FA] text-[11px] font-bold text-[#222222]">
              RK
            </span>
          </div>
        </div>

        {/* Stack / Branch Context Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF1F7] bg-[#FAFBFE] px-5 py-1.5 text-[11px] text-[#647696]">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#222222]">summit-experience</span>
            <span>›</span>
            <span className="inline-flex items-center gap-1 font-medium text-[#222222]">
              <GitBranch size={11} className="text-[#647696]" /> main
            </span>
            <span className="ml-2 rounded-[4px] border border-[#BFEAD6] bg-[#EBF9F2] px-1.5 py-0.5 text-[10px] font-bold text-[#0D7A4D]">
              SWR CACHE · INSTANT LOAD (&lt;40ms)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span>Layout preset:</span>
            <div className="inline-flex rounded-[4px] border border-[#DDE3EE] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setPreset("all8")}
                className={`cursor-pointer rounded-[3px] px-2 py-0.5 text-[10px] font-bold ${
                  preset === "all8" ? "bg-[#6C5CE7] text-white" : "text-[#475161] hover:bg-[#F4F6FA]"
                }`}
              >
                All 8 Widgets
              </button>
              <button
                type="button"
                onClick={() => setPreset("demo5")}
                className={`cursor-pointer rounded-[3px] px-2 py-0.5 text-[10px] font-bold ${
                  preset === "demo5" ? "bg-[#6C5CE7] text-white" : "text-[#475161] hover:bg-[#F4F6FA]"
                }`}
              >
                5-Widget Panel Preset
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Contentstack Dashboard Canvas */}
      <main className="mx-auto max-w-[1440px] px-6 pb-16 pt-5">
        {/* Dashboard Page Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[#222222]">Dashboard</h1>
            <HelpCircle size={15} className="text-[#8795AE]" />
            <span className="ml-2 text-[12px] text-[#647696]">
              Visual Venus Dashboard Extensions · Cached snapshots with manual refresh · 0 AI credits
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Edit dashboard layout"
              className="grid h-[32px] w-[32px] cursor-pointer place-items-center rounded-[4px] border border-[#C7BFF7] bg-white text-[#6C5CE7] hover:bg-[#F5F3FF]"
            >
              <Pencil size={13} />
            </button>
            <button
              type="button"
              className="inline-flex h-[32px] cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#6C5CE7] px-3 text-[12px] font-semibold text-white hover:bg-[#5A4AD1]"
            >
              <Plus size={14} /> Dashboard Extension
            </button>
          </div>
        </div>

        {/* 2-Column Contentstack Dashboard Extension Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* WIDGET #1: Compact Visual Release Calendar Strip (FULL) */}
          {showWidget(1) && (
            <WidgetCard
              num={1}
              title="Visual Release Calendar & Go-Live Strip"
              width="full"
              cachedLabel="Cached · 1m ago"
              href="/calendar"
              actionLabel="Full Calendar"
              headerExtra={
                <div className="hidden items-center rounded-[4px] border border-[#DDE3EE] bg-[#F4F6FA] p-0.5 sm:inline-flex">
                  {(["all", "SUMMIT", "MAISON", "VOLT"] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setBrandFilter(b)}
                      className={`cursor-pointer rounded-[3px] px-2 py-0.5 text-[10px] font-bold ${
                        brandFilter === b ? "bg-white text-[#6C5CE7] shadow-xs" : "text-[#647696] hover:text-[#222222]"
                      }`}
                    >
                      {b === "all" ? "All Brands" : b}
                    </button>
                  ))}
                </div>
              }
            >
              {/* Compact Horizontal Calendar Timeline Track (Dec 2026 – Jan 2027) */}
              <div className="mb-3.5 overflow-x-auto rounded-[6px] border border-[#DDE3EE] bg-[#F9FAFD] px-3 py-2.5">
                <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.06em] text-[#647696]">
                  <span>Nov 2026</span>
                  <span>December 2026 · 6 Scheduled Launches</span>
                  <span>Jan 2027</span>
                </div>
                <div className="relative flex min-w-[720px] items-center justify-between gap-2 pt-1">
                  <div className="pointer-events-none absolute left-2 right-2 top-1/2 h-[2px] -translate-y-1/2 bg-[#DDE3EE]" />
                  {TIMELINE_DAYS.map((d) => {
                    const rel = d.idx !== undefined ? RELEASES[d.idx] : undefined;
                    const active = rel && rel.id === selectedRel.id;
                    return (
                      <button
                        key={d.label}
                        type="button"
                        onClick={() => {
                          if (rel) setSelectedRelId(rel.id);
                        }}
                        className={`relative z-10 flex cursor-pointer items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[10px] font-bold transition ${
                          d.today
                            ? "border-[#6C5CE7] bg-[#6C5CE7] text-white"
                            : active
                              ? "border-[#6C5CE7] bg-[#F5F3FF] text-[#6C5CE7] shadow-xs"
                              : "border-[#DDE3EE] bg-white text-[#222222] hover:border-[#C7BFF7]"
                        }`}
                      >
                        {!d.today && <i className="h-2 w-2 rounded-full" style={{ background: d.color }} />}
                        <span>{d.label}</span>
                        <span className={`font-medium ${d.today ? "text-white/90" : "text-[#647696]"}`}>
                          {d.today ? d.sub : d.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Visual Thumbnail Release Cards */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {visibleReleases.map((rel) => {
                  const isSel = rel.id === selectedRel.id;
                  return (
                    <article
                      key={rel.id}
                      onClick={() => setSelectedRelId(rel.id)}
                      className={`group flex cursor-pointer flex-col overflow-hidden rounded-[6px] border transition ${
                        isSel
                          ? "border-[#6C5CE7] bg-[#F5F3FF]/40 ring-1 ring-[#6C5CE7]"
                          : "border-[#DDE3EE] bg-white hover:border-[#C7BFF7]"
                      }`}
                    >
                      <div className="relative h-[86px] w-full overflow-hidden bg-[#EDF1F7]">
                        <img
                          src={rel.thumb}
                          alt={rel.name}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#111827]/70 via-transparent to-[#111827]/20" />
                        <span className="absolute left-2 top-1.5 inline-flex items-center gap-1 rounded-[3px] bg-white/95 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#222222]">
                          <i className="h-1.5 w-1.5 rounded-full" style={{ background: rel.color }} />
                          {rel.brand}
                        </span>
                        <span className="absolute right-2 top-1.5 rounded-[3px] bg-[#111827]/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          {rel.date} · {rel.inDays}
                        </span>
                        <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between">
                          {rel.status === "blocked" ? (
                            <span className="rounded-[3px] bg-[#DC2626] px-1.5 py-0.5 text-[9px] font-bold text-white">
                              ⛔ {rel.blockers} Blockers
                            </span>
                          ) : rel.status === "warn" ? (
                            <span className="rounded-[3px] bg-[#D97706] px-1.5 py-0.5 text-[9px] font-bold text-white">
                              ⚠ {rel.warns} Overlap
                            </span>
                          ) : (
                            <span className="rounded-[3px] bg-[#0D945D] px-1.5 py-0.5 text-[9px] font-bold text-white">
                              ✓ Ready
                            </span>
                          )}
                          <span className="text-[9px] font-semibold text-white/95">{rel.items} items</span>
                        </div>
                      </div>
                      <div className="flex flex-1 flex-col p-2.5">
                        <div className="truncate text-[12px] font-bold text-[#222222]">{rel.name}</div>
                        <p className="mt-0.5 truncate text-[10px] text-[#647696]">{rel.note}</p>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Selected Release Quick Action Bar */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#EDF1F7] bg-[#F9FAFD] px-3 py-2 text-[11px]">
                <div className="flex items-center gap-2.5">
                  <img src={selectedRel.thumb} alt="" className="h-7 w-11 rounded-[3px] border border-[#DDE3EE] object-cover" />
                  <div>
                    <span className="font-bold text-[#222222]">{selectedRel.name}</span>
                    <span className="mx-1.5 text-[#C2CCDF]">·</span>
                    <span className="text-[#647696]">
                      {selectedRel.brand} · {selectedRel.date} ({selectedRel.inDays}) · {selectedRel.items} records
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href="/compare" className="rounded-[4px] border border-[#DDE3EE] bg-white px-2.5 py-1 font-semibold text-[#222222] hover:bg-[#F4F6FA]">
                    Compare vs Today
                  </a>
                  <a href="/calendar" className="rounded-[4px] border border-[#C7BFF7] bg-[#F5F3FF] px-2.5 py-1 font-semibold text-[#6C5CE7] hover:bg-[#EDE9FE]">
                    Sign-Off Pack PDF
                  </a>
                </div>
              </div>
            </WidgetCard>
          )}

          {/* WIDGET #2: Release Readiness & Conflict Guardrails (HALF) */}
          {showWidget(2) && (
            <WidgetCard
              num={2}
              title="Release Readiness & Conflict Guardrails"
              width="half"
              cachedLabel="Cached · 1m ago"
              href="/calendar"
              actionLabel="Guardrails"
            >
              <div className="mb-3 flex items-center gap-2">
                <span className="rounded-[4px] border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-bold text-[#C81E1E]">
                  6 Blockers
                </span>
                <span className="rounded-[4px] border border-[#F6D69B] bg-[#FFF8EB] px-2 py-0.5 text-[11px] font-bold text-[#9A5B13]">
                  3 Warnings
                </span>
                <span className="ml-auto text-[11px] text-[#647696]">7 of 8 releases ready</span>
              </div>
              <ul className="divide-y divide-[#EDF1F7] rounded-[4px] border border-[#DDE3EE]">
                {GUARDRAILS.map((g) => (
                  <li key={g.title} className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-[#F5F3FF]">
                    <div className="flex min-w-0 items-center gap-3">
                      {g.thumb ? (
                        <img src={g.thumb} alt="" className="h-9 w-12 shrink-0 rounded-[4px] border border-[#DDE3EE] object-cover" />
                      ) : (
                        <div className="grid h-9 w-12 shrink-0 place-items-center rounded-[4px] border border-dashed border-[#FECACA] bg-[#FEF2F2] text-[#C81E1E]">
                          <ImageOff size={14} />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#222222]">
                          <span>{g.sev === "fail" ? "⛔" : "⚠"}</span>
                          <span className="truncate">{g.title}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[#647696]">{g.detail}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="rounded-[4px] border border-[#DDE3EE] bg-[#F4F6FA] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#475161]">
                        {g.cat} · {g.locale}
                      </span>
                      <span className="text-[10px] font-bold text-[#6C5CE7]">Fix ↗</span>
                    </div>
                  </li>
                ))}
              </ul>
            </WidgetCard>
          )}

          {/* WIDGET #3: Cross-Brand × Locale Parity Pulse with Visual Storefront Thumbnails (HALF) */}
          {showWidget(3) && (
            <WidgetCard
              num={3}
              title="Cross-Brand × Locale Parity Pulse"
              width="half"
              cachedLabel="Cached · 3m ago"
              href="/radar"
              actionLabel="Parity Heatmap"
            >
              <table className="w-full border-separate border-spacing-y-2 text-[11px]">
                <thead>
                  <tr className="text-[10px] font-bold uppercase tracking-[0.05em] text-[#647696]">
                    <th className="px-1 text-left">Brand Preview</th>
                    <th className="px-1 text-center">EN</th>
                    <th className="px-1 text-center">FR</th>
                    <th className="px-1 text-center">DE</th>
                    <th className="px-1 text-right">Drift</th>
                  </tr>
                </thead>
                <tbody>
                  {PARITY_MATRIX.map((row) => (
                    <tr key={row.brand}>
                      <td className="pr-2">
                        <div className="flex items-center gap-2.5">
                          <div className="relative h-10 w-16 shrink-0 overflow-hidden rounded-[4px] border border-[#DDE3EE] bg-[#111827]">
                            <img src={row.thumb} alt={row.brand} className="h-full w-full object-cover opacity-90" />
                            {row.pins.map((pin, idx) => (
                              <span
                                key={idx}
                                className={`absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white ${
                                  pin.hot ? "bg-[#DC2626] shadow-[0_0_8px_#DC2626]" : "bg-[#D97706] shadow-[0_0_6px_#D97706]"
                                }`}
                                style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                              />
                            ))}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 font-bold text-[#222222]">
                              <i className="h-2 w-2 rounded-full" style={{ background: row.color }} />
                              {row.brand}
                            </div>
                            <div className="text-[10px] text-[#647696]">Live preview</div>
                          </div>
                        </div>
                      </td>
                      {[row.en, row.fr, row.de].map((val, idx) => {
                        const cls =
                          val >= 95
                            ? "border-[#BFEAD6] bg-[#EBF9F2] text-[#0D7A4D]"
                            : val >= 90
                              ? "border-[#C7BFF7] bg-[#F5F3FF] text-[#6C5CE7]"
                              : "border-[#F6D69B] bg-[#FFF8EB] text-[#9A5B13]";
                        return (
                          <td key={idx} className="px-1">
                            <a
                              href="/radar"
                              className={`block rounded-[4px] border py-2 text-center text-[12px] font-bold transition hover:outline hover:outline-2 hover:outline-[#6C5CE7] ${cls}`}
                            >
                              {val}%
                            </a>
                          </td>
                        );
                      })}
                      <td className="pl-2 text-right font-semibold text-[#647696]">{row.drift} pin{row.drift > 1 ? "s" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-2 flex items-center justify-between rounded-[4px] border border-[#C7BFF7] bg-[#F5F3FF] px-3 py-2 text-[11px] text-[#475161]">
                <span className="inline-flex items-center gap-1.5">
                  <Radar size={13} className="text-[#6C5CE7]" /> Thermal pins show live drift hotspots on rendered storefronts
                </span>
                <span className="font-bold text-[#6C5CE7]">Inspect ↗</span>
              </div>
            </WidgetCard>
          )}

          {/* WIDGET #4: Localization Coverage & Priority Queue with Entry Thumbnails (HALF) */}
          {showWidget(4) && (
            <WidgetCard
              num={4}
              title="Localization Coverage & Priority Queue"
              width="half"
              cachedLabel="Cached · 2m ago"
              href="/intelligence/localization?embed=1"
              actionLabel="Localization"
            >
              <div className="mb-3 space-y-2">
                {[
                  { code: "FR-FR", pct: 94, tone: "bg-[#0D945D]" },
                  { code: "DE-DE", pct: 89, tone: "bg-[#0D945D]" },
                ].map((l) => (
                  <div key={l.code} className="grid grid-cols-[54px_1fr_42px] items-center gap-2.5 text-[11px]">
                    <span className="font-bold text-[#475161]">{l.code}</span>
                    <div className="h-[8px] overflow-hidden rounded-[4px] bg-[#EDF1F7]">
                      <div className={`h-full rounded-[4px] ${l.tone}`} style={{ width: `${l.pct}%` }} />
                    </div>
                    <span className="text-right font-bold text-[#222222]">{l.pct}%</span>
                  </div>
                ))}
              </div>
              <div className="overflow-hidden rounded-[4px] border border-[#DDE3EE]">
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="border-b border-[#DDE3EE] bg-[#F9FAFD] text-left text-[10px] uppercase text-[#647696]">
                      <th className="px-2.5 py-1.5">Entry / Field</th>
                      <th className="px-2.5 py-1.5">Locale</th>
                      <th className="px-2.5 py-1.5">Severity</th>
                      <th className="px-2.5 py-1.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {LOC_QUEUE.map((row, idx) => (
                      <tr key={idx} className="border-t border-[#EDF1F7] hover:bg-[#F5F3FF]">
                        <td className="px-2.5 py-2">
                          <div className="flex items-center gap-2">
                            <img
                              src={row.thumb}
                              alt=""
                              className="h-7 w-7 shrink-0 rounded-[4px] border border-[#DDE3EE] bg-[#F4F6FA] object-cover"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-[#222222]">{row.title}</div>
                              <div className="text-[10px] text-[#647696]">{row.type} · {row.field}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-2.5 py-2 font-medium text-[#475161]">{row.locale}</td>
                        <td className="px-2.5 py-2">
                          <span
                            className={`rounded-[4px] border px-1.5 py-0.5 text-[9px] font-bold ${
                              row.sev === "CRITICAL"
                                ? "border-[#FECACA] bg-[#FEF2F2] text-[#C81E1E]"
                                : row.sev === "HIGH"
                                  ? "border-[#F6D69B] bg-[#FFF8EB] text-[#9A5B13]"
                                  : "border-[#C7D2FE] bg-[#EEF2FF] text-[#4338CA]"
                            }`}
                          >
                            {row.sev}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 text-right font-bold text-[#6C5CE7]">Review →</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </WidgetCard>
          )}

          {/* WIDGET #5: Content Health & Rule Scorecard with Radial Ring + Area Sparkline (HALF) */}
          {showWidget(5) && (
            <WidgetCard
              num={5}
              title="Content Health & Rule Scorecard"
              width="half"
              cachedLabel="Cached · 2m ago"
              href="/intelligence/health?embed=1"
              actionLabel="Content Health"
            >
              <div className="mb-3 grid grid-cols-[auto_1fr] items-center gap-4 rounded-[6px] border border-[#DDE3EE] bg-[#FAFBFE] p-3">
                <RadialGauge value={94} color="#0D945D" label="Health" size={72} />
                <div className="min-w-0">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[#222222]">Coverage Trend (Last 5 Scans)</span>
                    <span className="rounded-[4px] border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-bold text-[#C81E1E]">
                      2 Critical Blockers
                    </span>
                  </div>
                  <svg viewBox="0 0 240 54" className="mt-1.5 h-[52px] w-full">
                    <defs>
                      <linearGradient id="healthFill" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor="#6C5CE7" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#6C5CE7" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path d="M4,42 L62,36 L120,28 L178,19 L234,10 L234,52 L4,52 Z" fill="url(#healthFill)" />
                    <polyline fill="none" stroke="#6C5CE7" strokeWidth="2.4" points="4,42 62,36 120,28 178,19 234,10" />
                    {[
                      [4, 42],
                      [62, 36],
                      [120, 28],
                      [178, 19],
                      [234, 10],
                    ].map(([x, y], i) => (
                      <circle key={i} cx={x} cy={y} r="3" fill="#6C5CE7" stroke="#FFFFFF" strokeWidth="1.5" />
                    ))}
                  </svg>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {HEALTH_RULES.map((r) => (
                  <div key={r.id} className="flex items-center justify-between rounded-[4px] border border-[#DDE3EE] px-2.5 py-2 text-[11px]">
                    <div>
                      <div className="font-bold text-[#222222]">{r.id}</div>
                      <div className="text-[10px] text-[#647696]">{r.label}</div>
                    </div>
                    <span
                      className={`rounded-[4px] border px-2 py-0.5 text-[11px] font-bold ${
                        r.tone === "danger"
                          ? "border-[#FECACA] bg-[#FEF2F2] text-[#C81E1E]"
                          : r.tone === "amber"
                            ? "border-[#F6D69B] bg-[#FFF8EB] text-[#9A5B13]"
                            : r.tone === "info"
                              ? "border-[#C7BFF7] bg-[#F5F3FF] text-[#6C5CE7]"
                              : "border-[#BFEAD6] bg-[#EBF9F2] text-[#0D7A4D]"
                      }`}
                    >
                      {r.count}
                    </span>
                  </div>
                ))}
              </div>
            </WidgetCard>
          )}

          {/* WIDGET #6: SEO & AI Discoverability Pulse with Dual Radial Rings + Snippet Preview (HALF) */}
          {showWidget(6) && (
            <WidgetCard
              num={6}
              title="SEO & AI Discoverability Pulse"
              width="half"
              cachedLabel="Cached · 2m ago"
              href="/intelligence/seo?embed=1"
              actionLabel="SEO & AI Audit"
            >
              <div className="mb-3 flex flex-wrap items-center gap-4 rounded-[6px] border border-[#DDE3EE] bg-[#FAFBFE] p-3">
                <RadialGauge value={86} color="#0D945D" label="SEO Score" size={66} />
                <RadialGauge value={78} color="#6C5CE7" label="AI Score" size={66} />
                {/* Compact Search / AI Snippet Quick-Win Preview */}
                <div className="min-w-[200px] flex-1 rounded-[4px] border border-[#DDE3EE] bg-white p-2.5">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[9px] font-bold uppercase tracking-[0.05em] text-[#6C5CE7]">Top Quick Win · SEO-001</span>
                    <span className="rounded-[3px] bg-[#FFF8EB] px-1.5 py-0.5 text-[9px] font-bold text-[#9A5B13]">7 AI fixes</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <img
                      src="/presentation/summit/mont-blanc-trek.webp"
                      alt=""
                      className="h-10 w-12 shrink-0 rounded-[4px] border border-[#DDE3EE] object-cover"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-bold text-[#1A0DAB]">Wild Vanoise — Alpine Biodiversity · SUMMIT</div>
                      <div className="truncate text-[10px] text-[#647696]">Missing 140-char meta description &amp; direct answer lead…</div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="space-y-1.5">
                {SEO_TYPES.map((t) => (
                  <div key={t.type} className="grid grid-cols-[78px_1fr_1fr_42px] items-center gap-2 text-[11px]">
                    <span className="font-semibold text-[#222222]">{t.type}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-bold uppercase text-[#647696]">SEO</span>
                      <div className="h-[7px] flex-1 overflow-hidden rounded-[4px] bg-[#EDF1F7]">
                        <div className="h-full rounded-[4px] bg-[#0D945D]" style={{ width: `${t.seo}%` }} />
                      </div>
                      <span className="w-5 text-right font-bold text-[#222222]">{t.seo}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-bold uppercase text-[#647696]">AI</span>
                      <div className="h-[7px] flex-1 overflow-hidden rounded-[4px] bg-[#EDF1F7]">
                        {t.ai !== null && (
                          <div className={`h-full rounded-[4px] ${t.ai >= 80 ? "bg-[#6C5CE7]" : "bg-[#D97706]"}`} style={{ width: `${t.ai}%` }} />
                        )}
                      </div>
                      <span className="w-5 text-right font-bold text-[#222222]">{t.ai ?? "—"}</span>
                    </div>
                    <span className="text-right text-[10px] font-semibold text-[#647696]">{t.open} open</span>
                  </div>
                ))}
              </div>
            </WidgetCard>
          )}

          {/* WIDGET #7: Blast Radius & Broken Reference Watchlist with Mini Graph + Thumbnails (HALF) */}
          {showWidget(7) && (
            <WidgetCard
              num={7}
              title="Blast Radius & Reference Watchlist"
              width="half"
              cachedLabel="Cached · 2m ago"
              href="/intelligence/graph?embed=1"
              actionLabel="Reference Graph"
            >
              {/* Mini Venus Constellation Preview */}
              <div className="mb-3 grid grid-cols-[148px_1fr] items-center gap-3 rounded-[6px] border border-[#DDE3EE] bg-[#F9FAFD] p-2.5">
                <svg viewBox="0 0 150 92" className="h-[84px] w-[144px] rounded-[4px] border border-[#EDF1F7] bg-white">
                  <defs>
                    <pattern id="miniDots" width="12" height="12" patternUnits="userSpaceOnUse">
                      <circle cx="1" cy="1" r="0.8" fill="#DDE3EE" />
                    </pattern>
                  </defs>
                  <rect width="150" height="92" fill="url(#miniDots)" />
                  {[
                    [75, 46, 28, 22, "#6C5CE7"],
                    [75, 46, 122, 22, "#0284C7"],
                    [75, 46, 26, 70, "#0D945D"],
                    [75, 46, 124, 68, "#D97706"],
                    [75, 46, 75, 14, "#6C5CE7"],
                    [75, 46, 75, 80, "#0D945D"],
                  ].map(([x1, y1, x2, y2, col], idx) => (
                    <g key={idx}>
                      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={String(col)} strokeWidth="1.4" strokeOpacity="0.6" />
                      <circle cx={x2} cy={y2} r="5.5" fill={String(col)} stroke="#FFFFFF" strokeWidth="1.5" />
                    </g>
                  ))}
                  <circle cx="75" cy="46" r="11" fill="#6C5CE7" stroke="#F5F3FF" strokeWidth="3" />
                  <text x="75" y="49" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#FFFFFF">HOME</text>
                </svg>
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-[4px] border border-[#BFEAD6] bg-[#EBF9F2] px-2 py-0.5 text-[10px] font-bold text-[#0D7A4D]">
                      ✓ 0 Broken Refs
                    </span>
                    <span className="rounded-[4px] border border-[#DDE3EE] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#475161]">
                      15 Entries · 22 Refs
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-[#647696]">
                    Editing <strong className="text-[#222222]">Home</strong> or <strong className="text-[#222222]">Winter Trail Collection</strong> cascades across 9–14 entries &amp; assets.
                  </p>
                </div>
              </div>

              <ul className="divide-y divide-[#EDF1F7] rounded-[4px] border border-[#DDE3EE]">
                {BLAST_HUBS.map((h) => (
                  <li key={h.title} className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[12px] hover:bg-[#F5F3FF]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img src={h.thumb} alt="" className="h-7 w-7 shrink-0 rounded-[4px] border border-[#DDE3EE] bg-[#F4F6FA] object-cover" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#222222]">{h.title}</div>
                        <div className="text-[10px] text-[#647696]">{h.type} · {h.direct} direct refs</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {h.issues > 0 && (
                        <span className="rounded-[4px] border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-bold text-[#C81E1E]">
                          {h.issues} issue
                        </span>
                      )}
                      <span className="rounded-[4px] border border-[#C7BFF7] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-bold text-[#6C5CE7]">
                        {h.dependents} impacted
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </WidgetCard>
          )}

          {/* WIDGET #8: Schema Governance & Change-Risk Radar with Visual Sample Thumbs (FULL) */}
          {showWidget(8) && (
            <WidgetCard
              num={8}
              title="Schema Governance & Change-Risk Radar"
              width="full"
              cachedLabel="Cached · 2m ago"
              href="/intelligence/schema?embed=1"
              actionLabel="Schema Governance"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#C7BFF7] bg-[#F5F3FF] px-3 py-2 text-[11px]">
                <span className="font-semibold text-[#222222]">
                  Governance Score: <strong className="text-[#6C5CE7]">88/100</strong> · 8 Content Types · 112 Fields Audited
                </span>
                <span className="rounded-[4px] bg-white px-2 py-0.5 text-[10px] font-bold text-[#6C5CE7]">
                  1 Global Field candidate (SEO Meta shared across 4 types)
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                {SCHEMA_RISK.map((s) => (
                  <div key={s.type} className="rounded-[6px] border border-[#DDE3EE] bg-[#FAFBFE] p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[13px] font-bold text-[#222222]">{s.type}</div>
                        <div className="text-[10px] text-[#647696]">{s.fields} fields · {s.entries} entries · {s.filledPct}% field usage</div>
                      </div>
                      <span
                        className={`rounded-[4px] border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          s.band === "high"
                            ? "border-[#FECACA] bg-[#FEF2F2] text-[#C81E1E]"
                            : s.band === "medium"
                              ? "border-[#F6D69B] bg-[#FFF8EB] text-[#9A5B13]"
                              : "border-[#BFEAD6] bg-[#EBF9F2] text-[#0D7A4D]"
                        }`}
                      >
                        {s.band} risk · {s.risk}
                      </span>
                    </div>
                    <div className="mt-2 h-[6px] overflow-hidden rounded-[4px] bg-[#EDF1F7]">
                      <div
                        className={`h-full rounded-[4px] ${
                          s.band === "high" ? "bg-[#DC2626]" : s.band === "medium" ? "bg-[#D97706]" : "bg-[#0D945D]"
                        }`}
                        style={{ width: `${s.risk}%` }}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="flex -space-x-1.5">
                        {s.thumbs.map((t, i) => (
                          <img
                            key={i}
                            src={t}
                            alt=""
                            className="h-7 w-9 rounded-[4px] border-2 border-white bg-white object-cover shadow-xs"
                          />
                        ))}
                      </div>
                      <span className="text-[10px] text-[#647696]">{s.note}</span>
                    </div>
                  </div>
                ))}
              </div>
            </WidgetCard>
          )}
        </div>
      </main>
    </div>
  );
}
