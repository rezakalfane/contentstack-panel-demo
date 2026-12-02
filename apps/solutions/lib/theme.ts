// One look per industry, as CSS variables. Same palette family as the Solution Builder's industries.
export type Theme = { vars: Record<string, string>; dark: boolean; serif: boolean; label: string };

const T = (bg: string, ink: string, accent: string, panel: string, extra: Partial<Theme> = {}): Theme => ({
  vars: { "--bg": bg, "--ink": ink, "--accent": accent, "--panel": panel, "--muted": ink + "99", "--line": ink + "22" },
  dark: false, serif: false, label: "", ...extra,
});

export const THEMES: Record<string, Theme> = {
  fashion: T("#faf8f5", "#171412", "#b08d57", "#f1ece4", { serif: true, label: "Fashion, luxury and lifestyle" }),
  outdoor: T("#f5f5ee", "#1c2b22", "#2f6b4f", "#e9ebdf", { label: "Outdoor, travel and experiences" }),
  electronics: T("#0e1116", "#e8edf3", "#3fb6ff", "#171c24", { dark: true, label: "Electronics and components" }),
  beauty: T("#fbf6f5", "#3a2330", "#c9847f", "#f4e8e6", { serif: true, label: "Beauty and personal care" }),
  home: T("#f7f4ef", "#2b2a27", "#9c7f5c", "#ece6dc", { label: "Home and furniture" }),
  food: T("#fbf6ee", "#2e1f14", "#c8782a", "#f2e7d3", { serif: true, label: "Food and beverage" }),
};

export const themeFor = (industry: string): Theme => THEMES[industry] ?? T("#f6f6f4", "#1a1919", "#654a8c", "#ebebe8", { label: industry });

export function cssVars(theme: Theme): string {
  return Object.entries(theme.vars).map(([k, v]) => `${k}:${v}`).join(";") + `;--font-head:${theme.serif ? 'Georgia,"Times New Roman",serif' : 'system-ui,-apple-system,"Segoe UI",sans-serif'}`;
}
