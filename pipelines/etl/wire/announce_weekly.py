#!/usr/bin/env python3
"""Announce a LIVE weekly UPS Center issue, once, in #ups-wire. The only sanctioned way to post one.

WHY. Since Week 7 (Keith 2026-11-05) the weekly announcement goes to #ups-wire. Twice a session copied an older
one-off script that still pointed at #league-announcements and posted there (Week 10, 2026-11-19; Week 12,
2026-12-03). Keith: "FIX THIS DO NOT LET IT HAPPEN AGAIN". So:
  * the channel is NOT a parameter: it is ups_center_due.ANNOUNCE_CHANNEL (#ups-wire), checked twice below;
  * ups_center_due preflight --stage announce refuses any other channel, and requires --channel;
  * test_ups_center_due.py fails if either drifts.
Do not write one-off post_wkNN / announce_wkNN scripts; run this.

The wording is Keith's to approve: put the approved text in a file, with {url} where the link goes.

    python3 pipelines/etl/wire/announce_weekly.py --week 13 --text-file approved.txt          # dry run, posts nothing
    python3 pipelines/etl/wire/announce_weekly.py --week 13 --text-file approved.txt --send   # posts once

A special issue of the week (a playoff preview, say) goes the same way, to the same channel, with its own id:

    python3 pipelines/etl/wire/announce_weekly.py --week 17 --article-id 2026-wk17-championship-preview --text-file approved.txt

Order (stops at the first failure):
  1. the live Pages page is the merged article (byte-identical to origin/main) with status: live, and the live
     index lists it as live;
  2. preflight --stage announce --channel #ups-wire passes (right channel, live, not yet announced anywhere);
  3. a lock file is taken, so a second run cannot post;
  4. post (no mentions) with the issue's embed, add the "Challenge this" button, open the thread;
  5. record the ups_wire_threads row (the duplicate guard and the clap-back read it);
  6. preflight --stage announce must now FAIL (a second announcement is blocked).
"""
import argparse
import html as H
import json
import os
import re
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, "pipelines", "etl", "scripts"))
import ups_center_due as DUE  # noqa: E402

UPS_WIRE = "1563205145880174624"          # #ups-wire. Written out on purpose: DUE.ANNOUNCE_CHANNEL must equal it.
CHANNEL = DUE.ANNOUNCE_CHANNEL
assert CHANNEL == UPS_WIRE, "WEEKLY-CHANNEL-GUARD: weekly UPS Center announcements go to #ups-wire only"
assert CHANNEL not in DUE.LEGACY_CHANNELS, "WEEKLY-CHANNEL-GUARD: never post to a legacy channel"
PAGES = "https://keithcreelman.github.io/upsmflproduction/wire/"
HERO = PAGES + "images/hero_ups_center_2026.jpg"
LOCK_DIR = os.path.expanduser("~/.ups_jobs/ups_wire")


def say(m):
    print(m, flush=True)


def get(url):
    req = urllib.request.Request(url + ("&" if "?" in url else "?") + "v=%d" % int(time.time()),
                                 headers={"User-Agent": "ups-wire-announce/1.0", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, r.read().decode("utf-8", "replace")


def preflight(season, week, special=None):
    p = subprocess.run([sys.executable, os.path.join(HERE, "ups_center_due.py"), "preflight", "--season", str(season),
                        "--week", str(week), "--stage", "announce", "--channel", CHANNEL]
                       + (["--article-id", special] if special else []),
                       cwd=REPO, capture_output=True, text=True)
    return p.returncode, (p.stdout + p.stderr).strip()


def text_of(fragment):
    return re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", " ", fragment))).strip()


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--season", type=int, default=2026)
    ap.add_argument("--week", type=int, required=True)
    ap.add_argument("--article-id", help="a special issue of that week, by its id in the live index (default: the weekly issue)")
    ap.add_argument("--text-file", required=True, help="Keith's approved wording; {url} marks the link")
    ap.add_argument("--image", default=os.path.basename(HERO), help="file name in site/wire/images for the embed (default: the UPS Center hero)")
    ap.add_argument("--send", action="store_true", help="post for real (default: dry run)")
    a = ap.parse_args()

    aid, title = DUE.article_id(a.season, a.week), DUE.article_title(a.week)
    if a.article_id:
        aid, title = DUE.special_issue(a.season, a.week, a.article_id, json.loads(get(PAGES + "index.json")[1]))
    url = PAGES + "articles/%d/%s.html" % (a.season, aid)
    raw = open(a.text_file, encoding="utf-8").read().strip()
    assert "{url}" in raw, "the approved text must contain {url} where the link goes"
    content = raw.replace("{url}", url)
    assert len(content) < 2000 and "@everyone" not in content and "@here" not in content and "<@" not in content

    # 1. live page = merged article; live index says live
    code, page = get(url)
    assert code == 200, "live page HTTP %s" % code
    meta = re.search(r"<!--wire-meta[\s\S]*?-->", page).group(0)
    assert "status: live" in meta, meta
    merged = subprocess.run(["git", "show", "origin/main:site/wire/articles/%d/%s.html" % (a.season, aid)],
                            cwd=REPO, capture_output=True, text=True)
    assert merged.returncode == 0 and merged.stdout == page, "live page differs from origin/main (git fetch, or wait for Pages)"
    code, idx = get(PAGES + "index.json")
    ent = [x for x in json.loads(idx)["articles"] if x.get("id") == aid]
    assert code == 200 and ent and all(x.get("status") == "live" for x in ent), ent
    say("1. %s is live and byte-identical to origin/main" % aid)

    assert re.fullmatch(r"[A-Za-z0-9_-]+\.(jpg|png|gif)", a.image), "--image is a file name in site/wire/images"
    image = PAGES + "images/" + a.image
    with urllib.request.urlopen(urllib.request.Request(image, headers={"User-Agent": "ups-wire-announce/1.0"}), timeout=30) as r:
        assert r.status == 200 and r.headers.get("Content-Type", "").startswith("image/"), "embed image is not live: %s" % image
    say("   embed image is live: %s" % image)

    # 2. guard: right channel, live, never announced
    rc, out = preflight(a.season, a.week, a.article_id)
    say("2. preflight --stage announce --channel #ups-wire (exit %d): %s" % (rc, out.splitlines()[-1] if out else ""))
    assert rc == 0, out

    dek = text_of(re.search(r'<p class="wire-dek">[\s\S]*?</p>', page).group(0))
    secs = re.findall(r'<section class="wire-sec"[\s\S]*?</section>', page)
    context = "%s (%s)\n%s\n\n%s" % (title, url, dek, "\n\n".join(text_of(x) for x in secs))
    embed = {"type": "rich", "title": title, "url": url, "description": dek, "color": 6242170, "image": {"url": image}}
    payload = {"content": content, "embeds": [embed], "allowed_mentions": {"parse": []}}
    say("channel: #ups-wire (%s)" % CHANNEL)
    say("payload:\n" + json.dumps(payload, indent=1, ensure_ascii=False))
    if not a.send:
        say("DRY RUN: nothing posted.")
        return 0

    # 3. lock
    os.makedirs(LOCK_DIR, exist_ok=True)
    fd = os.open(os.path.join(LOCK_DIR, "announce_%s.lock" % aid), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    os.write(fd, str(time.time()).encode()); os.close(fd)

    # 4. post, button, thread
    import ingest_discord_chat as I  # noqa: E402
    I.TOKEN = I.keychain_token()

    def discord(method, path, body):
        req = urllib.request.Request(I.API + path, data=json.dumps(body).encode("utf-8"), method=method,
                                     headers={"Authorization": "Bot " + I.TOKEN, "Content-Type": "application/json",
                                              "User-Agent": "ups-wire-announce/1.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode("utf-8") or "{}")

    assert CHANNEL == UPS_WIRE
    msg = discord("POST", "/channels/%s/messages" % CHANNEL, payload)
    mid = msg["id"]
    assert msg.get("channel_id") == UPS_WIRE, msg.get("channel_id")
    say("4. posted message %s in #ups-wire" % mid)
    discord("PATCH", "/channels/%s/messages/%s" % (CHANNEL, mid),
            {"components": [{"type": 1, "components": [{"type": 2, "style": 1, "custom_id": "wire_reply:%s" % mid,
                                                         "label": "\U0001F4AC Challenge this"}]}]})
    th = discord("POST", "/channels/%s/messages/%s/threads" % (CHANNEL, mid), {"name": title, "auto_archive_duration": 10080})
    say("   button added; thread %s" % th.get("id"))

    # 5. record
    sql = os.path.join(LOCK_DIR, "announce_%s_thread_row.sql" % aid)
    open(sql, "w", encoding="utf-8").write(
        "INSERT INTO ups_wire_threads (wire_message_id, article_id, thread_id, channel_id, article_title, context_text, posted_at) "
        "VALUES (%s, %s, %s, %s, %s, %s, %d);\n" % (I.sq(mid), I.sq(aid), I.sq(th.get("id") or mid), I.sq(CHANNEL), I.sq(title),
                                                     I.sq(context), int(time.time())))
    I.d1_exec_file(sql)
    row = I.d1("SELECT wire_message_id, channel_id FROM ups_wire_threads WHERE article_id = '%s'" % aid)
    say("5. ups_wire_threads: %s" % row)
    assert any(r["wire_message_id"] == mid and r["channel_id"] == UPS_WIRE for r in row)

    # 6. a second announcement is now blocked
    rc, out = preflight(a.season, a.week, a.article_id)
    say("6. preflight again (exit %d): %s" % (rc, " | ".join(out.splitlines()[-2:])))
    assert rc != 0, "duplicate guard did not block a second announcement"
    say("DONE: announced once in #ups-wire, message %s" % mid)
    return 0


if __name__ == "__main__":
    sys.exit(main())
