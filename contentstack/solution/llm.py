"""gpt-6-luna client for the Solution Builder real run (Responses API, low reasoning effort, strict JSON schema).

The key is read from OPENAI_API_KEY or site/.env.local at run time and is never printed or stored. A hard token cap stops the run
before it spends more than agreed. `post` is injectable so tests never touch the network.
"""
import json
import os
import urllib.error
import urllib.request

URL = "https://api.openai.com/v1/responses"
DEFAULT_MODEL = "gpt-6-luna"


def read_key(env_path):
    key = os.environ.get("OPENAI_API_KEY")
    if key:
        return key
    if os.path.exists(env_path):
        with open(env_path, encoding="utf-8") as f:
            for line in f:
                if line.startswith("OPENAI_API_KEY="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    return None


def _http_post(key, body):
    req = urllib.request.Request(URL, data=json.dumps(body).encode(), method="POST",
                                 headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"AI request failed (HTTP {e.code})") from None


class Llm:
    def __init__(self, key, model=DEFAULT_MODEL, cap=120_000, post=None):
        self.model, self.cap, self.used, self.calls = model, cap, 0, 0
        self._post = post or (lambda body: _http_post(key, body))

    def ask(self, system, user, schema, name, max_output_tokens=12000):
        if self.used >= self.cap:
            raise SystemExit(f"TOKEN CAP: {self.used} of {self.cap} tokens used. Stopped before another call.")
        data = self._post({
            "model": self.model, "reasoning": {"effort": "low"}, "max_output_tokens": max_output_tokens,
            "input": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "text": {"format": {"type": "json_schema", "name": name, "schema": schema, "strict": True}},
        })
        self.calls += 1
        self.used += int((data.get("usage") or {}).get("total_tokens") or 0)
        if data.get("status") == "incomplete":
            raise RuntimeError("AI answer was cut off (incomplete): the batch is too large")
        text = next((c.get("text") for o in data.get("output", []) for c in o.get("content", []) if c.get("type") == "output_text"), None)
        if not text:
            raise RuntimeError("AI answered without text")
        return json.loads(text)
