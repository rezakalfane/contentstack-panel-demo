#!/usr/bin/env node
// Run a command with the Contentstack CLI user session exported as CONTENTSTACK_AUTHTOKEN.
// The token lives only in the child process environment: it is never printed or written to disk.
//
//   node contentstack/provision/with-session.mjs python3 contentstack/seed/seed.py --env-file contentstack/.credentials/partner-experience-lab.env
import { execSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const g = execSync("npm root -g").toString().trim();
const req = createRequire(path.join(g, "@contentstack/cli/package.json"));
const { configHandler } = req("@contentstack/cli-utilities");
const token = configHandler.get("authtoken");
if (!token) {
  console.error("No CLI session. Run `csdx auth:login` (EU region) in a separate terminal.");
  process.exit(1);
}
const [cmd, ...rest] = process.argv.slice(2);
if (!cmd) {
  console.error("usage: with-session.mjs <command> [args...]");
  process.exit(2);
}
const r = spawnSync(cmd, rest, { stdio: "inherit", env: { ...process.env, CONTENTSTACK_AUTHTOKEN: token } });
process.exit(r.status ?? 1);
