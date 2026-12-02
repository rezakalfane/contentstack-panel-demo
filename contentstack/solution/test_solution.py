"""Offline tests for the Solution Builder real run: guards, rewrite and generation validated by the seed engine itself. No network."""
import copy
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "seed"))
import brand_support  # noqa: E402
import generate  # noqa: E402
import guards  # noqa: E402
import llm as llm_mod  # noqa: E402
import rewrite as rw  # noqa: E402
import seed  # noqa: E402

BRIEF = {"client": "Aurelle Fashion Group", "brand": "Aurelle", "industry": "fashion, luxury and lifestyle", "voice": "Refined and editorial.", "master_locale": "en-us"}
OTHERS = ["fr-fr", "it-it"]


class FakePost:
    """Stands in for the Responses API: answers whatever ids it is asked, deterministically."""
    def __init__(self, fail_after=None):
        self.bodies, self.fail_after = [], fail_after

    def __call__(self, body):
        self.bodies.append(body)
        user = json.loads(body["input"][1]["content"])
        name = body["text"]["format"]["name"]
        if name == "master_copy":
            items = [{"id": i["id"], "text": f"Aurelle {i['where'].split(' / ')[0]} {n}" if i["where"].endswith("title") else f"Aurelle copy {n}"} for n, i in enumerate(user["items"])]
            out = {"items": items, "prices": [{"id": p["id"], "value": 120 + n} for n, p in enumerate(user["prices"])]}
        else:
            code = name.split("_", 1)[1].replace("_", "-")
            out = {"items": [{"id": i["id"], "text": f"[{code}] {i['text']}"} for i in user["items"]]}
        return {"status": "completed", "usage": {"total_tokens": 1000}, "output": [{"content": [{"type": "output_text", "text": json.dumps(out)}]}]}


def check_all(bm, manifest, fixtures):
    """The seed engine's own validators. Two brand-specific rules of validate_localization (master en-us; languages exactly fr and de)
    do not apply to a new client and are dropped; every generic rule stays."""
    problems = seed.validate(manifest, bm["cts"], fixtures, bm["taxonomies"])
    problems += brand_support.validate_nested(bm["cts"], bm["gfs"], fixtures)
    lp, stats = brand_support.validate_localization(bm["cts"], bm["gfs"], fixtures, manifest)
    problems += [p for p in lp if not p.startswith(("master locale must be", "expected locales fr-fr and de-de"))]
    return problems + brand_support.validate_intent(fixtures)


def template():
    bm = brand_support.load_brand("maison")
    manifest = copy.deepcopy(bm["manifest"])
    manifest["locales"] = {"master": "en-us", "others": OTHERS}
    return bm, manifest


class Guards(unittest.TestCase):
    def test_names(self):
        for bad in ["summit-experience", "maison-experience", "volt-experience", "partner-experience-lab", "aurelle", "sb-", "SB-x", "sb-a b", "sb-" + "x" * 60]:
            with self.assertRaises(SystemExit, msg=bad):
                guards.check_stack_name(bad)
        self.assertEqual(guards.check_stack_name("sb-aurelle"), "sb-aurelle")
        self.assertEqual(guards.check_stack_name("sb-atelier-nord"), "sb-atelier-nord")

    def test_keys_and_confirm(self):
        old_keys = guards.PROTECTED_KEYS
        guards.PROTECTED_KEYS = frozenset({"blt_protected_test_key"})
        try:
            for k in guards.PROTECTED_KEYS:
                with self.assertRaises(SystemExit):
                    guards.check_api_key(k)
            guards.check_api_key("bltsomethingelse")
        finally:
            guards.PROTECTED_KEYS = old_keys
        with self.assertRaises(SystemExit):
            guards.check_confirm("sb-aurelle", "sb-other")
        guards.check_confirm("sb-aurelle", "sb-aurelle")

    def test_protected_set_matches_stacks_json(self):
        with open(os.path.join(os.path.dirname(HERE), "provision", "stacks.json")) as f:
            cfg = json.load(f)
        self.assertEqual({s["name"] for s in cfg["stacks"]}, set(guards.PROTECTED_NAMES))


class Rewrite(unittest.TestCase):
    def test_leaves_skip_structure(self):
        bm, _ = template()
        texts, numbers = rw.master_items(bm["fixtures"], rw.schema_text_uids(bm["cts"], bm["gfs"]))
        paths = {i["path"][-1] for i in texts if isinstance(i["path"][-1], str)}
        for skipped in ("slug", "href", "licence", "credit", "$ref", "price_currency", "term_uid"):
            self.assertNotIn(skipped, paths)
        self.assertEqual(len(numbers), 5)
        self.assertTrue(all(n["path"] == ("price_amount",) for n in numbers))

    def test_remap_keys_rewrites_every_ref(self):
        bm, _ = template()
        fx = copy.deepcopy(bm["fixtures"])
        for n, e in enumerate(fx["product"]):
            e["fields"]["title"] = f"New Product {n} é"
        out, mapping = rw.remap_keys(fx)
        keys = {(ct, e["key"]) for ct in rw.CT_ORDER for e in out[ct]}
        refs = []

        def collect(v):
            if isinstance(v, dict):
                for k, x in v.items():
                    refs.append(x) if k == "$ref" else collect(x)
            elif isinstance(v, list):
                [collect(x) for x in v]
        for ct in rw.CT_ORDER:
            for e in out[ct]:
                collect(e["fields"])
        self.assertTrue(refs)
        for r in refs:
            ct, _, key = r.partition(":")
            self.assertIn((ct, key), keys, r)
        self.assertEqual(out["product"][0]["key"], "new-product-0-e")
        self.assertEqual(out["product"][0]["fields"]["slug"], "new-product-0-e")


class Generate(unittest.TestCase):
    def test_rewritten_fixtures_pass_the_engines_own_validation(self):
        bm, manifest = template()
        fake = FakePost()
        llm = llm_mod.Llm("k", cap=50_000, post=fake)
        allowed = rw.schema_text_uids(bm["cts"], bm["gfs"])
        fixtures, mapping = generate.generate(llm, bm["fixtures"], BRIEF, OTHERS, allowed=allowed)
        self.assertEqual(llm.calls, 3)  # master + one translation per other language
        self.assertEqual(check_all(bm, manifest, fixtures), [])
        # structure is the template's: same entry counts, only the requested locales, publish intent kept
        for ct in rw.CT_ORDER:
            self.assertEqual(len(fixtures[ct]), len(bm["fixtures"][ct]))
            for e in fixtures[ct]:
                self.assertEqual(sorted(e["locales"]), sorted(OTHERS))
                self.assertEqual(e["publish"], "preview")
        self.assertTrue(fixtures["page"][0]["locales"]["it-it"]["components"][0]["hero"]["headline"].startswith("[it-it]"))
        self.assertEqual(fixtures["page"][0]["fields"]["editorial_metadata"]["origin"], "agent")
        self.assertEqual(fixtures["site_settings"][0]["fields"]["brand_name"], "Aurelle")
        self.assertTrue(all(v >= 120 for v in [e["fields"]["price_amount"] for e in fixtures["product"]]))

    def test_incomplete_answers_are_refused(self):
        bm, _ = template()

        class Short(FakePost):
            def __call__(self, body):
                r = super().__call__(body)
                out = json.loads(r["output"][0]["content"][0]["text"])
                out["items"] = out["items"][:-1]
                r["output"][0]["content"][0]["text"] = json.dumps(out)
                return r
        with self.assertRaises(RuntimeError):
            generate.generate(llm_mod.Llm("k", post=Short()), bm["fixtures"], BRIEF, OTHERS, allowed=rw.schema_text_uids(bm["cts"], bm["gfs"]))

    def test_token_cap_stops_before_the_next_call(self):
        bm, _ = template()
        llm = llm_mod.Llm("k", cap=1500, post=FakePost())  # 1000 per call: the third call must be refused
        with self.assertRaises(SystemExit):
            generate.generate(llm, bm["fixtures"], BRIEF, OTHERS, allowed=rw.schema_text_uids(bm["cts"], bm["gfs"]))
        self.assertEqual(llm.calls, 2)

    def test_prompts_do_not_leak_the_key_and_ask_for_low_effort(self):
        bm, _ = template()
        fake = FakePost()
        generate.generate(llm_mod.Llm("sk-secret", post=fake), bm["fixtures"], BRIEF, OTHERS, allowed=rw.schema_text_uids(bm["cts"], bm["gfs"]))
        for b in fake.bodies:
            self.assertEqual(b["reasoning"]["effort"], "low")
            self.assertNotIn("sk-secret", json.dumps(b))
            self.assertTrue(b["text"]["format"]["strict"])


if __name__ == "__main__":
    unittest.main()


class SelectsAreNeverRewritten(unittest.TestCase):
    def test_select_fields_keep_their_template_values(self):
        bm, _ = template()
        allowed = rw.schema_text_uids(bm["cts"], bm["gfs"])
        for uid in ("garment_type", "default_currency", "icon", "style", "licence", "kind", "origin", "brand_check", "price_currency"):
            self.assertNotIn(uid, allowed, uid)
        for uid in ("title", "headline", "tagline", "kicker", "summary", "alt"):
            self.assertIn(uid, allowed, uid)
        fx, _ = generate.generate(llm_mod.Llm("k", post=FakePost()), bm["fixtures"], BRIEF, OTHERS, allowed=allowed)
        self.assertEqual([e["fields"]["brand_attributes"]["garment_type"] for e in fx["product"]], [e["fields"]["brand_attributes"]["garment_type"] for e in bm["fixtures"]["product"]])
        self.assertEqual(fx["site_settings"][0]["fields"]["default_currency"], bm["fixtures"]["site_settings"][0]["fields"]["default_currency"])
