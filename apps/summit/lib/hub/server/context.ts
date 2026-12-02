import "server-only";
import { cache } from "react";
import { contentstackLinkBase, getEnv, publicIntegrationStatus } from "@/lib/hub/security/env";
import { getHubStack } from "@/lib/hub/stacks";
import { store } from "@/lib/hub/store/store";
import { getView, liveConfigured, resolveMode, resolveStack } from "./data";

/** One load per request, shared by layout and page. */
export const loadContext = cache(async () => {
  const stackId = await resolveStack();
  const stack = getHubStack(stackId);
  const mode = await resolveMode(stackId);
  const data = await store.read(mode, stackId);
  const view = await getView(mode, data, stackId);
  const env = getEnv();
  return {
    stackId,
    stack,
    mode,
    view,
    audit: data.audit,
    history: data.history ?? [],
    liveConfigured: liveConfigured(stackId),
    // Deep links exist only for real data; demo entries do not exist in any stack.
    links: mode === "live" ? contentstackLinkBase(env, stackId) : null,
    status: publicIntegrationStatus(env, stackId),
    renderedAt: Date.now(),
  };
});
