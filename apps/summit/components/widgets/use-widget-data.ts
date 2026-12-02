"use client";

import { useCallback, useEffect, useState } from "react";

interface CachedRecord<T> {
  savedAt: number;
  data: T;
}

const CLIENT_TTL_MS = 5 * 60_000;

/**
 * Stale-while-revalidate client cache for Contentstack Dashboard Extensions:
 * - Hydrates instantaneously from localStorage (0ms flash on dashboard revisits)
 * - Silently revalidates in background only if cache is older than CLIENT_TTL_MS
 * - Manual `refresh()` bypasses both client and server caches
 */
export function useWidgetData<T>(cacheKey: string, endpoint: string, initialData?: T | null) {
  const [data, setData] = useState<T | null>(initialData ?? null);
  const [savedAt, setSavedAt] = useState<number | null>(initialData ? Date.now() : null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLatest = useCallback(
    async (force: boolean) => {
      setRefreshing(true);
      setError(null);
      try {
        const url = force ? `${endpoint}${endpoint.includes("?") ? "&" : "?"}refresh=1` : endpoint;
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as T;
        const now = Date.now();
        setData(json);
        setSavedAt(now);
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ savedAt: now, data: json } satisfies CachedRecord<T>));
        } catch {
          /* ignore storage quota errors inside sandboxed iframes */
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load widget");
      } finally {
        setRefreshing(false);
      }
    },
    [cacheKey, endpoint],
  );

  useEffect(() => {
    let hasFreshCache = false;
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedRecord<T>;
        if (parsed?.data) {
          setData(parsed.data);
          setSavedAt(parsed.savedAt);
          if (Date.now() - parsed.savedAt < CLIENT_TTL_MS) {
            hasFreshCache = true;
          }
        }
      }
    } catch {
      /* ignore */
    }
    if (!hasFreshCache) {
      void fetchLatest(false);
    }
  }, [cacheKey, fetchLatest]);

  const ageLabel = (() => {
    if (!savedAt) return "Live";
    const sec = Math.max(0, Math.round((Date.now() - savedAt) / 1000));
    if (sec < 30) return "Cached · just now";
    if (sec < 3600) return `Cached · ${Math.round(sec / 60)}m ago`;
    return `Cached · ${Math.round(sec / 3600)}h ago`;
  })();

  return {
    data,
    refreshing,
    error,
    ageLabel,
    refresh: () => void fetchLatest(true),
  };
}
