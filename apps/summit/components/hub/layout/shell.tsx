"use client";

import { ChevronDown, Menu, Search, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useTransition } from "react";
import { Badge } from "@/components/hub/ui/badge";
import { WIDGET_HANDOFF_CHANNEL } from "@/components/widgets/cs-nav";
import { HUB_STACKS, type HubStackId } from "@/lib/hub/stacks";
import { api } from "@/lib/hub/utils/api";
import { cn } from "@/lib/hub/utils/cn";
import { NAV } from "./nav-items";

export interface ShellProps {
  mode: "live" | "demo";
  stackId: HubStackId;
  liveConfigured: boolean;
  provenance: string;
  stackLabel: string;
  freshness: string;
  children: React.ReactNode;
}

function ShellInner({ mode, stackId, liveConfigured, provenance, stackLabel, freshness, children }: ShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const embedParam = searchParams.get("embed");
  const [embedSticky, setEmbedSticky] = useState(embedParam === "1");
  useEffect(() => {
    try {
      if (embedParam === "1") {
        sessionStorage.setItem("hub_embed", "1");
        setEmbedSticky(true);
      } else if (embedParam === "0") {
        sessionStorage.removeItem("hub_embed");
        setEmbedSticky(false);
      } else if (sessionStorage.getItem("hub_embed") === "1" || window.self !== window.top) {
        setEmbedSticky(true);
      }
    } catch {
      /* ignore cross-origin frame access errors */
    }
  }, [embedParam]);
  const embed = embedParam === "1" || embedSticky;

  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const [isPending, startTransition] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);

  // Sync live handoff params when a Dashboard widget reuses an already-open Intelligence Full Page tab.
  useEffect(() => {
    const appMap: Record<string, string> = {
      "/intelligence/localization": "localization",
      "/intelligence/health": "health",
      "/intelligence/seo": "seo",
      "/intelligence/schema": "schema",
      "/intelligence/graph": "graph",
      "/intelligence/overview": "overview",
      "/intelligence/insights": "insights",
    };
    const currentApp = appMap[pathname];
    if (!currentApp) return;

    let lastBcAt = 0;
    const apply = (params: Record<string, string>) => {
      const next = new URLSearchParams();
      if (embed) next.set("embed", "1");
      for (const [k, v] of Object.entries(params)) {
        if (v) next.set(k, v);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
      router.refresh();
    };

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel(WIDGET_HANDOFF_CHANNEL);
      bc.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as { app?: string; params?: Record<string, string> } | null;
        if (msg?.app === currentApp && msg.params) {
          lastBcAt = Date.now();
          apply(msg.params);
        }
      };
    } catch {
      /* ignore */
    }
    const checkServer = () => {
      if (Date.now() - lastBcAt < 1000) return;
      fetch(`/api/widgets/handoff?app=${encodeURIComponent(currentApp)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { params?: Record<string, string> | null } | null) => {
          if (j?.params) apply(j.params);
        })
        .catch(() => undefined);
    };
    const onVis = () => {
      if (document.visibilityState === "visible") checkServer();
    };
    window.addEventListener("focus", checkServer);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      bc?.close();
      window.removeEventListener("focus", checkServer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [pathname, embed, router]);

  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menu]);

  const switchTarget = async (next: "live" | "demo", nextStack?: HubStackId) => {
    setMenu(false);
    setErr(null);
    setSwitching(true);
    try {
      await api("/api/hub/mode", "POST", { mode: next, stack: nextStack });
      startTransition(() => {
        router.refresh();
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not switch mode");
    } finally {
      setSwitching(false);
    }
  };

  const nav = (
    <nav aria-label="Primary" className="flex flex-col gap-0.5">
      {(["WORKSPACE", "EXPLORE", "LAUNCHPAD APPS"] as const).map((group) => (
        <div key={group} className="mb-1">
          <div className="px-2.5 pb-1.5 pt-3.5 text-[10px] font-bold uppercase tracking-[0.08em] text-muted">{group}</div>
          {NAV.filter((n) => n.group === group).map((n) => {
            const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
            const cls = cn(
              "relative my-0.5 flex items-center gap-2.5 rounded-[4px] px-2.5 py-2 text-[13px] font-medium transition-colors",
              active
                ? "bg-accent-soft font-semibold text-accent before:absolute before:bottom-1 before:left-0 before:top-1 before:w-[3px] before:rounded-r before:bg-accent"
                : "text-ink-2 hover:bg-subtle hover:text-ink",
            );
            if (n.hardNav) {
              return (
                <a key={n.href} href={n.href} onClick={() => setOpen(false)} className={cls}>
                  <n.icon size={15} className="shrink-0 text-muted" aria-hidden /> {n.label}
                </a>
              );
            }
            return (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={cls}
              >
                <n.icon size={15} className={cn("shrink-0", active ? "text-accent" : "text-muted")} aria-hidden /> {n.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className={cn("grid min-h-screen bg-canvas text-ink", !embed && "lg:grid-cols-[240px_minmax(0,1fr)]")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">
        Skip to content
      </a>

      {/* Strict Venus Light Left Navigation Rail */}
      {!embed && (
        <aside className="sticky top-0 hidden h-screen flex-col overflow-y-auto border-r border-line bg-white px-3 py-3 lg:flex">
          <Logo />
          <div className="mt-1 flex-1">{nav}</div>
          <div className="mt-4 border-t border-line-light px-2.5 pb-12 pt-3 text-[11px] text-muted">
            <div className="mb-1 flex items-center gap-2 font-semibold text-ink">
              <i className={cn("h-[7px] w-[7px] rounded-full", mode === "live" ? "bg-success-bar" : "bg-amber-bar")} />
              {mode === "live" ? "Live read-only (EU)" : "Offline sample data"}
            </div>
            Launchpad EMEA · Full Page App
          </div>
        </aside>
      )}

      {!embed && open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button className="absolute inset-0 bg-[rgba(34,34,34,0.42)]" aria-label="Close navigation" onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-68 overflow-y-auto border-r border-line bg-white px-3 py-3 text-ink shadow-lg">
            <div className="flex items-center justify-between">
              <Logo />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-[4px] border border-line p-1.5 text-muted hover:bg-subtle">
                <X size={16} />
              </button>
            </div>
            <div className="mt-2">{nav}</div>
          </aside>
        </div>
      )}

      <div className="min-w-0">
        {/* Strict Venus 56px Top Header Bar matching Release Calendar & Compare */}
        <header className="sticky top-0 z-20 flex min-h-[56px] flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 py-2 sm:px-6">
          <div className="flex items-center gap-2.5">
            {!embed && (
              <button className="rounded-[4px] border border-line p-1.5 text-ink hover:bg-subtle lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
                <Menu size={16} />
              </button>
            )}
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                router.push(`/intelligence/localization?q=${encodeURIComponent(q)}${embed ? "&embed=1" : ""}`);
              }}
              className="relative"
            >
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search entries and fields"
                placeholder="Search entries, fields…"
                className="h-[32px] w-44 rounded-[4px] border border-line bg-white pl-8 pr-3 text-[12px] text-ink placeholder:text-[#8795AE] focus:border-accent sm:w-64"
              />
            </form>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden text-[11px] text-muted md:inline" title="Time of the data currently shown">
              {freshness}
            </span>
            <Badge tone={mode === "live" ? "live" : "demo"}>{provenance}</Badge>
            <div ref={menuRef} className="relative">
              <button
                onClick={() => setMenu((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={menu}
                disabled={switching || isPending}
                className="flex h-[32px] cursor-pointer items-center gap-1.5 rounded-[4px] border border-line bg-white px-2.5 text-[12px] font-semibold text-ink hover:border-[#C2CCDF] hover:bg-subtle disabled:opacity-60"
              >
                {switching || isPending ? "Switching…" : stackLabel} <ChevronDown size={13} className="text-muted" aria-hidden />
              </button>
              {menu && (
                <div role="menu" className="absolute right-0 z-30 mt-1.5 w-72 rounded-[6px] border border-line bg-white p-1.5 shadow-[0_8px_24px_rgba(20,30,55,0.12)]">
                  <div className="px-2.5 pb-1 pt-1 text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
                    Launchpad EMEA Stacks (Live CMA)
                  </div>
                  {HUB_STACKS.map((s) => {
                    const selected = mode === "live" && stackId === s.id;
                    return (
                      <button
                        key={s.id}
                        role="menuitem"
                        onClick={() => switchTarget("live", s.id)}
                        disabled={!liveConfigured}
                        className={cn(
                          "w-full cursor-pointer rounded-[4px] px-2.5 py-2 text-left text-[12px] hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50",
                          selected && "bg-accent-soft",
                        )}
                      >
                        <strong className="flex items-center gap-2 text-ink">
                          <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.accent }} />
                          LIVE · {s.label}
                          {selected && <span className="ml-auto text-[10px] font-bold text-accent">Active</span>}
                        </strong>
                        <span className="text-[11px] text-muted">
                          {liveConfigured ? `${s.stackName} · EU · ${s.branch}` : "Run `csdx auth:login` to enable live scans"}
                        </span>
                      </button>
                    );
                  })}
                  <div className="my-1 border-t border-line-light" />
                  <button
                    role="menuitem"
                    onClick={() => switchTarget("demo")}
                    className={cn("w-full cursor-pointer rounded-[4px] px-2.5 py-2 text-left text-[12px] hover:bg-subtle", mode === "demo" && "bg-amber-soft")}
                  >
                    <strong className="flex items-center justify-between text-ink">
                      DEMO · Sample fixtures
                      {mode === "demo" && <span className="text-[10px] font-bold text-amber">Active</span>}
                    </strong>
                    <span className="text-[11px] text-muted">Offline sample data, 5 locales, 56 entries</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        {err && (
          <div role="alert" className="border-b border-danger-border bg-danger-soft px-6 py-2 text-[12px] text-danger">
            {err}
          </div>
        )}
        <main id="main" className="mx-auto max-w-[1440px] px-4 pb-16 pt-5 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}

export function Shell(props: ShellProps) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <ShellInner {...props} />
    </Suspense>
  );
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5 border-b border-line-light px-2 pb-3 pt-1">
      <div className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[6px] bg-accent text-white" aria-hidden>
        <Sparkles size={15} />
      </div>
      <div className="min-w-0">
        <strong className="block truncate text-[13px] font-bold tracking-[-0.01em] text-ink">
          Intelligence Hub
        </strong>
        <small className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
          Launchpad EMEA
        </small>
      </div>
    </div>
  );
}
