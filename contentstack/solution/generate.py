"""Content generation for the real run: model rewrites the text leaves of a reference brand's fixtures (see rewrite.py)."""
import rewrite as rw

LANGUAGE = {"en": "English", "fr": "French", "it": "Italian", "de": "German", "es": "Spanish", "nl": "Dutch", "pt": "Portuguese",
            "sv": "Swedish", "pl": "Polish", "ar": "Arabic", "ja": "Japanese", "da": "Danish", "nb": "Norwegian", "fi": "Finnish",
            "zh": "Chinese", "ko": "Korean", "tr": "Turkish", "cs": "Czech", "ru": "Russian", "el": "Greek"}


def language(code):
    return LANGUAGE.get(code.split("-")[0], code)


MASTER_SCHEMA = {"type": "object", "additionalProperties": False, "required": ["items", "prices"], "properties": {
    "items": {"type": "array", "items": {"type": "object", "additionalProperties": False, "required": ["id", "text"], "properties": {"id": {"type": "string"}, "text": {"type": "string"}}}},
    "prices": {"type": "array", "items": {"type": "object", "additionalProperties": False, "required": ["id", "value"], "properties": {"id": {"type": "string"}, "value": {"type": "integer"}}}}}}
TRANSLATE_SCHEMA = {"type": "object", "additionalProperties": False, "required": ["items"], "properties": {"items": MASTER_SCHEMA["properties"]["items"]}}


def where(it):
    return f"{it['ct']} #{it['idx'] + 1} / " + ".".join(str(p) for p in it["path"])


def _check_items(asked, got, label):
    ids = [x["id"] for x in got]
    if sorted(ids) != sorted(a["id"] for a in asked) or len(set(ids)) != len(ids):
        missing = sorted(set(a["id"] for a in asked) - set(ids))[:5]
        raise RuntimeError(f"{label}: the answer does not cover every id exactly once (missing {missing})")
    by = {x["id"]: x["text"].strip() for x in got}
    for a in asked:
        t = by[a["id"]]
        if not t:
            by[a["id"]] = a["text"]
            continue
        limit = max(120, 6 * len(a["text"]))
        if len(t) > limit:
            cut = t[:limit].rsplit(" ", 1)[0].rstrip(" ,;:-")
            by[a["id"]] = cut or t[:limit]
    return by


def rewrite_master(llm, template, brief, allowed=None):
    """brief: client, brand, industry, voice, master_locale. Returns fixtures (master language, no localized overrides yet)."""
    texts, numbers = rw.master_items(template, allowed)
    title_id = {(i["ct"], i["idx"]): i["id"] for i in texts if i["path"] == ("title",)}
    system = (
        f"You write SAMPLE website copy for a fictional {brief['industry']} brand called {brief['brand']} (client: {brief['client']}), in {language(brief['master_locale'])}. "
        f"You receive text slots taken from a template site: id, where it appears, and the template text. Return a replacement for EVERY id. "
        f"Voice: {brief['voice']} "
        "Rules: product, collection and story names must be new, specific and distinct from the template; keep each replacement close to the template's length and role "
        "(a headline stays a headline, a button label stays 1 to 3 words, shipping, returns and legal lines stay generic); keep line breaks (\\n) where the template has them; "
        "keep currency symbols and formats; no real brands, people, certifications, awards or statistics; never mention AI. "
        "Also return a whole-number EUR price for every price id, plausible for the product whose title slot is given."
    )
    user = {"items": [{"id": i["id"], "where": where(i), "text": i["text"]} for i in texts],
            "prices": [{"id": n["id"], "product_title_slot": title_id.get((n["ct"], n["idx"])), "template_price": n["value"]} for n in numbers]}
    import json
    out = llm.ask(system, json.dumps(user, ensure_ascii=False), MASTER_SCHEMA, "master_copy", 16000)
    new_text = _check_items(texts, out["items"], "master copy")
    prices = {p["id"]: p["value"] for p in out["prices"]}
    if sorted(prices) != sorted(n["id"] for n in numbers) or any(not (5 <= v <= 5000) for v in prices.values()):
        raise RuntimeError("master copy: prices missing or outside 5 to 5000")
    fx = rw.apply_master(template, texts, numbers, new_text, prices)
    fx, mapping = rw.remap_keys(fx)
    return rw.site_identity(fx, brief["brand"]), mapping


def translate(llm, template, master, ref_locale, code, brief, allowed=None):
    import json
    items = rw.locale_items(template, master, ref_locale, allowed)
    system = (
        f"Translate website copy from {language(brief['master_locale'])} into {language(code)} for the brand {brief['brand']}. Return a translation for EVERY id. "
        "Keep the meaning, tone, rough length and line breaks (\\n); keep currency symbols and numbers; keep the brand name as is; natural wording a native reader expects, not literal."
    )
    user = {"items": [{"id": i["id"], "where": where(i), "text": i["text"]} for i in items]}
    out = llm.ask(system, json.dumps(user, ensure_ascii=False), TRANSLATE_SCHEMA, f"translate_{code.replace('-', '_')}", 12000)
    return _check_items(items, out["items"], f"translation {code}")


def generate(llm, template, brief, others, ref_locale="fr-fr", allowed=None):
    master, mapping = rewrite_master(llm, template, brief, allowed)
    per_locale = {code: translate(llm, template, master, ref_locale, code, brief, allowed) for code in others}
    return rw.build_overrides(template, master, ref_locale, per_locale, allowed), mapping
