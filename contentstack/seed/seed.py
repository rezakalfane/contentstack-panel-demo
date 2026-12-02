#!/usr/bin/env python3
"""Seed a Contentstack stack with the Launchpad EMEA model and content.

    python3 contentstack/seed/seed.py --offline        # validate model + fixtures, no network
    python3 contentstack/seed/seed.py                  # DRY RUN: read the stack, print what would change
    python3 contentstack/seed/seed.py --run            # write (non-destructive): missing locales, taxonomies,
                                                       # global fields, content types; missing entries EN/DE/FR; publish
    --mode validate | schema | content | all           # validate = read-only drift report (exit 2 on drift)
    --migrate-schema                                   # explicit: overwrite drifted schemas with the repo definition
    --update-content                                   # explicit: overwrite existing entries with the fixtures

Idempotent and non-destructive by default: objects are looked up by uid (model) or `slug` (entries); existing ones are\nleft unchanged unless --migrate-schema / --update-content is given.
Credentials come from the environment or a gitignored .env.local (never printed):
  CONTENTSTACK_API_KEY, CONTENTSTACK_MANAGEMENT_TOKEN, CONTENTSTACK_REGION (us|eu|au|azure-na|azure-eu|gcp-na|gcp-eu)
  or CONTENTSTACK_API_HOST, CONTENTSTACK_ENVIRONMENT (publish target), CONTENTSTACK_BRANCH (optional).
Stdlib only.
"""
import argparse
import copy
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import brand_support  # noqa: E402  (brand mode helpers, MB-1A.2)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # contentstack/
MODEL = os.path.join(ROOT, "model")
FIXTURES = os.path.join(ROOT, "fixtures")
HOSTS = {"us": "api.contentstack.io", "eu": "eu-api.contentstack.com", "au": "au-api.contentstack.com",
         "azure-na": "azure-na-api.contentstack.com", "azure-eu": "azure-eu-api.contentstack.com",
         "gcp-na": "gcp-na-api.contentstack.com", "gcp-eu": "gcp-eu-api.contentstack.com"}
LOCALE_NAMES = {"de-de": "German - Germany", "fr-fr": "French - France"}


# ---------------- shared merge semantics (same as site/lib/content/merge.ts) ----------------
def is_replace_list(lst):
    return any(not isinstance(x, dict) or "$ref" in x for x in lst)


def merge(base, over):
    if over is None:
        return copy.deepcopy(base)
    if isinstance(base, dict) and isinstance(over, dict):
        out = copy.deepcopy(base)
        for k, v in over.items():
            out[k] = merge(base.get(k), v)
        return out
    if isinstance(base, list) and isinstance(over, list):
        if is_replace_list(over):
            return copy.deepcopy(over)
        n = max(len(base), len(over))
        return [merge(base[i] if i < len(base) else None, over[i] if i < len(over) else None) for i in range(n)]
    return copy.deepcopy(over)


# ---------------- io ----------------
def load_json(*parts):
    with open(os.path.join(*parts), encoding="utf-8") as f:
        return json.load(f)


def load_env(path):
    env = dict(os.environ)
    candidates = [path] if path else [os.path.join(os.getcwd(), ".env.local"), os.path.join(ROOT, ".env.local"),
                                      os.path.join(os.path.dirname(ROOT), ".env.local")]
    for p in candidates:
        if p and os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line or line.startswith("#") or "=" not in line:
                        continue
                    k, v = line.split("=", 1)
                    env.setdefault(k.strip(), v.strip().strip('"').strip("'"))
            break
    return env


class CMA:
    def __init__(self, env, write):
        self.key = env.get("CONTENTSTACK_API_KEY")
        # A user session (authtoken) can manage locales, taxonomies and global fields; a management token
        # scoped to content types cannot (401/403, error 161). Prefer the session when it is provided.
        # Run through contentstack/provision/with-session.mjs so the session never touches disk.
        self.authtoken = env.get("CONTENTSTACK_AUTHTOKEN")
        self.token = env.get("CONTENTSTACK_MANAGEMENT_TOKEN")
        if not self.key or not (self.token or self.authtoken):
            sys.exit("Missing CONTENTSTACK_API_KEY and CONTENTSTACK_AUTHTOKEN or CONTENTSTACK_MANAGEMENT_TOKEN.")
        host = env.get("CONTENTSTACK_API_HOST") or HOSTS.get(env.get("CONTENTSTACK_REGION", "us"), HOSTS["us"])
        self.base = "https://" + host.replace("https://", "").rstrip("/").removesuffix("/v3") + "/v3"
        self.branch = env.get("CONTENTSTACK_BRANCH")
        self.write = write
        auth = "user session" if self.authtoken else "management token"
        print(f"stack host: {host} | branch: {self.branch or 'main'} | auth: {auth} | mode: {'RUN (writes)' if write else 'DRY RUN'}")

    def call(self, method, path, params=None, body=None):
        if method != "GET" and not self.write:
            print(f"  [dry-run] {method} {path}{' ?' + urllib.parse.urlencode(params) if params else ''}")
            return {}
        url = self.base + path + ("?" + urllib.parse.urlencode(params) if params else "")
        headers = {"api_key": self.key, "Content-Type": "application/json"}
        if self.authtoken:
            headers["authtoken"] = self.authtoken
        else:
            headers["authorization"] = self.token
        if self.branch:
            headers["branch"] = self.branch
        data = json.dumps(body).encode() if body is not None else None
        for attempt in range(4):
            req = urllib.request.Request(url, data=data, headers=headers, method=method)
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    return json.load(r)
            except urllib.error.HTTPError as e:
                try:
                    payload = json.load(e)
                except Exception:
                    payload = {}
                if e.code == 429 and attempt < 3:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                # "Not found" is 404 on some endpoints and 422 (e.g. error 118 for global fields) on others.
                if method == "GET" and (e.code == 404 or (e.code == 422 and "not found" in str(payload.get("error_message", "")).lower())):
                    return None
                msg = payload.get("error_message") or payload.get("message")
                raise RuntimeError(f"{method} {path} -> {e.code} {payload.get('error_code')} {msg} {json.dumps(payload.get('errors', ''))[:300]}")
        return {}


# ---------------- fixtures ----------------
def load_fixtures(manifest, fixtures_dir=None):
    return {ct: load_json(fixtures_dir or FIXTURES, f"{ct}.json") for ct in manifest["create_order"]}


def field_uids(schema):
    return {f["uid"]: f for f in schema}


def validate(manifest, cts, fixtures, taxonomies):
    problems = []
    keys = {(ct, e["key"]) for ct, entries in fixtures.items() for e in entries}
    terms = {(t, term["uid"]) for t, body in taxonomies.items() for term in body["terms"]}

    def walk(ct, value, path):
        if isinstance(value, dict):
            if "$ref" in value:
                rct, rkey = value["$ref"].split(":", 1)
                if (rct, rkey) not in keys:
                    problems.append(f"{ct}{path}: unresolved $ref {value['$ref']}")
            if "taxonomy_uid" in value and (value["taxonomy_uid"], value.get("term_uid")) not in terms:
                problems.append(f"{ct}{path}: unknown taxonomy term {value}")
            for k, v in value.items():
                walk(ct, v, f"{path}.{k}")
        elif isinstance(value, list):
            for i, v in enumerate(value):
                walk(ct, v, f"{path}[{i}]")

    for ct, entries in fixtures.items():
        schema = field_uids(cts[ct]["content_type"]["schema"])
        for e in entries:
            for k in e["fields"]:
                if k not in schema:
                    problems.append(f"{ct}:{e['key']}: field '{k}' not in model")
            if e["fields"].get("slug") != e["key"]:
                problems.append(f"{ct}:{e['key']}: slug must equal key")
            for loc in e.get("locales", {}):
                if loc not in manifest["locales"]["others"]:
                    problems.append(f"{ct}:{e['key']}: unknown locale {loc}")
            walk(ct, e, f":{e['key']}")
    if len(cts) > 100:
        problems.append(f"{len(cts)} content types exceeds the trial plan cap of 100")
    return problems


def resolve_refs(value, uid_map, schema_refs=None):
    """Replace {"$ref": "ct:key"} with CMA reference objects; single refs become one-item lists."""
    if isinstance(value, dict):
        if "$ref" in value:
            rct, rkey = value["$ref"].split(":", 1)
            return [{"uid": uid_map.get((rct, rkey), f"<{rct}:{rkey}>"), "_content_type_uid": rct}]
        return {k: resolve_refs(v, uid_map) for k, v in value.items()}
    if isinstance(value, list):
        out = []
        for v in value:
            r = resolve_refs(v, uid_map)
            if isinstance(v, dict) and "$ref" in v:
                out.extend(r)
            else:
                out.append(r)
        return out
    return value


# ---------------- steps ----------------
def ensure_locales(cma, manifest):
    master = manifest["locales"]["master"]
    existing = {l["code"] for l in (cma.call("GET", "/locales") or {}).get("locales", [])}
    for code in manifest["locales"]["others"]:
        if code in existing:
            print(f"  locale {code}: exists")
            continue
        print(f"  locale {code}: create (fallback {master})")
        try:
            cma.call("POST", "/locales", body={"locale": {"code": code, "name": LOCALE_NAMES.get(code, code), "fallback_locale": master}})
        except RuntimeError as e:
            print(f"  !! could not create {code}: {e}\n     (error 133 = the organization's locale cap; use an org/plan with 3+ locales)")


def ensure_taxonomies(cma, taxonomies, migrate=False):
    """Create missing taxonomies and add missing terms. Existing taxonomies and terms are never changed or removed
    (the taxonomy name/description is only rewritten with migrate=True)."""
    for uid, body in taxonomies.items():
        found = cma.call("GET", f"/taxonomies/{uid}")
        if found and found.get("taxonomy"):
            print(f"  taxonomy {uid}: exists")
            if migrate:
                cma.call("PUT", f"/taxonomies/{uid}", body={"taxonomy": body["taxonomy"]})
        else:
            print(f"  taxonomy {uid}: create")
            cma.call("POST", "/taxonomies", body={"taxonomy": body["taxonomy"]})
        existing = {t["uid"] for t in ((cma.call("GET", f"/taxonomies/{uid}/terms", params={"limit": 100}) or {}).get("terms", []))}
        for term in body["terms"]:
            if term["uid"] not in existing:
                cma.call("POST", f"/taxonomies/{uid}/terms", body={"term": term})
        print(f"    terms: {len(body['terms'])} ({len(body['terms']) - len(existing & {t['uid'] for t in body['terms']})} to add)")


STRICT_NAMES = ("non_localizable", "mandatory", "unique", "select_choices", "taxonomies")
BASE_NAMES = ("data_type", "multiple", "reference_to")


def _flatten(schema, prefix="", strict=False):
    """field path -> signature (data_type, multiple, reference targets, global field uid). Blocks and groups recurse.
    strict=True (brand mode) appends: localization flag, mandatory, unique, select choices and taxonomy references,
    at every depth. The default signature is unchanged, so Launchpad's validator behaves exactly as before."""
    out = {}
    for f in schema or []:
        path = f"{prefix}{f['uid']}"
        sig = (f.get("data_type"), bool(f.get("multiple")), tuple(sorted(f.get("reference_to") or [])) if isinstance(f.get("reference_to"), list) else f.get("reference_to"))
        if strict:
            sig += (bool(f.get("non_localizable")), bool(f.get("mandatory")), bool(f.get("unique")),
                    tuple(sorted(c["value"] for c in (f.get("enum") or {}).get("choices", []))) or None,
                    tuple(sorted(t["taxonomy_uid"] for t in f.get("taxonomies", []))) or None)
        out[path] = sig
        if f.get("data_type") in ("group", "global_field") and f.get("schema"):
            out.update(_flatten(f["schema"], path + ".", strict))
        for b in f.get("blocks") or []:
            out[f"{path}[{b['uid']}]"] = ("block",)
            out.update(_flatten(b.get("schema"), f"{path}[{b['uid']}].", strict))
    return out


def _describe_change(path, local_sig, remote_sig):
    names = BASE_NAMES + STRICT_NAMES
    parts = [f"{n}: repo {a!r} / stack {b!r}" for n, a, b in zip(names, local_sig, remote_sig) if a != b]
    return f"{path} ({'; '.join(parts)})" if parts else path


def schema_diff(remote_schema, local_schema, strict=False):
    """Compare a remote schema with the repo definition. Returns dict of lists (empty lists = no drift).
    strict=True also compares localization flags, mandatory, unique, select choices and taxonomy references (nested too);
    'changed' entries then say which property differs."""
    r, l = _flatten(remote_schema, strict=strict), _flatten(local_schema, strict=strict)
    changed = sorted(k for k in l if k in r and l[k] != r[k])
    return {
        "repo_only": sorted(k for k in l if k not in r),          # repo adds fields not yet in the stack
        "stack_only": sorted(k for k in r if k not in l),         # added in the stack (e.g. by an editor): preserved
        "changed": [_describe_change(k, l[k], r[k]) for k in changed] if strict else changed,
    }


def ensure_schema_objects(cma, kind, items, migrate=False, strict=False):
    """kind: global_fields | content_types; items: {uid: body}.
    Non-destructive by default: create missing objects; for existing ones report drift and leave them untouched.
    Only with migrate=True is the repo definition written over the stack's (PUT replaces the whole schema)."""
    single = "global_field" if kind == "global_fields" else "content_type"
    drift = {}
    for uid, body in items.items():
        found = cma.call("GET", f"/{kind}/{uid}")
        if found and found.get(single):
            d = schema_diff(found[single].get("schema"), body[single].get("schema"), strict=strict)
            if not any(d.values()):
                print(f"  {single} {uid}: exists, in sync")
                continue
            drift[uid] = d
            print(f"  {single} {uid}: exists, DRIFT")
            for k, v in d.items():
                if v:
                    print(f"      {k}: {', '.join(v[:8])}{' …' if len(v) > 8 else ''}")
            if migrate:
                if d["stack_only"]:
                    print(f"      !! migration would REMOVE stack-only fields: {', '.join(d['stack_only'])}")
                print(f"  {single} {uid}: migrate (PUT repo definition)")
                cma.call("PUT", f"/{kind}/{uid}", body=body)
            else:
                print(f"      left unchanged (re-run with --migrate-schema to apply the repo definition)")
        else:
            print(f"  {single} {uid}: create")
            cma.call("POST", f"/{kind}", body=body)
    return drift


def find_entry(cma, ct, slug):
    q = json.dumps({"slug": slug})
    res = cma.call("GET", f"/content_types/{ct}/entries", params={"query": q, "locale": "en-us", "limit": 1}) or {}
    entries = res.get("entries") or []
    return entries[0]["uid"] if entries else None


def seed_entries(cma, manifest, fixtures, environment, publish, update_existing=False, publish_intent=None, complete_locales=False):
    """Create missing entries (+ their localizations) and publish only what this run wrote.
    Existing entries are left untouched by default, so editorial changes made in Contentstack survive a rerun;
    update_existing=True (--update-content) overwrites them with the fixtures.
    publish_intent (brand mode): {(content_type, key): environment}; only entries listed there are ever published.
    complete_locales (brand mode): an existing entry that lacks a localized version (an interrupted earlier run) gets only
    the missing locale versions, additively; existing content is never touched and only those versions are published."""
    uid_map = {}
    written = {}  # (ct, key) -> locales this run wrote, the only versions it may publish
    master = manifest["locales"]["master"]
    for ct in manifest["create_order"]:
        for e in fixtures[ct]:
            uid = find_entry(cma, ct, e["key"])
            body = {"entry": resolve_refs(e["fields"], uid_map)}
            if uid and not update_existing:
                uid_map[(ct, e["key"])] = uid
                todo = []
                if complete_locales and e.get("locales"):
                    have = {l["code"] for l in ((cma.call("GET", f"/content_types/{ct}/entries/{uid}/locales") or {}).get("locales") or []) if l.get("localized")}
                    todo = [loc for loc in e["locales"] if loc not in have]
                if not todo:
                    print(f"  {ct}:{e['key']}: exists, unchanged")
                    continue
                print(f"  {ct}:{e['key']}: exists, adding missing locale version(s) {todo}")
                for loc in todo:
                    localized = resolve_refs(merge(e["fields"], e["locales"][loc]), uid_map)
                    print(f"    localize {loc} (missing)")
                    cma.call("PUT", f"/content_types/{ct}/entries/{uid}", params={"locale": loc}, body={"entry": localized})
                written[(ct, e["key"])] = todo
                continue
            if uid:
                print(f"  {ct}:{e['key']}: update ({master})")
                cma.call("PUT", f"/content_types/{ct}/entries/{uid}", params={"locale": master}, body=body)
            else:
                print(f"  {ct}:{e['key']}: create ({master})")
                res = cma.call("POST", f"/content_types/{ct}/entries", params={"locale": master}, body=body)
                uid = (res.get("entry") or {}).get("uid") or f"<new {ct}:{e['key']}>"
            uid_map[(ct, e["key"])] = uid
            written[(ct, e["key"])] = [master] + list(e.get("locales", {}))
            for loc, over in e.get("locales", {}).items():
                localized = resolve_refs(merge(e["fields"], over), uid_map)
                print(f"    localize {loc}")
                cma.call("PUT", f"/content_types/{ct}/entries/{uid}", params={"locale": loc}, body={"entry": localized})
            if e.get("variants"):
                print(f"    variants {list(e['variants'])}: not seeded (create in Personalize, see contentstack/README.md)")
    if publish:
        # Publish the master version, then each localized version in its own locale. Publishing the master
        # into other locales does NOT publish their localized content (verified 2026-11-18: FR/DE served en-us).
        # Unlocalized locales are left to the Delivery API's include_fallback.
        print(f"publish to '{environment}': master {master} + localized versions")
        for (ct, key), uid in uid_map.items():
            if (ct, key) not in written:
                continue  # never publish entries this run did not write (could publish an editor's draft)
            if publish_intent is not None and publish_intent.get((ct, key)) != environment:
                print(f"  {ct}:{key}: no publish intent for '{environment}', left unpublished")
                continue
            for loc in written[(ct, key)]:
                cma.call("POST", f"/content_types/{ct}/entries/{uid}/publish", params={"locale": loc},
                         body={"entry": {"environments": [environment], "locales": [loc]}, "locale": loc})
    return uid_map


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--run", action="store_true", help="actually write to the stack (default is a dry run)")
    ap.add_argument("--offline", action="store_true", help="validate model and fixtures only, no network")
    ap.add_argument("--env-file", help="path to an env file (default: .env.local in cwd, contentstack/ or repo root)")
    ap.add_argument("--brand", choices=brand_support.BRANDS,
                    help="brand mode (MB-1A.2): model and fixtures from contentstack/brands/<brand>/, stack identity guard, "
                         "additive only, preview-only publishing. Without it the script targets Launchpad exactly as before")
    ap.add_argument("--confirm-stack", help="brand mode: required with --run, must equal '<brand>-experience'")
    ap.add_argument("--publish-preview", action="store_true",
                    help="brand mode: publish entries whose fixture says publish=preview (default: nothing is published)")
    ap.add_argument("--mode", choices=["all", "validate", "schema", "content", "locales"], default="all",
                    help="validate: offline checks + schema drift report (read-only); schema: create missing locales/"
                         "taxonomies/global fields/content types; content: entries only; all: schema then content; "
                         "locales: brand mode only, add missing locales (explicit, additive)")
    ap.add_argument("--migrate-schema", action="store_true",
                    help="explicitly authorize overwriting drifted content types/global fields with the repo definition")
    ap.add_argument("--update-content", action="store_true", help="overwrite existing entries with the fixtures")
    ap.add_argument("--no-publish", action="store_true")
    ap.add_argument("--skip-model", action="store_true", help="alias for --mode content")
    args = ap.parse_args()

    brand = args.brand
    if brand:
        errors = brand_support.check_flags(args)
        if errors:
            sys.exit("brand mode: " + "; ".join(errors))
        bm = brand_support.load_brand(brand)
        manifest, cts, gfs, taxonomies, fixtures = (bm[k] for k in ("manifest", "cts", "gfs", "taxonomies", "fixtures"))
    else:
        if args.mode == "locales" or args.confirm_stack or args.publish_preview:
            sys.exit("--mode locales, --confirm-stack and --publish-preview are brand-mode options (use --brand)")
        manifest = load_json(MODEL, "manifest.json")
        cts = {ct: load_json(MODEL, "content_types", f"{ct}.json") for ct in manifest["create_order"]}
        gfs = {g: load_json(MODEL, "global_fields", f"{g}.json") for g in manifest["global_fields"]}
        taxonomies = {t: load_json(MODEL, "taxonomies", f"{t}.json") for t in manifest["taxonomies"]}
        fixtures = load_fixtures(manifest)

    problems = validate(manifest, cts, fixtures, taxonomies)
    loc_stats = None
    if brand:
        problems += brand_support.validate_nested(cts, gfs, fixtures)
        lp, loc_stats = brand_support.validate_localization(cts, gfs, fixtures, manifest)
        problems += lp + brand_support.validate_intent(fixtures)
    n_entries = sum(len(v) for v in fixtures.values())
    print(f"model: {len(cts)} content types, {len(gfs)} global fields, {len(taxonomies)} taxonomies | fixtures: {n_entries} entries")
    if problems:
        print("validation problems:")
        for p in problems:
            print("  -", p)
        sys.exit(1)
    print("validation: OK")
    if loc_stats is not None:
        print(f"brand {brand}: translatable strings per type {json.dumps(loc_stats)}")
    if args.offline:
        return

    mode = "content" if args.skip_model else args.mode
    if mode == "validate" and (args.run or args.migrate_schema):
        sys.exit("--mode validate is read-only; drop --run / --migrate-schema.")
    env = load_env(args.env_file)
    if brand:
        if not env.get("CONTENTSTACK_API_HOST"):
            env["CONTENTSTACK_REGION"] = env.get("CONTENTSTACK_REGION") or brand_support.region()  # stacks.json: eu
        env["CONTENTSTACK_API_KEY"] = brand_support.resolve_api_key(env, brand)
        environment = brand_support.forced_environment(env)
    else:
        environment = env.get("CONTENTSTACK_ENVIRONMENT", "preview")
    cma = CMA(env, write=args.run and mode != "validate")
    if brand:
        brand_support.guard_stack(cma, brand)  # before anything else, dry runs included
        if mode in ("all", "content"):
            # refuse BEFORE any schema write: entries that localize a locale the stack lacks must not be half-provisioned
            have = brand_support.stack_locales(cma)
            missing = [l for l in brand_support.locales_used(fixtures) if l not in have]
            if missing:
                sys.exit(f"fixtures localize {', '.join(missing)} but the stack lacks it: run --mode locales first (nothing was written)")
    drift = {}
    if mode == "locales":
        print("locales (additive, explicit)"); ensure_locales(cma, manifest)
        if not args.run:
            print("\nDRY RUN: nothing was written. Re-run with --run --confirm-stack to apply.")
        return
    if mode in ("all", "schema", "validate"):
        print("locales")
        if brand:
            brand_support.report_locales(cma, manifest)
        else:
            ensure_locales(cma, manifest)
        print("taxonomies"); ensure_taxonomies(cma, taxonomies, migrate=args.migrate_schema)
        print("global fields"); drift.update(ensure_schema_objects(cma, "global_fields", gfs, migrate=args.migrate_schema, strict=bool(brand)))
        print("content types"); drift.update(ensure_schema_objects(cma, "content_types", cts, migrate=args.migrate_schema, strict=bool(brand)))
        print(f"schema drift: {len(drift)} object(s){' ' + ', '.join(drift) if drift else ''}")
    if mode in ("all", "content"):
        if brand:
            print("entries"); seed_entries(cma, manifest, fixtures, environment, publish=args.publish_preview,
                                           publish_intent=brand_support.publish_intent(fixtures), complete_locales=True)
        else:
            print("entries"); seed_entries(cma, manifest, fixtures, environment, publish=not args.no_publish,
                                           update_existing=args.update_content)
    if mode == "validate":
        print("\nVALIDATE: read-only; nothing was written.")
        sys.exit(2 if drift else 0)
    if not args.run:
        print("\nDRY RUN: nothing was written. Re-run with --run to apply.")


if __name__ == "__main__":
    main()
