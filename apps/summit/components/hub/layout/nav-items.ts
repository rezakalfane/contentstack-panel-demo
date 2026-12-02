import {
  Activity,
  BarChart3,
  Calendar,
  Columns2,
  Flag,
  Globe2,
  LayoutGrid,
  Network,
  Radar,
  SearchCheck,
  Settings2,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  group: "WORKSPACE" | "EXPLORE" | "LAUNCHPAD APPS";
  /** Full document navigation for sibling Full Page Apps that use a separate root layout. */
  hardNav?: boolean;
}

export const NAV: NavItem[] = [
  { href: "/intelligence/overview", label: "Overview", icon: LayoutGrid, group: "WORKSPACE" },
  { href: "/intelligence/localization", label: "Localization", icon: Globe2, group: "WORKSPACE" },
  { href: "/intelligence/health", label: "Content health", icon: Activity, group: "WORKSPACE" },
  { href: "/intelligence/seo", label: "SEO & AI audit", icon: SearchCheck, group: "WORKSPACE" },
  { href: "/intelligence/graph", label: "Reference graph", icon: Network, group: "WORKSPACE" },
  { href: "/intelligence/schema", label: "Schema governance", icon: Workflow, group: "WORKSPACE" },
  { href: "/intelligence/insights", label: "Insights", icon: BarChart3, group: "WORKSPACE" },
  { href: "/intelligence/roadmap", label: "Product roadmap", icon: Flag, group: "EXPLORE" },
  { href: "/intelligence/settings", label: "Integration", icon: Settings2, group: "EXPLORE" },
  { href: "/calendar", label: "Release Calendar", icon: Calendar, group: "LAUNCHPAD APPS", hardNav: true },
  { href: "/radar", label: "Parity Heatmap", icon: Radar, group: "LAUNCHPAD APPS", hardNav: true },
  { href: "/compare", label: "Compare Website", icon: Columns2, group: "LAUNCHPAD APPS", hardNav: true },
];
