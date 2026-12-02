import "server-only";
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import type { HubStackId } from "@/lib/hub/stacks";
import { getHubStack } from "@/lib/hub/stacks";
import { getEnv } from "./env";

export interface HubCmaAuth {
  headerName: "authorization" | "authtoken";
  token: string;
  source: "management_token" | "env_authtoken" | "csdx_cli";
}

let cachedCliToken: { token: string | null; checkedAt: number } | null = null;

export function readCliAuthtoken(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  if (cachedCliToken && Date.now() - cachedCliToken.checkedAt < 60_000) {
    return cachedCliToken.token;
  }
  try {
    const globalRoot = execSync("npm root -g", {
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000,
    })
      .toString()
      .trim();
    const req = createRequire(path.join(globalRoot, "@contentstack/cli/package.json"));
    const token = (req("@contentstack/cli-utilities").configHandler.get("authtoken") as string | undefined) || null;
    cachedCliToken = { token, checkedAt: Date.now() };
    return token;
  } catch {
    cachedCliToken = { token: null, checkedAt: Date.now() };
    return null;
  }
}

/**
 * Resolves read-only CMA credentials for a Launchpad EMEA stack:
 *  1. Stack-matched Management Token (if configured in env for that stack)
 *  2. CONTENTSTACK_AUTHTOKEN env var
 *  3. Local EU csdx CLI session authtoken (same mechanism as /calendar & /radar)
 */
export function resolveHubCmaAuth(stackId: HubStackId): HubCmaAuth | null {
  const env = getEnv();
  const stack = getHubStack(stackId);

  const mgmt = env.CONTENTSTACK_MANAGEMENT_TOKEN?.trim();
  if (mgmt && (!env.CONTENTSTACK_API_KEY || env.CONTENTSTACK_API_KEY === stack.apiKey)) {
    return { headerName: "authorization", token: mgmt, source: "management_token" };
  }

  const envAuth = process.env.CONTENTSTACK_AUTHTOKEN?.trim();
  if (envAuth) {
    return { headerName: "authtoken", token: envAuth, source: "env_authtoken" };
  }

  const cli = readCliAuthtoken();
  if (cli) {
    return { headerName: "authtoken", token: cli, source: "csdx_cli" };
  }

  return null;
}
