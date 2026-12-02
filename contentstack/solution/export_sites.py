#!/usr/bin/env python3
"""Collect every Solution Builder stack the storefront can show into ONE json file for a host (the STOREFRONT_SITES variable).

  python3 contentstack/solution/export_sites.py [--include-demo]    # --include-demo adds SUMMIT, MAISON, VOLT (read-only)
  vercel env add STOREFRONT_SITES production --sensitive --yes < contentstack/.credentials/storefront-sites.json    # then redeploy

Reads runs/<stack>/site.json (no secrets) and contentstack/.credentials/<stack>.env (tokens). Writes contentstack/.credentials/storefront-sites.json
(gitignored, mode 600). Prints counts only, never a token. A stack without a delivery token is skipped and named.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import guards  # noqa: E402

CS = os.path.dirname(HERE)


def read_env(path):
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return dict(line.strip().split("=", 1) for line in f if "=" in line)


def collect(runs, cred):
    sites, skipped = [], []
    for d in sorted(os.listdir(runs)) if os.path.isdir(runs) else []:
        p = os.path.join(runs, d, "site.json")
        if not os.path.exists(p):
            continue
        with open(p, encoding="utf-8") as f:
            site = json.load(f)
        guards.check_stack_name(site["stack"])
        guards.check_api_key(site["apiKey"])
        env = read_env(os.path.join(cred, f"{site['stack']}.env"))
        if not env.get("CONTENTSTACK_DELIVERY_TOKEN") or env.get("CONTENTSTACK_API_KEY") != site["apiKey"]:
            skipped.append(site["stack"])
            continue
        site = dict(site, token=env["CONTENTSTACK_DELIVERY_TOKEN"])
        if env.get("CONTENTSTACK_PREVIEW_TOKEN"):
            site["previewToken"] = env["CONTENTSTACK_PREVIEW_TOKEN"]
        sites.append(site)
    return sites, skipped


DEMO = [("summit", "SUMMIT", "outdoor"), ("maison", "MAISON", "fashion"), ("volt", "VOLT", "electronics")]


def collect_demo(apps):
    """The three demo brand stacks (read-only), from each brand app's .env.local. A brand without region eu, key or delivery token is skipped."""
    sites = []
    for d, brand, industry in DEMO:
        env = read_env(os.path.join(apps, d, ".env.local"))
        if env.get("CONTENTSTACK_REGION") != "eu" or not env.get("CONTENTSTACK_API_KEY") or not env.get("CONTENTSTACK_DELIVERY_TOKEN"):
            continue
        sites.append({"stack": f"{d}-experience", "brand": brand, "client": "Demo stack (read-only)", "industry": industry, "apiKey": env["CONTENTSTACK_API_KEY"],
                      "token": env["CONTENTSTACK_DELIVERY_TOKEN"], "environment": env.get("CONTENTSTACK_ENVIRONMENT") or "preview", "master": "en-us",
                      "locales": ["en-us", "fr-fr", "de-de"], "demo": True})
    return sites


def main():
    sites, skipped = collect(os.path.join(HERE, "runs"), os.path.join(CS, ".credentials"))
    if "--include-demo" in sys.argv:
        sites += collect_demo(os.path.join(os.path.dirname(CS), "apps"))
    out = os.path.join(CS, ".credentials", "storefront-sites.json")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(sites, f)
    os.chmod(out, 0o600)
    print(f"{len(sites)} stack(s) written to {os.path.relpath(out, os.path.dirname(CS))} (mode 600): {', '.join(s['stack'] for s in sites) or 'none'}")
    if skipped:
        print("skipped (no matching delivery token): " + ", ".join(skipped))


if __name__ == "__main__":
    main()
