"""The product is called Bidly everywhere people can see a name (batch B2, 19 Dec 2026).

    SERVICE_DIR=<unpacked service code> python3 -m unittest discover -s tools -p "test_*.py"

End to end, as the daily job does it: the service runs (dry run, from the recorded notices in its tests/real/, with an
inbox), then tools/assemble.py puts the published site together from this repository's app/ and the service's pages.
Every published file (the app, /confirm/, /unsubscribe/, assets/, favicon.svg, status.json, relay/) and every email
the run wrote must be free of the old working names (BidScaffold, TenderPilot). Left out: app/data/*.json, which is
the text of public notices, not ours. Allowed: INTERNAL only.
Batch C4: earlyburd is spelled in lower case only (the operator name is given with capitals here, as a typo in the
OPERATOR_NAME variable would be, and must still come out lower case), and every email carries the CASL sender line.
"""
import email
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from email import policy

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
SERVICE = os.environ.get("SERVICE_DIR") or os.path.join(ROOT, "service")
REAL = os.path.join(SERVICE, "tests", "real")
# batch C4: earlyburd is always lower case where people read it; any other spelling of it fails too
BANNED = re.compile(r"bid[\s_-]?scaffold|tender[\s_-]?pilot|(?-i:(?!earlyburd)[Ee][Aa][Rr][Ll][Yy][Bb][Uu][Rr][Dd])", re.I)
# The marker the Apps Script loader (installed in the Google account) looks for in relay/code.txt; never shown.
INTERNAL = ("BIDSCAFFOLD-RELAY-END",)
CONSENT = "Trades: roofing\nArea: Scotland\nFrequency: weekly\nI agree to receive the {b} alerts I chose. I can stop any time."


def banned(text):
    for t in INTERNAL:
        text = text.replace(t, "")
    return [text[max(0, m.start() - 50):m.end() + 50] for m in BANNED.finditer(text)]


def publish(d):
    """The daily job in a scratch folder d: the service runs (dry run, recorded notices, an inbox), then
    tools/assemble.py puts the site together from this repository's app/. Returns (the service run, the site folder)."""
    fx = os.path.join(d, "fx")
    os.makedirs(os.path.join(fx, "inbox"))
    for n in ("fts-104923-2026-uk4.json", "fts-119005-2026-uk7.json"):
        shutil.copy(os.path.join(REAL, n), fx)
    with open(os.path.join(fx, "inbox", "1.eml"), "w", encoding="utf-8") as fh:
        fh.write("From: someone@example.org\nTo: info@example.com\nSubject: Bidly sign-up\n"
                 "Date: Wed, 16 Dec 2026 09:00:00 +0000\n\n" + CONSENT.format(b="Bidly") + "\n")
    env = dict(os.environ, PYTHONPATH=SERVICE, PYTHONDONTWRITEBYTECODE="1", SITE_URL="https://bidly.guru",
               CONTACT_EMAIL="info@example.com", OPERATOR_NAME="Early" + "Burd Corp", SIGNUP_MODE="allowlist",
               RELAY_PUBLIC_URL="https://script.google.com/macros/s/EXAMPLE/exec", MAILBOX="files",
               BIDSCAFFOLD_SECRET="test-secret", GITHUB_STEP_SUMMARY=os.path.join(d, "summary.md"),
               BIDLY_APP_CONFIG=os.path.join(ROOT, "app", "config.json"))   # batch I: the place, as the daily run reads it
    env.pop("GITHUB_ACTIONS", None)
    env.pop("OPERATOR_PLACE", None)
    r = subprocess.run([sys.executable, "-P", "-m", "bidscaffold", "run", "--dry-run", "--fixtures", fx,
                        "--state", os.path.join(d, "state"), "--site-out", os.path.join(d, "svc_site"),
                        "--outbox", os.path.join(d, "outbox"), "--now", "2026-12-18T05:00:00Z"],
                       cwd=d, env=env, capture_output=True, text=True)
    if r.returncode not in (0, 2):
        raise AssertionError(r.stderr[-2000:] + r.stdout[-2000:])
    # the repository as the daily job has it: app/ with its data, tools/assemble.py
    repo = os.path.join(d, "repo")
    shutil.copytree(os.path.join(ROOT, "app"), os.path.join(repo, "app"),
                    ignore=shutil.ignore_patterns("tests", "__pycache__"))
    data = os.path.join(repo, "app", "data")
    os.makedirs(data, exist_ok=True)
    for n in ("meta", "tenders", "awards/index", "awards-summary", "bid-cards", "buyers", "suppliers", "series"):
        p = os.path.join(data, n + ".json")
        os.makedirs(os.path.dirname(p), exist_ok=True)
        if not os.path.exists(p):
            with open(p, "w") as fh:   # batch G: the awards are data/awards/ (index.json names no list file here)
                fh.write('[{"id": "a", "title": "A stand-in tender"}]' if n == "tenders" else
                         '{"stand_in": "a stand-in award index for this test", "files": [], "text_files": 0}' if n == "awards/index" else '{"stand_in": "a stand-in data file for this test"}')
    os.makedirs(os.path.join(repo, "tools"))
    shutil.copy(os.path.join(TOOLS, "assemble.py"), os.path.join(repo, "tools"))
    out = os.path.join(d, "site")
    a = subprocess.run([sys.executable, "-I", os.path.join(repo, "tools", "assemble.py"),
                        "--service-site", os.path.join(d, "svc_site"), "--out", out], capture_output=True, text=True)
    if a.returncode != 0 or "kept from the service: confirm, unsubscribe, assets, favicon.svg, status.json, relay" not in a.stdout:
        raise AssertionError(a.stderr + a.stdout)
    return r, out


@unittest.skipUnless(os.path.isdir(REAL), "set SERVICE_DIR to the unpacked service code")
class Published(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def test_the_published_site_and_the_emails_say_bidly_only(self):
        d = self.d
        r, out = publish(d)
        problems, n = [], 0
        for root, _dirs, files in os.walk(out):
            for f in files:
                p = os.path.join(root, f)
                rel = os.path.relpath(p, out)
                if rel.startswith("data" + os.sep):
                    continue
                n += 1
                with open(p, "rb") as fh:
                    problems += [(rel, h) for h in banned(fh.read().decode("utf-8", "replace"))]
        self.assertGreater(n, 60)
        for rel in ("confirm/index.html", "unsubscribe/index.html"):
            with open(os.path.join(out, rel), encoding="utf-8") as fh:
                self.assertIn("| Bidly</title>", fh.read())
        with open(os.path.join(out, "relay", "code.txt"), encoding="utf-8") as fh:
            self.assertIn('"brand": "Bidly"', fh.read())
        emls = sorted(os.listdir(os.path.join(d, "outbox")))
        self.assertTrue(emls)
        for f in emls:
            with open(os.path.join(d, "outbox", f), "rb") as fh:
                msg = email.message_from_bytes(fh.read(), policy=policy.default)
            text = "\n".join([f"{k}: {v}" for k, v in msg.items()] +
                             [p.get_content() for p in msg.walk() if p.get_content_maintype() == "text"])
            problems += [(f, h) for h in banned(text)]
            self.assertEqual(msg["From"].addresses[0].display_name, "Bidly")
            # batch C4 (CASL): every email names the sender with its town, province and country, in lower case, never a street
            # batch I: with the postal code, from app/config.json "address"
            self.assertIn("Sent by earlyburd Corp, Vancouver, BC V6B 1C5, Canada", text, f)
        with open(os.path.join(d, "summary.md"), encoding="utf-8") as fh:
            problems += [("run summary", h) for h in banned(fh.read())]
        problems += [("run log", h) for h in banned((r.stdout + r.stderr).replace("BIDSCAFFOLD_SECRET", ""))]
        self.assertEqual(problems, [])


if __name__ == "__main__":
    unittest.main()
