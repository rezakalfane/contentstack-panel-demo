"""Offline tests for export_sites.py: tokens reach the export file only, never the screen; protected stacks and key mismatches are refused or skipped."""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import export_sites as ex  # noqa: E402


def make(tmp, stack="sb-x", key="bltK", token="csTOK", cred_key="bltK"):
    runs, cred = os.path.join(tmp, "runs"), os.path.join(tmp, "cred")
    os.makedirs(os.path.join(runs, stack), exist_ok=True)
    os.makedirs(cred, exist_ok=True)
    with open(os.path.join(runs, stack, "site.json"), "w") as f:
        json.dump({"stack": stack, "brand": "X", "apiKey": key, "locales": ["en-us"], "master": "en-us"}, f)
    with open(os.path.join(cred, f"{stack}.env"), "w") as f:
        f.write(f"CONTENTSTACK_API_KEY={cred_key}\nCONTENTSTACK_DELIVERY_TOKEN={token}\nCONTENTSTACK_PREVIEW_TOKEN=csPREV\n")
    return runs, cred


class Export(unittest.TestCase):
    def test_collects_a_stack_with_its_tokens(self):
        with tempfile.TemporaryDirectory() as tmp:
            sites, skipped = ex.collect(*make(tmp))
            self.assertEqual([s["stack"] for s in sites], ["sb-x"])
            self.assertEqual((sites[0]["token"], sites[0]["previewToken"]), ("csTOK", "csPREV"))
            self.assertEqual(skipped, [])

    def test_an_empty_token_or_a_key_mismatch_is_skipped_not_exported(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(ex.collect(*make(tmp, token=""))[0], [])
            self.assertEqual(ex.collect(*make(tmp, token="csTOK", cred_key="bltOTHER"))[1], ["sb-x"])

    def test_demo_brands_come_from_their_env_files_and_skip_incomplete_ones(self):
        with tempfile.TemporaryDirectory() as tmp:
            for d, tok in (("summit", "csS"), ("maison", "")):
                os.makedirs(os.path.join(tmp, d))
                with open(os.path.join(tmp, d, ".env.local"), "w") as f:
                    f.write(f"CONTENTSTACK_REGION=eu\nCONTENTSTACK_API_KEY=blt{d}\nCONTENTSTACK_DELIVERY_TOKEN={tok}\n")
            sites = ex.collect_demo(tmp)
            self.assertEqual([(s["stack"], s["token"], s["demo"]) for s in sites], [("summit-experience", "csS", True)])
            self.assertEqual(sites[0]["locales"], ["en-us", "fr-fr", "de-de"])

    def test_protected_stacks_and_keys_are_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(SystemExit):
                ex.collect(*make(tmp, stack="summit-experience"))
        with tempfile.TemporaryDirectory() as tmp:
            old = ex.guards.PROTECTED_KEYS
            ex.guards.PROTECTED_KEYS = frozenset({"blt_protected_test_key"})
            try:
                with self.assertRaises(SystemExit):
                    ex.collect(*make(tmp, key="blt_protected_test_key", cred_key="blt_protected_test_key"))
            finally:
                ex.guards.PROTECTED_KEYS = old


if __name__ == "__main__":
    unittest.main()
