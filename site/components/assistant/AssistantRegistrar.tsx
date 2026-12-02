"use client";
import { useEffect } from "react";
import { configStore, type RegisteredConfig } from "@/lib/assistant/config-store";

/** Hands the page's resolved assistant configuration to the assistant. Renders nothing. */
export function AssistantRegistrar({ config }: { config: RegisteredConfig }) {
  const { page } = config;
  useEffect(() => {
    configStore.set(config);
    return () => configStore.clear(page);
    // The config object is rebuilt on every server render; its content is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, JSON.stringify(config)]);
  return null;
}
