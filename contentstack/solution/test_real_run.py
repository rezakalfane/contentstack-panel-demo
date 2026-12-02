"""Offline tests for the real run's orchestration against a fake Contentstack: confirmation, guards, dry run, call counts, resume."""
import argparse
import contextlib
import io
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "seed"))
import generate  # noqa: E402
import guards  # noqa: E402
import llm as llm_mod  # noqa: E402
import real_run as rr  # noqa: E402
import rewrite as rw  # noqa: E402
from test_solution import BRIEF, FakePost  # noqa: E402

BP = {"input": {"client": "Aurelle Fashion Group"}, "locales": ["en-us", "fr-fr", "it-it"], "errors": []}
BRAND = {"name": "Aurelle", "slug": "aurelle", "stack": "sb-aurelle", "industry": "fashion", "status": "proven", "reference": "maison", "entries": {}}


class Calls:
    """One shared log so the tests can see every request, in order, whichever fake made it."""
    def __init__(self):
        self.log = []


class FakeOrg:
    calls = None
    existing = None  # a stack dict the preflight finds, or None
    tokens = []
    omit_value = False

    def __init__(self, token, org):
        self.org = org

    def call(self, method, path, body=None, api_key=None):
        self.calls.log.append(("org", method, path, api_key))
        if method == "GET" and path.startswith("/organizations/"):
            return {"stacks": [self.existing] if self.existing else []}
        if method == "POST" and path == "/stacks":
            return {"stack": {"api_key": "bltnewstackkey", "name": body["stack"]["name"], "master_locale": body["stack"]["master_locale"]}}
        if method == "GET" and path == "/environments":
            return {"environments": []}
        if method == "GET" and path == "/stacks/delivery_tokens":
            return {"tokens": list(self.tokens)}
        if method == "POST" and path == "/stacks/delivery_tokens":
            if self.omit_value:
                return {"token": {"uid": "tok1", "name": body["token"]["name"]}}  # no value: must never be saved
            self.tokens.append({"uid": "tok1", "name": body["token"]["name"], "token": "csDELIVERY"})  # the real API shape: the value is `token`
            return {"token": self.tokens[-1]}
        if method == "POST" and "preview_token" in path:
            return {"token": {"preview_token": "csPREVIEW"}}
        return {}


class FakeCMA:
    calls = None

    def __init__(self, env, write):
        self.key, self.write, self.n = env["CONTENTSTACK_API_KEY"], write, 0
        self.stack_name = "sb-aurelle"

    def call(self, method, path, params=None, body=None):
        if method != "GET" and not self.write:
            self.calls.log.append(("cma-dryrun", method, path, self.key))
            return {}
        self.calls.log.append(("cma", method, path, self.key))
        if method == "GET":
            if path == "/stacks":
                return {"stack": {"name": self.stack_name, "master_locale": "en-us"}}
            if path == "/locales":
                return {"locales": [{"code": "en-us"}]}
            if "include_count" in (params or {}):
                return {"count": 1 if path.split("/")[2] in ("site_settings", "page", "campaign", "story") else {"product": 5, "collection": 4}[path.split("/")[2]]}
            return None
        if method == "POST" and path.endswith("/entries"):
            self.n += 1
            return {"entry": {"uid": f"u{self.n}"}}
        return {}


class RealRun(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.saved = (rr.Org, rr.seed.CMA, rr.RUNS, rr.CRED)
        self.saved_org_env = os.environ.get("CONTENTSTACK_ORGANIZATION_UID")
        os.environ["CONTENTSTACK_ORGANIZATION_UID"] = "org_test_uid"
        self.calls = Calls()
        FakeOrg.calls = FakeCMA.calls = self.calls
        FakeOrg.existing = None
        FakeOrg.tokens, FakeOrg.omit_value = [], False
        self.served = {}
        self.saved_delivery = rr.delivery_count
        rr.delivery_count = lambda key, token, ct, loc: self.served.get((ct, loc), self.expected[ct])
        rr.Org, rr.seed.CMA, rr.RUNS, rr.CRED = FakeOrg, FakeCMA, os.path.join(self.tmp, "runs"), os.path.join(self.tmp, "cred")
        # generated content, exactly as --generate would save it (fake model)
        ref, bm = rr.load_template(BRAND)
        allowed = rw.schema_text_uids(bm["cts"], bm["gfs"])
        fixtures, _ = generate.generate(llm_mod.Llm("k", post=FakePost()), bm["fixtures"], BRIEF, ["fr-fr", "it-it"], "fr-fr", allowed)
        for ct, entries in fixtures.items():
            rr.write_json(os.path.join(rr.RUNS, "sb-aurelle", "fixtures", f"{ct}.json"), entries)
        self.n_entries = sum(len(v) for v in fixtures.values())
        self.expected = {ct: len(v) for ct, v in fixtures.items()}

    def tearDown(self):
        rr.Org, rr.seed.CMA, rr.RUNS, rr.CRED = self.saved
        rr.delivery_count = self.saved_delivery
        if self.saved_org_env is None:
            os.environ.pop("CONTENTSTACK_ORGANIZATION_UID", None)
        else:
            os.environ["CONTENTSTACK_ORGANIZATION_UID"] = self.saved_org_env

    def run_it(self, run, confirm):
        args = argparse.Namespace(run=run, confirm_stack=confirm, model="gpt-6-luna")
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rr.do_run(BP, BRAND, args, "token")
        return out.getvalue()

    def writes(self, kind="cma"):
        return [c for c in self.calls.log if c[0] == kind and c[1] != "GET"]

    def test_run_needs_the_confirmation_before_any_call(self):
        with self.assertRaises(SystemExit):
            self.run_it(True, None)
        with self.assertRaises(SystemExit):
            self.run_it(True, "sb-other")
        self.assertEqual(self.calls.log, [])

    def test_dry_run_makes_no_write_and_does_not_create_the_stack(self):
        out = self.run_it(False, "sb-aurelle")
        self.assertIn("would be created", out)
        self.assertEqual([c for c in self.calls.log if c[1] != "GET"], [])

    def test_full_run_creates_everything_once_in_the_new_stack_only(self):
        self.run_it(True, "sb-aurelle")
        org_writes = self.writes("org")
        self.assertEqual([c[2] for c in org_writes if c[2] == "/stacks"], ["/stacks"])  # exactly one stack created
        cma = self.writes("cma")
        self.assertTrue(cma)
        self.assertTrue(all(c[3] == "bltnewstackkey" for c in self.calls.log if c[0] == "cma"), "every stack call uses the new key")
        self.assertFalse(any(c[3] in guards.PROTECTED_KEYS for c in self.calls.log if c[3]))
        count = lambda m, suffix: sum(1 for c in cma if c[1] == m and c[2].endswith(suffix))  # noqa: E731
        self.assertEqual(count("POST", "/content_types"), 6)
        self.assertEqual(count("POST", "/global_fields"), 5)
        self.assertEqual(count("POST", "/locales"), 2)  # fr-fr and it-it (en-us is the master)
        self.assertEqual(sum(1 for c in cma if c[1] == "POST" and "/entries" in c[2] and not c[2].endswith("/publish")), self.n_entries)
        self.assertEqual(sum(1 for c in cma if c[1] == "PUT" and "/entries/" in c[2]), self.n_entries * 2)  # one localized version per other language
        self.assertEqual(sum(1 for c in cma if c[2].endswith("/publish")), self.n_entries * 3)  # master + two languages
        # nothing is ever deleted, and only the preview environment is published to
        self.assertFalse(any(c[1] == "DELETE" for c in self.calls.log))
        state = rr.read_state("sb-aurelle")
        self.assertEqual(state["api_key"], "bltnewstackkey")
        self.assertTrue(state["verified"])
        self.assertEqual(rr.read_creds(os.path.join(rr.CRED, "sb-aurelle.env"))["CONTENTSTACK_DELIVERY_TOKEN"], "csDELIVERY")
        self.assertEqual(oct(os.stat(os.path.join(rr.CRED, "sb-aurelle.env")).st_mode)[-3:], "600")

    def test_the_delivery_token_value_is_saved_not_an_empty_string(self):
        self.run_it(True, "sb-aurelle")
        creds = rr.read_creds(os.path.join(rr.CRED, "sb-aurelle.env"))
        self.assertEqual(creds["CONTENTSTACK_DELIVERY_TOKEN"], "csDELIVERY")

    def test_an_api_answer_without_the_token_value_saves_nothing(self):
        FakeOrg.omit_value = True
        with self.assertRaises(RuntimeError):
            self.run_it(True, "sb-aurelle")
        self.assertFalse(os.path.exists(os.path.join(rr.CRED, "sb-aurelle.env")))

    def test_a_file_with_an_empty_token_is_repaired_from_the_stack(self):
        os.makedirs(rr.CRED)
        with open(os.path.join(rr.CRED, "sb-aurelle.env"), "w") as f:
            f.write("CONTENTSTACK_API_KEY=bltnewstackkey\nCONTENTSTACK_DELIVERY_TOKEN=\nCONTENTSTACK_ENVIRONMENT=preview\n")
        FakeOrg.tokens = [{"uid": "tok1", "name": "solution-builder", "token": "csREPAIRED"}]
        self.run_it(True, "sb-aurelle")
        self.assertEqual(rr.read_creds(os.path.join(rr.CRED, "sb-aurelle.env"))["CONTENTSTACK_DELIVERY_TOKEN"], "csREPAIRED")
        self.assertEqual([c for c in self.writes("org") if c[2] == "/stacks/delivery_tokens"], [])  # no second token

    def test_the_read_back_fails_when_a_translation_is_not_served(self):
        self.served = {("product", "it-it"): 3}  # the Delivery API serves 3 of 5 Italian products
        self.run_it(True, "sb-aurelle")
        self.assertFalse(rr.read_state("sb-aurelle")["verified"])

    def test_site_metadata_is_written_without_any_token(self):
        self.run_it(True, "sb-aurelle")
        with open(os.path.join(rr.RUNS, "sb-aurelle", "site.json")) as f:
            site = json.load(f)
        self.assertEqual((site["stack"], site["industry"], site["master"], site["locales"]), ("sb-aurelle", "fashion", "en-us", ["en-us", "fr-fr", "it-it"]))
        self.assertEqual(site["apiKey"], "bltnewstackkey")
        blob = json.dumps(site)
        for secret in ("csDELIVERY", "csPREVIEW", "token"):
            self.assertNotIn(secret, blob)

    def test_site_only_writes_from_state_and_refuses_unknown_stacks(self):
        with self.assertRaises(SystemExit):
            rr.do_site_only(BP, BRAND)  # no state yet
        rr.save_state("sb-aurelle", api_key="bltnewstackkey")
        rr.do_site_only(BP, BRAND)
        self.assertTrue(os.path.exists(os.path.join(rr.RUNS, "sb-aurelle", "site.json")))
        old_keys = rr.guards.PROTECTED_KEYS
        rr.guards.PROTECTED_KEYS = frozenset({"blt_protected_test_key"})
        try:
            rr.save_state("sb-aurelle", api_key="blt_protected_test_key")  # a protected key can never become a site
            with self.assertRaises(SystemExit):
                rr.do_site_only(BP, BRAND)
        finally:
            rr.guards.PROTECTED_KEYS = old_keys

    def test_tokens_never_reach_the_screen(self):
        out = self.run_it(True, "sb-aurelle")
        for secret in ("csDELIVERY", "csPREVIEW", "bltnewstackkey"):
            self.assertNotIn(secret, out)

    def test_an_existing_stack_that_this_runner_did_not_create_is_refused(self):
        FakeOrg.existing = {"name": "sb-aurelle", "api_key": "bltsomeoneelses"}
        with self.assertRaises(SystemExit):
            self.run_it(True, "sb-aurelle")
        self.assertEqual(self.writes("cma"), [])

    def test_a_protected_stack_key_is_refused(self):
        old_keys = rr.guards.PROTECTED_KEYS
        rr.guards.PROTECTED_KEYS = frozenset({"blt_protected_test_key"})
        try:
            FakeOrg.existing = {"name": "sb-aurelle", "api_key": "blt_protected_test_key"}
            with self.assertRaises(SystemExit):
                self.run_it(True, "sb-aurelle")
            self.assertEqual(self.writes("cma"), [])
        finally:
            rr.guards.PROTECTED_KEYS = old_keys

    def test_a_protected_stack_name_is_refused(self):
        bad = dict(BRAND, stack="maison-experience")
        args = argparse.Namespace(run=True, confirm_stack="maison-experience", model="x")
        with self.assertRaises(SystemExit):
            rr.do_run(BP, bad, args, "token")
        self.assertEqual(self.calls.log, [])

    def test_the_stack_guard_stops_a_credential_mismatch(self):
        FakeCMA.stack_name_override = None
        orig = FakeCMA.__init__

        def wrong(self, env, write):
            orig(self, env, write)
            self.stack_name = "maison-experience"
        FakeCMA.__init__ = wrong
        try:
            with self.assertRaises(SystemExit):
                self.run_it(True, "sb-aurelle")
        finally:
            FakeCMA.__init__ = orig
        self.assertEqual(self.writes("cma"), [])

    def test_resume_completes_without_a_second_stack(self):
        self.run_it(True, "sb-aurelle")
        self.calls.log.clear()
        FakeOrg.existing = {"name": "sb-aurelle", "api_key": "bltnewstackkey"}
        self.run_it(True, "sb-aurelle")
        self.assertEqual([c for c in self.writes("org") if c[2] == "/stacks"], [])  # no second stack


class Industries(unittest.TestCase):
    def test_proposed_industries_are_not_runnable(self):
        with self.assertRaises(SystemExit):
            rr.load_template({"industry": "automotive"})
        for ok in ("fashion", "outdoor", "electronics", "beauty", "home", "food"):
            rr.load_template({"industry": ok})


if __name__ == "__main__":
    unittest.main()
