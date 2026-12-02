"""Safety rules for the Solution Builder real run. Nothing here talks to the network.

The run may only ever create or touch stacks named sb-<slug>. The four demo stacks are protected by name AND by API key, so a
wrong credential file can not redirect a write to them.
"""
import os
import re

PREFIX = "sb-"
PROTECTED_NAMES = frozenset({"partner-experience-lab", "summit-experience", "maison-experience", "volt-experience"})
PROTECTED_KEYS = frozenset(
    k.strip() for k in os.environ.get("CONTENTSTACK_PROTECTED_KEYS", "").split(",") if k.strip()
)


def check_stack_name(name):
    if name in PROTECTED_NAMES:
        raise SystemExit(f"GUARD: {name!r} is one of the four demo stacks. Refused.")
    if not re.fullmatch(r"sb-[a-z0-9]+(?:-[a-z0-9]+)*", name or "") or len(name) > 44:
        raise SystemExit(f"GUARD: stack name {name!r} must look like sb-<slug> (lower case, digits and dashes, 44 characters at most). Refused.")
    return name


def check_api_key(key):
    if key in PROTECTED_KEYS:
        raise SystemExit("GUARD: this API key belongs to one of the four demo stacks. Refused.")
    return key


def check_confirm(stack, confirm):
    if confirm != stack:
        raise SystemExit(f"--run needs --confirm-stack {stack} (typed in full). Nothing was done.")
