#!/usr/bin/env python3
"""Solution Builder real run: create the stack(s) of a blueprint on Contentstack and fill them with AI-written sample content.

  node contentstack/provision/with-session.mjs python3 contentstack/solution/real_run.py --scenario contentstack/solution/scenarios/fashion-1.json
      PLAN (default): read-only. Shows what would be created and checks the account. Writes nothing, spends nothing.
  ... --generate [--max-tokens 120000]
      Asks gpt-6-luna (low effort) to rewrite the text of a proven reference brand's fixtures and to translate it. Validated by the seed
      engine's own checks, saved under contentstack/solution/runs/<stack>/ (gitignored). NOTHING is written to Contentstack.
  ... --run --confirm-stack sb-<slug>
      Creates the stack (first run only), locales, environments, tokens, taxonomies, global fields, content types and entries, and
      publishes to the preview environment only. Idempotent: a re-run only completes what is missing.

Safety: only stacks named sb-<slug> are ever created or written (guards.py); the four demo stacks are refused by name and by API key;
nothing is ever deleted; no Contentstack AI credits are used (plain Management API calls).
Covered by this version: stack, languages, environments, tokens, taxonomies, content model, entries in every language, preview publish.
NOT executed (still listed in the plan as proposed or manual): Personalize, Lytics, workflow, Agent OS, Brand Kit, assets, hosting.
"""
import argparse
import copy
import datetime
import hashlib
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
CS = os.path.dirname(HERE)
REPO = os.path.dirname(CS)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(CS, "seed"))
import brand_support  # noqa: E402
import generate  # noqa: E402
import guards  # noqa: E402
import llm as llm_mod  # noqa: E402
import rewrite as rw  # noqa: E402
import seed  # noqa: E402

RUNS = os.path.join(HERE, "runs")
CRED = os.path.join(CS, ".credentials")
REFERENCE = {
    "fashion": "maison",
    "outdoor": "summit",
    "electronics": "volt",
    "beauty": "beauty",
    "home": "home",
    "food": "food",
}  # industries with a runnable model template to copy
LOCALES_JSON = os.path.join(REPO, "site", "lib", "solution-builder", "contentstack-locales.json")
BLUEPRINT_CLI = os.path.join(REPO, "site", "scripts", "blueprint-cli.mjs")
REF_LOCALE = "fr-fr"  # the reference fixtures' localized overrides are used as the shape for every other language


# ---------------------------------------------------------------- blueprint and template
def load_blueprint(scenario):
    r = subprocess.run(["node", "--experimental-strip-types", BLUEPRINT_CLI, scenario], capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit(f"could not build the blueprint: {r.stderr.strip()[-300:]}")
    bp = json.loads(r.stdout)
    if bp["errors"]:
        sys.exit("scenario is not valid: " + "; ".join(bp["errors"]))
    return bp


def load_template(brand):
    """The proven reference brand's model and fixtures, with the new brand's languages."""
    ref = REFERENCE.get(brand["industry"])
    if not ref:
        sys.exit(f"industry {brand['industry']!r} is proposed only: its model is not built yet, so it cannot be run. Runnable: {', '.join(REFERENCE)}.")
    bm = brand_support.load_brand(ref)
    return ref, bm


def manifest_for(bm, master, others):
    m = copy.deepcopy(bm["manifest"])
    m["locales"] = {"master": master, "others": list(others)}
    return m


def check_all(bm, manifest, fixtures):
    """The seed engine's own validators. Two brand-specific rules of validate_localization (master en-us; languages exactly fr and de) do not
    apply to a new client and are dropped; every generic rule stays."""
    problems = seed.validate(manifest, bm["cts"], fixtures, bm["taxonomies"])
    problems += brand_support.validate_nested(bm["cts"], bm["gfs"], fixtures)
    lp, _ = brand_support.validate_localization(bm["cts"], bm["gfs"], fixtures, manifest)
    problems += [p for p in lp if not p.startswith(("master locale must be", "expected locales fr-fr and de-de"))]
    return problems + brand_support.validate_intent(fixtures)


def patch_engine(master):
    """The seed engine looks entries up in en-us and names locales from a two-entry table; both are made to follow this run."""
    with open(LOCALES_JSON, encoding="utf-8") as f:
        seed.LOCALE_NAMES.update(json.load(f))

    def find_entry(cma, ct, slug):
        res = cma.call("GET", f"/content_types/{ct}/entries", params={"query": json.dumps({"slug": slug}), "locale": master, "limit": 1}) or {}
        entries = res.get("entries") or []
        return entries[0]["uid"] if entries else None
    seed.find_entry = find_entry


# ---------------------------------------------------------------- organization level calls (stack, environments, tokens)
class Org:
    def __init__(self, authtoken, org):
        self.base, self.token, self.org = "https://eu-api.contentstack.com/v3", authtoken, org

    def call(self, method, path, body=None, api_key=None):
        headers = {"authtoken": self.token, "organization_uid": self.org, "Content-Type": "application/json"}
        if api_key:
            headers["api_key"] = api_key
        req = urllib.request.Request(self.base + path, method=method, headers=headers, data=json.dumps(body).encode() if body is not None else None)
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            try:
                payload = json.load(e)
            except Exception:  # noqa: BLE001
                payload = {}
            if method == "GET" and e.code == 404:
                return None
            raise RuntimeError(f"{method} {path} -> {e.code} {payload.get('error_code')} {payload.get('error_message')}") from None


def preflight(org, name):
    """Read-only. Returns the existing stack with this name (or None) and checks the stack allowance."""
    res = org.call("GET", f"/organizations/{org.org}/stacks?limit=100") or {}
    stacks = res.get("stacks", [])
    print(f"preflight: {len(stacks)} stacks in the organization (plan allows 10)")
    found = [s for s in stacks if s.get("name") == name]
    if not found and len(stacks) >= 10:
        sys.exit("the organization has no free stack left (10 of 10)")
    return found[0] if found else None


# ---------------------------------------------------------------- files
def run_dir(stack):
    return os.path.join(RUNS, stack)


def read_state(stack):
    p = os.path.join(run_dir(stack), "state.json")
    if not os.path.exists(p):
        return {}
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")


def save_state(stack, **kv):
    st = read_state(stack)
    st.update(kv)
    write_json(os.path.join(run_dir(stack), "state.json"), st)


def load_generated(stack, manifest):
    d = os.path.join(run_dir(stack), "fixtures")
    if not os.path.isdir(d):
        sys.exit(f"no generated content for {stack}: run --generate first")
    out = {}
    for ct in manifest["create_order"]:
        with open(os.path.join(d, f"{ct}.json"), encoding="utf-8") as f:
            out[ct] = json.load(f)
    return out


# ---------------------------------------------------------------- steps
def brief_for(bp, brand, bm_ref):
    from_archetype = {
        "fashion": ("fashion, luxury and lifestyle", "Refined and editorial. Understated confidence, sensory detail, no discount language."),
        "outdoor": ("outdoor, travel and experiences", "An experienced guide: calm, concrete, practical. No hype."),
        "electronics": ("electronics and components", "Precise and technical. Exact model names and numbers, no vague performance claims."),
        "beauty": ("beauty and personal care", "Warm and expert. Explain ingredients plainly; no medical claims."),
        "home": ("home and furniture", "Calm and practical. Real dimensions and materials, lived-in scenes."),
        "food": ("food and beverage", "Generous and sensory. Name the producer and the origin; allergen facts exact."),
    }[brand["industry"]]
    return {"client": bp["input"]["client"], "brand": brand["name"], "industry": from_archetype[0], "voice": from_archetype[1], "master_locale": bp["locales"][0]}


def do_generate(bp, brand, args):
    stack = brand["stack"]
    ref, bm = load_template(brand)
    manifest = manifest_for(bm, bp["locales"][0], bp["locales"][1:])
    key = llm_mod.read_key(os.path.join(REPO, "site", ".env.local"))
    if not key:
        sys.exit("OPENAI_API_KEY not found (environment or site/.env.local)")
    llm = llm_mod.Llm(key, model=args.model, cap=args.max_tokens)
    allowed = rw.schema_text_uids(bm["cts"], bm["gfs"])
    print(f"generating for {stack} (template {ref}, {args.model} at low effort, cap {args.max_tokens} tokens)")
    fixtures, mapping = generate.generate(llm, bm["fixtures"], brief_for(bp, brand, ref), bp["locales"][1:], REF_LOCALE, allowed)
    problems = check_all(bm, manifest, fixtures)
    if problems:
        print("validation problems (nothing saved):")
        for p in problems[:20]:
            print("  -", p)
        sys.exit(1)
    for ct, entries in fixtures.items():
        write_json(os.path.join(run_dir(stack), "fixtures", f"{ct}.json"), entries)
    save_state(stack, generated_at=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), model=args.model, tokens_used=llm.used, llm_calls=llm.calls, template=ref, locales=bp["locales"])
    print(f"generated and validated: {sum(len(v) for v in fixtures.values())} entries x {len(bp['locales'])} languages | {llm.calls} AI calls, {llm.used} tokens")
    for e in fixtures["product"]:
        print(f"  product: {e['fields']['title']}  ({e['fields']['price_amount']} EUR)  | {bp['locales'][1]}: {e['locales'][bp['locales'][1]]['title']}")
    print(f"  files: {os.path.relpath(os.path.join(run_dir(stack), 'fixtures'), REPO)}/ (gitignored); review them, then run --run")


def _locale_slugs(locales):
    """Match apps/solutions/lib/locales.ts: short code ('en') unless two locales share a language prefix, else full code ('en-gb')."""
    counts = {}
    for code in locales:
        short = code.split("-")[0].lower()
        counts[short] = counts.get(short, 0) + 1
    return {code: (code.lower() if counts[code.split("-")[0].lower()] > 1 else code.split("-")[0].lower()) for code in locales}


def ensure_environments(org, api_key, bp, brand, write):
    envs = (org.call("GET", "/environments", api_key=api_key) or {}).get("environments", [])
    by_name = {e["name"]: e for e in envs}
    preview_origin = os.environ.get("SOLUTIONS_PREVIEW_ORIGIN", "http://localhost:3004").rstrip("/")
    preview_base = f"{preview_origin}/{brand['stack']}"
    prod_base = f"https://{brand['stack']}.vercel.app"
    slugs = _locale_slugs(bp["locales"])
    preview_uid = (by_name.get("preview") or {}).get("uid")

    for name, base in (("preview", preview_base), ("production", prod_base)):
        urls = [{"locale": code, "url": f"{base}/{slugs[code]}"} for code in bp["locales"]]
        if name in by_name:
            cur_urls = by_name[name].get("urls") or []
            if name == "preview" and cur_urls != urls:
                print(f"  environment preview: update URLs -> {preview_base}/<locale>")
                if write:
                    res = org.call("PUT", "/environments/preview", {"environment": {"name": "preview", "urls": urls}}, api_key=api_key) or {}
                    preview_uid = (res.get("environment") or {}).get("uid") or preview_uid
            else:
                print(f"  environment {name}: exists")
            continue
        print(f"  environment {name}: create ({base}/<locale>)")
        if write:
            res = org.call("POST", "/environments", {"environment": {"name": name, "urls": urls}}, api_key=api_key) or {}
            if name == "preview":
                preview_uid = (res.get("environment") or {}).get("uid") or preview_uid
    return preview_uid


def ensure_live_preview(org, api_key, bp, brand, preview_env_uid, write):
    """Enable Live Preview & Visual Experience pointed at the local Solutions storefront (http://localhost:3004/<stack>)."""
    preview_origin = os.environ.get("SOLUTIONS_PREVIEW_ORIGIN", "http://localhost:3004").rstrip("/")
    slugs = _locale_slugs(bp["locales"])
    master = bp["locales"][0]
    default_url = f"{preview_origin}/{brand['stack']}/{slugs[master]}"
    print(f"  live preview & visual experience: enable -> {default_url}")
    if not write:
        return
    try:
        current = (org.call("GET", "/stacks/settings", api_key=api_key) or {}).get("stack_settings") or {}
        lp = dict(current.get("live_preview") or {})
        lp["enabled"] = True
        if preview_env_uid:
            lp["default-env"] = preview_env_uid
        lp["default-url"] = default_url
        lp["is-always-open-in-new-tab"] = False
        lp["lp-onboarding-setup-visible"] = False
        vb = dict(current.get("visual_builder") or {})
        vb["onboarding-setup-visible"] = False
        payload = {"stack_settings": {**current, "live_preview": lp, "visual_builder": vb}}
        org.call("POST", "/stacks/settings", payload, api_key=api_key)
        print("  live preview & visual experience: enabled")
    except RuntimeError as e:
        print(f"  !! live preview settings warning: {e}")


TOKEN_NAME = "solution-builder"


def read_creds(path):
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return dict(line.strip().split("=", 1) for line in f if "=" in line)


def ensure_tokens(org, api_key, stack, write):
    """Delivery and preview token for the preview environment; values go to a gitignored file, never to the screen.
    The value of a delivery token is the `token` field of the API object (found on the first real run: reading `delivery_token`
    saved an empty value). An existing file with an empty token is repaired from the stack."""
    path = os.path.join(CRED, f"{stack}.env")
    have = read_creds(path)
    if have.get("CONTENTSTACK_DELIVERY_TOKEN"):
        print(f"  tokens: exist ({os.path.relpath(path, REPO)})")
        return
    listing = org.call("GET", "/stacks/delivery_tokens", api_key=api_key) or {}
    tok = next((x for x in listing.get("tokens", []) if x.get("name") == TOKEN_NAME), None)
    print(f"  tokens: {'repair the saved file from the existing token' if tok else 'create delivery + preview token'}")
    if not write:
        return
    if not tok:
        scope = [{"module": "environment", "environments": ["preview"], "acl": {"read": True}}, {"module": "branch", "branches": ["main"], "acl": {"read": True}}]
        tok = (org.call("POST", "/stacks/delivery_tokens", {"token": {"name": TOKEN_NAME, "description": "Server-side delivery and preview for the preview environment", "scope": scope}}, api_key=api_key) or {}).get("token", {})
    if not tok.get("token"):
        raise RuntimeError("the API did not return the delivery token value: nothing was saved")
    preview = tok.get("preview_token")
    if not preview:
        try:
            preview = ((org.call("POST", f"/stacks/delivery_tokens/{tok['uid']}/preview_token", {}, api_key=api_key) or {}).get("token") or {}).get("preview_token")
        except RuntimeError as e:
            print(f"  !! preview token not created: {e}")
    os.makedirs(CRED, exist_ok=True)
    lines = [f"CONTENTSTACK_API_KEY={api_key}", f"CONTENTSTACK_DELIVERY_TOKEN={tok['token']}", "CONTENTSTACK_ENVIRONMENT=preview", "CONTENTSTACK_REGION=eu"]
    if preview:
        lines.append(f"CONTENTSTACK_PREVIEW_TOKEN={preview}")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    os.chmod(path, 0o600)
    print(f"  tokens saved to {os.path.relpath(path, REPO)} (mode 600)")


AM_HOST = "https://eu-am-api.contentstack.com"


def _am_call(method, path, authtoken, org_uid, body=None, raw_body=None, content_type=None, params=None):
    url = f"{AM_HOST}{path}" + ("?" + urllib.parse.urlencode(params) if params else "")
    headers = {"authtoken": authtoken, "organization_uid": org_uid, "x-cs-api-version": "4"}
    if raw_body is not None:
        data = raw_body
        headers["Content-Type"] = content_type
    elif body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    else:
        data = None
    time.sleep(0.12)
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.load(e)
        except Exception:  # noqa: BLE001
            return e.code, {}


def _multipart_jpeg(file_name, data):
    boundary = uuid.uuid4().hex
    head = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="asset[upload]"; filename="{file_name}"\r\n'
        f"Content-Type: image/jpeg\r\n\r\n"
    ).encode()
    return f"multipart/form-data; boundary={boundary}", head + data + f"\r\n--{boundary}--\r\n".encode()


def ensure_space_assets(org, cma, brand, ref, locales, write):
    """Idempotently upload the industry template's HD JPEG assets into the stack's Contentstack Assets Space,
    publish them to 'preview' across all stack locales, and return {stem: asset_uid}."""
    if not getattr(org, "token", None) or not getattr(org, "org", None):
        return {}
    stack = brand["stack"]
    img_dir = os.path.join(CS, "brands", ref, "assets", "images")
    if not os.path.isdir(img_dir):
        print(f"  assets: no template images directory ({img_dir})")
        return {}
    files = sorted(f for f in os.listdir(img_dir) if f.lower().endswith((".jpg", ".jpeg")))
    if not files:
        print(f"  assets: no HD JPEGs found in {img_dir}")
        return {}

    s, spaces_res = _am_call("GET", "/api/spaces", org.token, org.org)
    if s != 200:
        print(f"  !! assets: could not list Spaces (HTTP {s}); skipping asset upload")
        return {}
    spaces = spaces_res.get("spaces") or []
    space = next((sp for sp in spaces if sp.get("title") == stack), None)
    if not space and write:
        for _ in range(4):
            time.sleep(2.0)
            s2, res2 = _am_call("GET", "/api/spaces", org.token, org.org)
            if s2 == 200:
                space = next((sp for sp in (res2.get("spaces") or []) if sp.get("title") == stack), None)
                if space:
                    break
    if not space:
        print(f"  !! assets: Space '{stack}' not found yet in Contentstack Assets (re-run Sync once the Space appears)")
        return {}

    space_uid = space["uid"]
    ws_s, ws_res = _am_call("GET", f"/api/spaces/{space_uid}/workspaces", org.token, org.org)
    ws_name = "main"
    if ws_s == 200 and (ws_res.get("workspaces") or []):
        ws_list = ws_res["workspaces"]
        ws_name = next((w.get("name") for w in ws_list if w.get("name") == "main"), ws_list[0].get("name") or "main")

    as_s, as_res = _am_call("GET", f"/api/spaces/{space_uid}/assets", org.token, org.org, params={"workspace": ws_name, "limit": 100})
    existing = (as_res.get("assets") or []) if as_s == 200 else []
    by_tag = {t: a for a in existing for t in (a.get("tags") or [])}
    by_title = {a.get("title"): a for a in existing if a.get("title")}

    uid_by_stem = {}
    uploaded, skipped = 0, 0
    for fname in files:
        fpath = os.path.join(img_dir, fname)
        data = open(fpath, "rb").read()
        sha_tag = f"sha256:{hashlib.sha256(data).hexdigest()[:12]}"
        stem = os.path.splitext(fname)[0]
        title = f"{stack}-{stem}"
        hit = by_tag.get(sha_tag) or by_title.get(title)
        if hit and hit.get("uid"):
            uid_by_stem[stem] = hit["uid"]
            skipped += 1
            continue
        if not write:
            print(f"  assets: would upload {fname} -> Space '{stack}'")
            uploaded += 1
            continue
        ct, body = _multipart_jpeg(f"{title}.jpg", data)
        us, ub = _am_call("POST", f"/api/spaces/{space_uid}/assets", org.token, org.org, raw_body=body, content_type=ct, params={"workspace": ws_name})
        uid = (ub.get("asset") or {}).get("uid")
        if us not in (200, 201) or not uid:
            print(f"  !! assets: upload failed for {fname} (HTTP {us}): {json.dumps(ub)[:180]}")
            continue
        meta = {"title": title, "description": f"{brand.get('name', stack)} — {stem.replace('-', ' ')}", "tags": [stack, ref, sha_tag]}
        _am_call("PUT", f"/api/spaces/{space_uid}/assets/{uid}", org.token, org.org, body=meta, params={"workspace": ws_name})
        uid_by_stem[stem] = uid
        uploaded += 1
        print(f"  assets: uploaded {title}.jpg ({len(data) // 1024} KB)")

    # Publish all assets to preview across all locales so Delivery API serves their image URLs immediately
    if write and cma and uid_by_stem:
        pub_locales = list(dict.fromkeys(["en-us", *(locales if isinstance(locales, (list, tuple)) else [locales])]))
        pub_ok = 0
        for stem, uid in uid_by_stem.items():
            try:
                cma.call("POST", f"/assets/{uid}/publish", body={"asset": {"environments": ["preview"], "locales": pub_locales}})
                pub_ok += 1
            except Exception as e:  # noqa: BLE001
                print(f"  !! assets: publish {stem} ({uid}) warning: {e}")
        print(f"  assets: published {pub_ok}/{len(uid_by_stem)} assets to preview ({', '.join(pub_locales)})")
    print(f"  assets: Space '{stack}' ready ({uploaded} uploaded, {skipped} already present)")
    return uid_by_stem


def _pick_asset_uid(ct, index, uid_by_stem):
    """Pick the best matching uploaded asset UID for a content type & entry index."""
    if not uid_by_stem:
        return None
    stems = sorted(uid_by_stem.keys())
    if ct == "page":
        return uid_by_stem.get("hero") or uid_by_stem[stems[0]]
    if ct == "story":
        for k in ("journal", "guide", "setup", "story-formula", "story-daylight", "story-growers"):
            if k in uid_by_stem:
                return uid_by_stem[k]
        return uid_by_stem.get("hero") or uid_by_stem[stems[0]]
    non_hero = [k for k in stems if k not in ("hero", "journal", "guide", "setup", "community") and not k.startswith("story-")]
    pool = non_hero or stems
    return uid_by_stem[pool[index % len(pool)]]


def attach_assets_to_fixtures(fixtures, uid_by_stem):
    """Inject uploaded DAM asset UIDs into fixture media objects before seeding entries."""
    if not uid_by_stem:
        return
    for ct in ("product", "collection"):
        for idx, entry in enumerate(fixtures.get(ct) or []):
            img = entry.get("fields", {}).get("image")
            if isinstance(img, dict) and not img.get("image"):
                uid = _pick_asset_uid(ct, idx, uid_by_stem)
                if uid:
                    img["image"] = uid
    for idx, entry in enumerate(fixtures.get("story") or []):
        cov = entry.get("fields", {}).get("cover")
        if isinstance(cov, dict) and not cov.get("image"):
            uid = _pick_asset_uid("story", idx, uid_by_stem)
            if uid:
                cov["image"] = uid
    for entry in fixtures.get("page") or []:
        for blk in entry.get("fields", {}).get("components") or []:
            if isinstance(blk, dict) and "hero" in blk:
                img = (blk["hero"] or {}).get("image")
                if isinstance(img, dict) and not img.get("image"):
                    uid = _pick_asset_uid("page", 0, uid_by_stem)
                    if uid:
                        img["image"] = uid


_SYS_KEYS = {"ACL", "_in_progress", "_version", "created_at", "created_by", "updated_at", "updated_by", "uid", "locale", "publish_details", "stackHeaders", "tags"}


def link_existing_entries_assets(cma, manifest, uid_by_stem, write):
    """For already-created entries whose media file field is still empty, attach the matching HD asset UID and republish to preview."""
    if not write or not uid_by_stem:
        return
    master = manifest["locales"]["master"]
    all_locales = [master] + list(manifest["locales"]["others"])
    linked = 0
    for ct in ("product", "collection", "story", "page"):
        res = cma.call("GET", f"/content_types/{ct}/entries", params={"locale": master, "limit": 100}) or {}
        entries = res.get("entries") or []
        for idx, e in enumerate(entries):
            uid = e.get("uid")
            if not uid:
                continue
            body = {k: copy.deepcopy(v) for k, v in e.items() if k not in _SYS_KEYS}
            changed = False
            if ct in ("product", "collection"):
                img = body.get("image")
                if isinstance(img, dict) and not img.get("image"):
                    aid = _pick_asset_uid(ct, idx, uid_by_stem)
                    if aid:
                        img["image"] = aid
                        changed = True
            elif ct == "story":
                cov = body.get("cover")
                if isinstance(cov, dict) and not cov.get("image"):
                    aid = _pick_asset_uid("story", idx, uid_by_stem)
                    if aid:
                        cov["image"] = aid
                        changed = True
            elif ct == "page":
                for blk in body.get("components") or []:
                    if isinstance(blk, dict) and "hero" in blk:
                        img = (blk["hero"] or {}).get("image")
                        if isinstance(img, dict) and not img.get("image"):
                            aid = _pick_asset_uid("page", 0, uid_by_stem)
                            if aid:
                                img["image"] = aid
                                changed = True
            if not changed:
                continue
            cma.call("PUT", f"/content_types/{ct}/entries/{uid}", params={"locale": master}, body={"entry": body})
            for loc in all_locales:
                cma.call("POST", f"/content_types/{ct}/entries/{uid}/publish", params={"locale": loc},
                         body={"entry": {"environments": ["preview"], "locales": [loc]}, "locale": loc})
            linked += 1
    if linked:
        print(f"  assets: linked & republished {linked} entries with HD images")


def bulk_publish_assets_and_entries(org, api_key, master, locales, uid_by_stem, write):
    """Bulk-publish DAM assets + entries (chunks of 10) with api_version 3.2 & publish_with_reference
    so Contentstack Delivery CDN immediately serves all linked HD asset URLs across all locales."""
    if not write or not getattr(org, "token", None):
        return
    get_hdr = {"api_key": api_key, "authtoken": org.token, "Content-Type": "application/json", "branch": "main"}
    pub_hdr = {**get_hdr, "api_version": "3.2"}

    if uid_by_stem:
        pub_locales = list(dict.fromkeys(["en-us", *locales]))
        payload = {"assets": [{"uid": u} for u in uid_by_stem.values()], "environments": ["preview"], "locales": pub_locales}
        try:
            req = urllib.request.Request("https://eu-api.contentstack.com/v3/bulk/publish", data=json.dumps(payload).encode(), method="POST", headers=pub_hdr)
            with urllib.request.urlopen(req, timeout=30) as r:
                r.read()
            print(f"  assets: bulk-published {len(uid_by_stem)} assets to preview ({', '.join(pub_locales)})")
        except Exception as e:  # noqa: BLE001
            print(f"  !! assets: bulk publish warning: {e}")

    entries = []
    for ct in ("product", "collection", "story", "page"):
        try:
            req = urllib.request.Request(f"https://eu-api.contentstack.com/v3/content_types/{ct}/entries?locale={master}&limit=100", headers=get_hdr)
            with urllib.request.urlopen(req, timeout=15) as r:
                for e in (json.load(r).get("entries") or []):
                    entries.append({"uid": e["uid"], "content_type": ct, "locale": master, "version": e.get("_version", 1)})
        except Exception:  # noqa: BLE001
            pass
    for i in range(0, len(entries), 10):
        chunk = entries[i : i + 10]
        payload = {"entries": chunk, "environments": ["preview"], "locales": locales, "publish_with_reference": True}
        try:
            req = urllib.request.Request("https://eu-api.contentstack.com/v3/bulk/publish", data=json.dumps(payload).encode(), method="POST", headers=pub_hdr)
            with urllib.request.urlopen(req, timeout=30) as r:
                r.read()
        except Exception as e:  # noqa: BLE001
            print(f"  !! entries bulk publish chunk {i // 10 + 1} warning: {e}")
    if entries:
        print(f"  entries: bulk-published {len(entries)} entries with asset references to preview")


def delivery_count(api_key, token, ct, locale):
    """Entries the PUBLIC Delivery API serves for this language on preview (include_fallback is off by default, so a missing
    translation is a missing entry, not a masked one)."""
    q = urllib.parse.urlencode({"environment": "preview", "locale": locale, "include_count": "true", "limit": 1})
    req = urllib.request.Request(f"https://eu-cdn.contentstack.com/v3/content_types/{ct}/entries?{q}", headers={"api_key": api_key, "access_token": token})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r).get("count", 0)


def verify(cma, manifest, fixtures, api_key, token):
    """Fresh read-back: entries per type in the master language from the Management API, and per language from the Delivery API."""
    ok = True
    print("read-back: Management API (master) and Delivery API (every language, no fallback):")
    for ct in manifest["create_order"]:
        want = len(fixtures[ct])
        master = (cma.call("GET", f"/content_types/{ct}/entries", params={"locale": manifest["locales"]["master"], "include_count": "true", "limit": 1}) or {}).get("count", "?")
        served = {}
        for code in [manifest["locales"]["master"]] + list(manifest["locales"]["others"]):
            try:
                served[code] = delivery_count(api_key, token, ct, code)
            except Exception as e:  # noqa: BLE001
                served[code] = f"error {getattr(e, 'code', e)}"
        good = master == want and all(v == want for v in served.values())
        ok &= good
        print(f"  {ct:14} created {master}/{want} | published and served: {served} {'OK' if good else 'MISMATCH'}")
    return ok


def write_site(bp, brand, api_key):
    """Non-secret metadata a storefront needs to find this stack (tokens stay in the gitignored credentials file)."""
    data = {"stack": brand["stack"], "brand": brand["name"], "client": bp["input"]["client"], "industry": brand["industry"], "apiKey": api_key,
            "environment": "preview", "master": bp["locales"][0], "locales": bp["locales"]}
    write_json(os.path.join(run_dir(brand["stack"]), "site.json"), data)
    return data


def do_site_only(bp, brand):
    """Write site.json for a stack this runner already created (reads only the local state file; no Contentstack call)."""
    guards.check_stack_name(brand["stack"])
    key = read_state(brand["stack"]).get("api_key")
    if not key:
        sys.exit(f"no state for {brand['stack']}: it was not created by this runner")
    guards.check_api_key(key)
    write_site(bp, brand, key)
    print(f"wrote {os.path.relpath(os.path.join(run_dir(brand['stack']), 'site.json'), REPO)} (no tokens in it)")


def do_run(bp, brand, args, authtoken):
    stack = brand["stack"]
    guards.check_stack_name(stack)
    ref, bm = load_template(brand)
    master, others = bp["locales"][0], bp["locales"][1:]
    manifest = manifest_for(bm, master, others)
    fixtures = load_generated(stack, manifest)
    problems = check_all(bm, manifest, fixtures)
    if problems:
        sys.exit("generated content no longer validates:\n  - " + "\n  - ".join(problems[:10]))
    write = bool(args.run)
    if write:
        guards.check_confirm(stack, args.confirm_stack)
    org = Org(authtoken, seed_org())
    patch_engine(master)
    print(f"{'RUN (writes)' if write else 'DRY RUN'}: {stack} | master {master} | languages {', '.join(others) or 'none'} | template {ref} | {sum(len(v) for v in fixtures.values())} entries")
    existing = preflight(org, stack)
    state = read_state(stack)
    if existing:
        key = existing["api_key"]
        guards.check_api_key(key)
        if state.get("api_key") != key and write:
            sys.exit(f"{stack} already exists but was not created by this runner (no matching state file). Refused.")
        print(f"stack {stack}: exists, resuming")
    elif write:
        print(f"stack {stack}: create")
        try:
            res = org.call("POST", "/stacks", {"stack": {"name": stack, "description": f"Solution Builder run for {bp['input']['client']} (AI-generated sample content)", "master_locale": master}})
        except RuntimeError as e:
            sys.exit(f"{e}\n(stack creation is limited to one per minute: wait 65 seconds and re-run)")
        key = res["stack"]["api_key"]
        guards.check_api_key(key)
        save_state(stack, api_key=key, created_at=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"))
    else:
        print(f"stack {stack}: would be created (master {master})")
        print("\nDRY RUN: nothing was written. Re-run with --run --confirm-stack " + stack)
        return
    env = {"CONTENTSTACK_API_KEY": key, "CONTENTSTACK_AUTHTOKEN": authtoken, "CONTENTSTACK_REGION": "eu"}
    cma = seed.CMA(env, write=write)
    stack_info = (cma.call("GET", "/stacks") or {}).get("stack", {})
    if stack_info.get("name") != stack or (write and stack_info.get("master_locale") != master):
        sys.exit(f"STACK GUARD: credentials belong to {stack_info.get('name')!r} (master {stack_info.get('master_locale')!r}), expected {stack!r} ({master}). Nothing more was done.")
    print(f"stack guard: OK ({stack}, master {master})")
    print("locales"); seed.ensure_locales(cma, manifest)
    # If the organization hit its locale plan cap (error 133), restrict seeding/publish/site.json to locales actually present on the stack.
    active_locales_res = (cma.call("GET", "/locales") or {}).get("locales") or []
    if write and getattr(org, "token", None) and active_locales_res:
        active_codes = {l["code"] for l in active_locales_res if l.get("code")}
        skipped_locs = [c for c in bp["locales"] if c not in active_codes]
        if skipped_locs:
            print(f"  !! skipping locales blocked by org plan cap: {', '.join(skipped_locs)}")
            bp = {**bp, "locales": [c for c in bp["locales"] if c in active_codes]}
            manifest["locales"]["others"] = [c for c in manifest["locales"]["others"] if c in active_codes]
            for ct_entries in fixtures.values():
                for entry in ct_entries:
                    if isinstance(entry.get("locales"), dict):
                        entry["locales"] = {k: v for k, v in entry["locales"].items() if k in active_codes}
    print("environments"); preview_uid = ensure_environments(org, key, bp, brand, write)
    print("live preview"); ensure_live_preview(org, key, bp, brand, preview_uid, write)
    print("tokens"); ensure_tokens(org, key, stack, write)
    print("assets"); asset_uids = ensure_space_assets(org, cma, brand, ref, bp["locales"], write)
    attach_assets_to_fixtures(fixtures, asset_uids)
    print("taxonomies"); seed.ensure_taxonomies(cma, bm["taxonomies"])
    print("global fields"); drift = seed.ensure_schema_objects(cma, "global_fields", bm["gfs"], strict=True)
    print("content types"); drift.update(seed.ensure_schema_objects(cma, "content_types", bm["cts"], strict=True))
    print(f"schema drift: {len(drift)}")
    print("entries"); seed.seed_entries(cma, manifest, fixtures, "preview", publish=True, publish_intent=brand_support.publish_intent(fixtures), complete_locales=True)
    link_existing_entries_assets(cma, manifest, asset_uids, write)
    bulk_publish_assets_and_entries(org, key, master, bp["locales"], asset_uids, write)
    if write:
        ok = verify(cma, manifest, fixtures, key, read_creds(os.path.join(CRED, f"{stack}.env")).get("CONTENTSTACK_DELIVERY_TOKEN", ""))
        save_state(stack, completed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), verified=ok)
        write_site(bp, brand, key)
        print("\nDONE" + ("" if ok else " (read-back mismatch: see above)"))
    else:
        print("\nDRY RUN: nothing was written. Re-run with --run --confirm-stack " + stack)


def seed_org():
    return brand_support.org_uid()


def do_plan(bp, brand, args, authtoken):
    stack = brand["stack"]
    guards.check_stack_name(stack)
    ref, bm = load_template(brand)
    print(f"PLAN (read-only) for {bp['input']['client']}: brand {brand['name']} -> stack {stack}")
    print(f"  master {bp['locales'][0]}, other languages: {', '.join(bp['locales'][1:]) or 'none'} | model copied from the proven {ref} brand")
    print(f"  content: {brand['entries']} entries (the reference brand's volume) x {len(bp['locales'])} languages, written by {args.model}")
    phases = sorted({c['phase'] for c in bp['calls'] if c.get('brand') in (brand['name'], None)})
    print(f"  blueprint phases: {', '.join(phases)}")
    print("  executed by this version: 0 Preflight .. 10 Publish (stack, languages, environments, tokens, taxonomies, content model, entries, preview publish)")
    print("  not executed yet: 8 Assets, 11 Personalize, 12 Governance, 13 Hosting, 14 Agent OS")
    if authtoken:
        existing = preflight(Org(authtoken, seed_org()), stack)
        print(f"  stack {stack}: {'already exists' if existing else 'does not exist yet'}")
    gen = read_state(stack).get("generated_at")
    print(f"  generated content: {'yes, ' + gen if gen else 'not yet: run --generate'}")
    print("\nnext: --generate (spends gpt-6-luna tokens, writes nothing to Contentstack), then --run --confirm-stack " + stack)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--scenario", required=True, help="Solution Builder input JSON")
    ap.add_argument("--brand", help="brand name when the scenario has several (default: the first one)")
    ap.add_argument("--generate", action="store_true", help="write the content with gpt-6-luna (no Contentstack writes)")
    ap.add_argument("--run", action="store_true", help="create and seed on Contentstack (needs --confirm-stack)")
    ap.add_argument("--site-only", action="store_true", help="only (re)write contentstack/solution/runs/<stack>/site.json for a stack already created")
    ap.add_argument("--confirm-stack", help="the stack name, typed in full")
    ap.add_argument("--model", default=llm_mod.DEFAULT_MODEL)
    ap.add_argument("--max-tokens", type=int, default=120_000, help="hard cap on AI tokens for --generate")
    args = ap.parse_args()
    bp = load_blueprint(args.scenario)
    brands = [b for b in bp["brands"] if not args.brand or b["name"] == args.brand]
    if not brands:
        sys.exit(f"no brand {args.brand!r} in the scenario")
    brand = brands[0]
    if len(bp["brands"]) > 1 and not args.brand:
        print(f"note: the scenario has {len(bp['brands'])} brands; this run handles one at a time ({brand['name']}). Use --brand for the others.")
    authtoken = os.environ.get("CONTENTSTACK_AUTHTOKEN")
    if args.site_only:
        do_site_only(bp, brand)
    elif args.generate:
        do_generate(bp, brand, args)
    elif args.run or args.confirm_stack:
        if not authtoken:
            sys.exit("needs a Contentstack session: run through contentstack/provision/with-session.mjs")
        do_run(bp, brand, args, authtoken)
    else:
        do_plan(bp, brand, args, authtoken)


if __name__ == "__main__":
    main()
