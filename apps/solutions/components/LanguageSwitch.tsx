"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Same page in another language: only the language segment of the current path changes. */
export function LanguageSwitch({ stack, current, options }: { stack: string; current: string; options: { slug: string; label: string; code: string }[] }) {
  const path = usePathname() ?? `/${stack}/${current}`;
  const rest = path.split("/").slice(3).join("/");
  return (
    <div className="lang">
      {options.map((o) => (
        <Link key={o.slug} href={`/${stack}/${o.slug}${rest ? `/${rest}` : ""}`} aria-current={o.slug === current ? "true" : "false"} lang={o.code}>{o.label}</Link>
      ))}
    </div>
  );
}
