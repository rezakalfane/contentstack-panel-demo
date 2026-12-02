"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { subpathOf } from "@/lib/nav";

// The language and persona switchers keep the visitor on the same page. The layout that holds them persists across client-side
// navigation, so the page they point at has to come from the current path, not from the path the layout was first rendered for.

/** Language switch: the same page in another locale. */
export function LocaleLink({ target, previewQuery, current, className, children }: { target: string; previewQuery?: string; current?: boolean; className?: string; children: ReactNode }) {
  const sub = subpathOf(usePathname() ?? "");
  return <Link href={`/${target}${sub}${previewQuery ? `?${previewQuery}` : ""}`} aria-current={current ? "true" : undefined} className={className}>{children}</Link>;
}

/** Persona switch. A plain <a>: a full page load re-renders the shared layout (header) and stores the Personalize cookies. */
export function PersonaLink({ locale, personaId, personaName, previewQuery, current, className, children }: { locale: string; personaId: string; personaName: string; previewQuery?: string; current?: boolean; className?: string; children: ReactNode }) {
  const sub = subpathOf(usePathname() ?? "");
  return (
    <a href={`/${locale}${sub}?persona=${personaId}${previewQuery ? `&${previewQuery}` : ""}`} aria-current={current ? "true" : undefined} data-persona-id={personaId} data-persona-name={personaName} className={className}>
      {children}
    </a>
  );
}
