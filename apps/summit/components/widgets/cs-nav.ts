"use client";

import { useEffect, useState, type AnchorHTMLAttributes } from "react";

export type FullPageAppKey =
  | "calendar"
  | "radar"
  | "compare"
  | "overview"
  | "localization"
  | "health"
  | "seo"
  | "graph"
  | "schema"
  | "insights";

const CS_APP_HOST = "https://eu-app.contentstack.com";
const SUMMIT_STACK_KEY = process.env.NEXT_PUBLIC_CONTENTSTACK_API_KEY ?? "";
const DEFAULT_BRANCH = "main";
/** Named browsing context so repeated clicks from dashboard widgets reuse one Contentstack tab. */
const CS_NAMED_TARGET = "cs-launchpad-app";
export const WIDGET_HANDOFF_CHANNEL = "cs-launchpad-handoff";

/** Installed `cs.cm.stack.full_page` extension UIDs configured via env vars. */
export const FULL_PAGE_EXTENSION_UIDS: Record<FullPageAppKey, string> = {
  calendar: process.env.NEXT_PUBLIC_CS_APP_CALENDAR_UID ?? "",
  radar: process.env.NEXT_PUBLIC_CS_APP_RADAR_UID ?? "",
  compare: process.env.NEXT_PUBLIC_CS_APP_COMPARE_UID ?? "",
  overview: process.env.NEXT_PUBLIC_CS_APP_OVERVIEW_UID ?? "",
  localization: process.env.NEXT_PUBLIC_CS_APP_LOCALIZATION_UID ?? "",
  health: process.env.NEXT_PUBLIC_CS_APP_HEALTH_UID ?? "",
  seo: process.env.NEXT_PUBLIC_CS_APP_SEO_UID ?? "",
  graph: process.env.NEXT_PUBLIC_CS_APP_GRAPH_UID ?? "",
  schema: process.env.NEXT_PUBLIC_CS_APP_SCHEMA_UID ?? "",
  insights: process.env.NEXT_PUBLIC_CS_APP_INSIGHTS_UID ?? "",
};

export function contentstackFullPageUrl(app: FullPageAppKey): string {
  const extUid = FULL_PAGE_EXTENSION_UIDS[app];
  return `${CS_APP_HOST}/#!/stack/${SUMMIT_STACK_KEY}/full-page/${extUid}?branch=${DEFAULT_BRANCH}`;
}

function parseHandoff(app: FullPageAppKey, localHref: string): { targetApp: string; params: Record<string, string> } {
  const params: Record<string, string> = {};
  const qIdx = localHref.indexOf("?");
  if (qIdx >= 0) {
    const sp = new URLSearchParams(localHref.slice(qIdx + 1));
    sp.forEach((v, k) => {
      if (v) params[k] = v;
    });
  }
  if (app === "radar") {
    params.view = "radar";
    return { targetApp: "calendar", params };
  }
  return { targetApp: app, params };
}

let lastHandoffKey = "";
let lastHandoffAt = 0;

function sendWidgetHandoff(app: FullPageAppKey, localHref: string) {
  const { targetApp, params } = parseHandoff(app, localHref);
  if (Object.keys(params).length === 0) return;
  const now = Date.now();
  const key = `${targetApp}:${JSON.stringify(params)}`;
  if (key === lastHandoffKey && now - lastHandoffAt < 250) return;
  lastHandoffKey = key;
  lastHandoffAt = now;

  const body = JSON.stringify({ app: targetApp, params });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon("/api/widgets/handoff", new Blob([body], { type: "application/json" }));
    } else {
      fetch("/api/widgets/handoff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => undefined);
    }
  } catch {
    /* ignore */
  }
  try {
    const bc = new BroadcastChannel(WIDGET_HANDOFF_CHANNEL);
    bc.postMessage({ app: targetApp, params, ts: now });
    bc.close();
  } catch {
    /* BroadcastChannel unavailable */
  }
}

export function useIsInContentstackIframe(): boolean {
  const [inFrame, setInFrame] = useState(false);
  useEffect(() => {
    try {
      const framed = window.self !== window.top || /contentstack\.(com|io)/i.test(document.referrer);
      setInFrame(framed);
    } catch {
      setInFrame(true);
    }
  }, []);
  return inFrame;
}

export type ResolvedLinkProps = Pick<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  "href" | "target" | "rel" | "onPointerDown" | "onClick"
>;

/**
 * Resolves a link to either:
 * - The native Contentstack Full Page App URL (`https://eu-app.contentstack.com/#!/stack/.../full-page/<uid>?branch=main`)
 *   opened via a named target (`cs-launchpad-app`) when embedded in Contentstack, PLUS a server-side & BroadcastChannel
 *   handoff carrying the query parameters from `localHref` (since Contentstack Full Page iframes have fixed manifest URLs
 *   and don't forward URL query params).
 * - The local `:3002` route when viewed standalone.
 */
export function resolveAppLink(inFrame: boolean, app: FullPageAppKey, localHref: string): ResolvedLinkProps {
  if (inFrame) {
    const trigger = () => sendWidgetHandoff(app, localHref);
    return {
      href: contentstackFullPageUrl(app),
      target: CS_NAMED_TARGET,
      onPointerDown: trigger,
      onClick: trigger,
    };
  }
  return {
    href: localHref,
  };
}

/**
 * Resolves a direct Contentstack Admin UI URL (e.g. Entry Editor `Fix ↗`):
 * reuses the companion Contentstack tab when embedded, or opens a new tab standalone.
 */
export function resolveContentstackLink(inFrame: boolean, csHref: string): ResolvedLinkProps {
  if (inFrame) {
    return { href: csHref, target: CS_NAMED_TARGET };
  }
  return { href: csHref, target: "_blank", rel: "noopener noreferrer" };
}
