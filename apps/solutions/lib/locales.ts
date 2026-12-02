// Languages of a stack. Contentstack codes are lower case (fr-fr); URLs use the short language (/fr) unless two locales share it (en-us, en-gb).
export const shortOf = (code: string): string => code.split("-")[0];

export function localeSlugs(codes: readonly string[]): Record<string, string> {
  const count = new Map<string, number>();
  for (const c of codes) count.set(shortOf(c), (count.get(shortOf(c)) ?? 0) + 1);
  return Object.fromEntries(codes.map((c) => [c, (count.get(shortOf(c)) ?? 0) > 1 ? c : shortOf(c)]));
}

export function codeForSlug(codes: readonly string[], slug: string): string | undefined {
  const slugs = localeSlugs(codes);
  return codes.find((c) => slugs[c] === slug);
}

/** fr-fr -> fr-FR, for Intl. */
export function intlLocale(code: string): string {
  const [lang, region] = code.split("-");
  return region ? `${lang}-${region.toUpperCase()}` : lang;
}

/** The language in its own name, capitalised: fr-fr -> Français. */
export function languageName(code: string): string {
  try {
    const n = new Intl.DisplayNames([intlLocale(code)], { type: "language" }).of(shortOf(code)) ?? code;
    return n.charAt(0).toLocaleUpperCase(intlLocale(code)) + n.slice(1);
  } catch {
    return code;
  }
}
