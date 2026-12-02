"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dropdown } from "./Dropdown";
import { isActivePath, type NavLinkItem } from "@/lib/nav";

// Products navigation. The items come from the published product pages (see listProductPages), so nothing here names an entry.
// Built on <details>/<summary> via Dropdown: Enter and Space open it, Escape closes it and returns focus, a click outside or on a link closes it.

const useActive = () => {
  const path = usePathname() ?? "";
  return (href: string) => isActivePath(path, href);
};

const ITEM = "block rounded-xl px-3 py-2 transition-colors hover:bg-ink/5 aria-[current=page]:bg-ameth-subtle aria-[current=page]:font-semibold";

function Chevron() {
  return <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 4.5L6 8l3.5-3.5" /></svg>;
}

/** Desktop: a "Products" dropdown inside the main navigation. */
export function ProductsMenu({ label, items }: { label: string; items: NavLinkItem[] }) {
  const active = useActive();
  if (!items.length) return null;
  const anyActive = items.some((i) => active(i.href));
  return (
    <Dropdown className="relative">
      <summary data-products-trigger data-active={anyActive ? "true" : undefined}
        className="flex cursor-pointer list-none items-center gap-1 rounded text-paper/80 hover:text-paper data-[active=true]:font-semibold data-[active=true]:text-paper focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ameth">
        {label}<Chevron />
      </summary>
      <ul className="absolute left-0 z-50 mt-3 w-60 space-y-0.5 rounded-2xl bg-white p-2 text-sm text-ink shadow-xl ring-1 ring-line" data-products-menu>
        {items.map((i) => (
          <li key={i.href}><Link href={i.href} aria-current={active(i.href) ? "page" : undefined} className={ITEM}>{i.label}</Link></li>
        ))}
      </ul>
    </Dropdown>
  );
}

/** Mobile: the main navigation (hidden below md) as one menu, with the products grouped under their heading. */
export function MobileMenu({ menuLabel, navLabel, productsLabel, links, products }: { menuLabel: string; navLabel: string; productsLabel: string; links: NavLinkItem[]; products: NavLinkItem[] }) {
  const active = useActive();
  return (
    <Dropdown className="lg:hidden">
      <summary data-mobile-menu-trigger aria-label={menuLabel}
        className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-full ring-1 ring-white/20 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ameth">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </summary>
      <nav aria-label={navLabel} className="absolute right-4 top-full z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl bg-white p-2 text-sm text-ink shadow-xl ring-1 ring-line sm:right-6" data-mobile-menu>
        <ul className="space-y-0.5">
          {links.map((l, i) => (
            <li key={i}><Link href={l.href} aria-current={active(l.href) ? "page" : undefined} className={ITEM}>{l.label}</Link></li>
          ))}
        </ul>
        {products.length > 0 && (
          <>
            <p className="mt-2 border-t border-line px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-widest text-cement">{productsLabel}</p>
            <ul className="space-y-0.5">
              {products.map((p) => (
                <li key={p.href}><Link href={p.href} aria-current={active(p.href) ? "page" : undefined} className={ITEM}>{p.label}</Link></li>
              ))}
            </ul>
          </>
        )}
      </nav>
    </Dropdown>
  );
}
