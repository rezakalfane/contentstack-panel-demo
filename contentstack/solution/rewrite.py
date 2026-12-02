"""Turn a proven reference brand's fixtures into a new brand's fixtures by rewriting TEXT ONLY.

The structure (field names, list lengths, references, taxonomy ids, numbers other than prices) is never produced by a model: it comes
from the reference brand's fixtures, which already passed the strict seed validation. A model supplies replacement strings (and
translations) for the text leaves; everything is checked against the template afterwards. Pure functions, no network.
"""
import copy
import re
import unicodedata

CT_ORDER = ("product", "collection", "story", "campaign", "site_settings", "page")
KEYED = ("product", "collection", "story", "campaign")  # entries whose key and slug follow their title
SKIP_KEYS = frozenset({"slug", "url", "href", "licence", "credit", "icon", "glyph", "style", "price_currency", "taxonomy_uid", "term_uid", "$ref", "kind", "visual", "layout", "type"})
PRICE_KEY = "price_amount"
EDITORIAL = {"origin": "agent", "brief_ref": "Solution Builder real run (gpt-6-luna)", "brand_check": "not_checked",
             "brand_check_notes": "AI-generated sample copy: review before any real use."}
NO_IMAGE_CREDIT = "Placeholder: no image uploaded yet"


def walk(obj, path=()):
    """Every string and number leaf as (path, value)."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield from walk(v, path + (k,))
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            yield from walk(v, path + (i,))
    elif isinstance(obj, (str, int, float)) and not isinstance(obj, bool):
        yield path, obj


def get_at(obj, path):
    for p in path:
        obj = obj[p]
    return obj


def set_at(obj, path, value):
    for p in path[:-1]:
        obj = obj[p]
    obj[path[-1]] = value


def schema_text_uids(cts, gfs):
    """Field uids that are plain text with no fixed choices, from the real schemas. A text slot may only be rewritten when its field is
    one of these: selects (garment_type, default_currency, icon, style, ...) must keep a value from their choices."""
    allowed, blocked = set(), set()

    def scan(schema):
        for f in schema:
            plain = f.get("data_type") == "text" and not (f.get("enum") or {}).get("choices")
            (allowed if plain else blocked).add(f["uid"])
            if f.get("schema"):
                scan(f["schema"])
            for b in f.get("blocks") or []:
                scan(b.get("schema", []))
    for body in list(cts.values()) + list(gfs.values()):
        d = body.get("content_type") or body.get("global_field") or body
        scan(d["schema"])
    return allowed - blocked


def field_uid(path):
    """The schema field a leaf belongs to: the nearest string key (list indexes do not name a field)."""
    return next((p for p in reversed(path) if isinstance(p, str)), "")


def is_text(path, value, allowed=None):
    if not isinstance(value, str) or not value.strip():
        return False
    last = path[-1] if path else ""
    if isinstance(last, str) and last in SKIP_KEYS:
        return False
    if value.startswith(("#", "/", "http")) or re.fullmatch(r"[^\w]+", value):
        return False
    if allowed is not None and field_uid(path) not in allowed:
        return False
    return True


def slugify(text, limit=48):
    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:limit].strip("-")
    return s or "item"


def master_items(fixtures, allowed=None):
    """Text leaves to rewrite, with ids t0, t1, ... and the price leaves as numbers n0, n1, ..."""
    texts, numbers = [], []
    for ct in CT_ORDER:
        for i, e in enumerate(fixtures[ct]):
            for path, v in walk(e["fields"]):
                if is_text(path, v, allowed):
                    texts.append({"id": f"t{len(texts)}", "ct": ct, "idx": i, "path": path, "text": v})
                elif path and path[-1] == PRICE_KEY and isinstance(v, (int, float)):
                    numbers.append({"id": f"n{len(numbers)}", "ct": ct, "idx": i, "path": path, "value": v})
    return texts, numbers


def apply_master(template, texts, numbers, new_text, new_value):
    """New fixtures with the rewritten texts and prices. new_text/new_value map id -> replacement."""
    out = copy.deepcopy(template)
    for it in texts:
        set_at(out[it["ct"]][it["idx"]]["fields"], it["path"], new_text[it["id"]])
    for it in numbers:
        set_at(out[it["ct"]][it["idx"]]["fields"], it["path"], int(new_value[it["id"]]))
    return out


def remap_keys(fixtures):
    """key and slug follow the new title; every {"$ref": "ct:old"} is rewritten. Returns (fixtures, mapping)."""
    out = copy.deepcopy(fixtures)
    mapping = {}
    for ct in KEYED:
        used = set()
        for e in out[ct]:
            base = slugify(e["fields"]["title"])
            new, n = base, 2
            while new in used:
                new, n = f"{base}-{n}", n + 1
            used.add(new)
            mapping[(ct, e["key"])] = new
            e["key"] = new
            e["fields"]["slug"] = new

    def fix(v):
        if isinstance(v, dict):
            for k, x in v.items():
                if k == "$ref" and isinstance(x, str):
                    ct, _, key = x.partition(":")
                    v[k] = f"{ct}:{mapping.get((ct, key), key)}"
                else:
                    fix(x)
        elif isinstance(v, list):
            for x in v:
                fix(x)
    for ct in CT_ORDER:
        for e in out[ct]:
            fix(e["fields"])
    return out, mapping


def site_identity(fixtures, brand_name):
    """Brand name goes in the settings, and generated entries are labelled as such. Images stay placeholders."""
    for e in fixtures["site_settings"]:
        e["fields"]["title"] = brand_name
        e["fields"]["brand_name"] = brand_name
    for ct in ("story", "campaign", "page"):
        for e in fixtures[ct]:
            e["fields"]["editorial_metadata"] = dict(EDITORIAL)
    for ct in CT_ORDER:
        for e in fixtures[ct]:
            for path, v in walk(e["fields"]):
                if path and path[-1] == "credit" and isinstance(v, str):
                    set_at(e["fields"], path, NO_IMAGE_CREDIT)
    return fixtures


def locale_items(template, master, ref_locale, allowed=None):
    """Leaves of the template's localized overrides, with the NEW master text at the same path, to translate."""
    items = []
    for ct in CT_ORDER:
        for i, e in enumerate(template[ct]):
            ov = e.get("locales", {}).get(ref_locale, {})
            for path, v in walk(ov):
                if is_text(path, v, allowed):
                    items.append({"id": f"l{len(items)}", "ct": ct, "idx": i, "path": path, "text": get_at(master[ct][i]["fields"], path)})
    return items


def build_overrides(template, master, ref_locale, per_locale, allowed=None):
    """per_locale: {locale_code: {id: translated text}} (ids from locale_items). Returns fixtures with only those locales."""
    out = copy.deepcopy(master)
    items = locale_items(template, master, ref_locale, allowed)
    for ct in CT_ORDER:
        for i, e in enumerate(out[ct]):
            e["locales"] = {}
    for code, tr in per_locale.items():
        for ct in CT_ORDER:
            for i, e in enumerate(out[ct]):
                ov = copy.deepcopy(template[ct][i].get("locales", {}).get(ref_locale, {}))
                for path, v in walk(ov):
                    if not is_text(path, v, allowed):
                        set_at(ov, path, get_at(master[ct][i]["fields"], path))  # urls, hrefs, styles: same as the master
                for it in items:
                    if it["ct"] == ct and it["idx"] == i:
                        set_at(ov, it["path"], tr[it["id"]])
                e["locales"][code] = ov
    return out
