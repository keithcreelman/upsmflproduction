#!/usr/bin/env python3
"""UPS Center due/preflight test -- the missing Week 4 issue must be detected,
and a catch-up must never duplicate one.

WHAT HAPPENED (2026-10-08): Week 4 finished Mon Oct 5 and no UPS Center issue
was ever generated -- there was no trigger to fail, so nothing reported it. The
same gap left Week 3's Elias corrections (posted Wed Sep 30) unchecked.

Offline: every input is a fixture shaped like the real 2026 data (Week 4's last
kickoff Mon Oct 5, 8:15 PM ET; Week 5's first Thu Oct 8, 8:15 PM ET).

Usage:
  python3 pipelines/etl/wire/test_ups_center_due.py
"""
import calendar
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ups_center_due as U  # noqa: E402
HERE = os.path.dirname(os.path.abspath(__file__))


def utc(s):
    return calendar.timegm(time.strptime(s, "%Y-%m-%d %H:%M"))


KICKOFFS = {                         # first and last kickoff of each 2026 week, UTC
    1: [utc("2026-09-11 00:20"), utc("2026-09-15 00:15")],
    2: [utc("2026-09-18 00:15"), utc("2026-09-22 00:15")],
    3: [utc("2026-09-25 00:15"), utc("2026-09-29 00:15")],
    4: [utc("2026-10-02 00:15"), utc("2026-10-06 00:15")],
    5: [utc("2026-10-09 00:15"), utc("2026-10-13 00:15")],
}


def index(*entries):
    return {"families": [{"id": "weekly", "articles": [
        {"id": "2026-wk%02d-ups-center" % wk, "path": "articles/2026/2026-wk%02d-ups-center.html" % wk, "status": st}
        for wk, st in entries]}]}


PUBLISHED_1_3 = [(1, "live"), (2, "live"), (3, "live")]
fails = 0


def check(name, cond, detail=""):
    global fails
    if cond:
        print("  ok   " + name)
    else:
        fails += 1
        print("  FAIL " + name + ("\n         " + str(detail) if detail else ""))


def kinds(f):
    return sorted((x["kind"], x["week"]) for x in f)


print("1. the missing Week 4 issue is detected (the 2026-10-08 failure)")
after = utc("2026-10-08 16:30")      # Thu 12:30 PM ET, after the 12:15 PM ET deadline
before = utc("2026-10-08 12:00")
f = U.due_findings(2026, KICKOFFS, index(*PUBLISHED_1_3), {1, 2, 4}, {1, 2}, after)
check("Week 4 missing after its deadline", kinds(f) == [("missing_issue", 4)], f)
check("...deadline is 8h before Week 5's first kickoff",
      f and f[0]["deadlineUnix"] == utc("2026-10-09 00:15") - 8 * 3600, f)
check("not yet flagged before the deadline", U.due_findings(2026, KICKOFFS, index(*PUBLISHED_1_3), set(), {1, 2}, before) == [])
f = U.due_findings(2026, KICKOFFS, index(*PUBLISHED_1_3, (4, "draft")), set(), set(), after)
check("a DRAFT Week 4 still counts as missing", kinds(f) == [("missing_issue", 4)], f)
f = U.due_findings(2026, KICKOFFS, index(*PUBLISHED_1_3, (4, "live")), set(), set(), after)
check("a LIVE Week 4 clears it", f == [], f)
mid = utc("2026-10-05 22:00")        # MNF still to come
f = U.due_findings(2026, {4: KICKOFFS[4], 5: KICKOFFS[5]}, index(), set(), set(), mid)
check("an unfinished week is never flagged", f == [], f)
f = U.due_findings(2026, KICKOFFS, index((1, "live"), (3, "live")), set(), set(), after)
check("an older gap (Week 2) is flagged too", ("missing_issue", 2) in kinds(f), f)

print("2. an unchecked Elias correction on a published week is detected")
f = U.due_findings(2026, KICKOFFS, index(*PUBLISHED_1_3, (4, "live")), {1, 2, 3, 4}, {1, 2, 4}, after)
check("Week 3: Elias posted, issue live, no elias file", kinds(f) == [("elias_unchecked", 3)], f)
f = U.due_findings(2026, KICKOFFS, index(*PUBLISHED_1_3, (4, "live")), {1, 2, 3, 4}, {1, 2, 3, 4}, after)
check("with the file committed it clears", f == [], f)
f = U.due_findings(2026, KICKOFFS, index(*PUBLISHED_1_3), {4}, set([1, 2, 3]), after)
check("an unpublished week reports the missing issue, not the Elias check", kinds(f) == [("missing_issue", 4)], f)

print("3. preflight finds the issue at every destination, and nowhere else")
empty = U.preflight_findings(2026, 4, index(*PUBLISHED_1_3), index(*PUBLISHED_1_3), 404, ["2026-wk03-ups-center"],
                             [{"id": "1", "content": "UPS Center: Week 3 is up", "embeds": []}])
check("nothing anywhere -> safe (Week 3 artifacts don't count)", empty == [], empty)
cases = {
    "repo index (even as a draft)": dict(repo_index=index((4, "draft"))),
    "live Pages index": dict(live_index=index((4, "live"))),
    "live Pages page (HTTP 200)": dict(live_page_status=200),
    "ups_wire_threads row": dict(wire_thread_article_ids=["2026-wk04-ups-center"]),
    "Discord message content": dict(discord_messages=[{"id": "9", "content": "**UPS Center: Week 4** is up."}]),
    "Discord embed url": dict(discord_messages=[{"id": "9", "content": "", "embeds": [
        {"title": "", "url": "https://x/wire/articles/2026/2026-wk04-ups-center.html"}]}]),
}
for name, kw in cases.items():
    args = dict(repo_index=index(), live_index=index(), live_page_status=404, wire_thread_article_ids=[],
                discord_messages=[])
    args.update(kw)
    found = U.preflight_findings(2026, 4, **args)
    check("detects it in the " + name, len(found) == 1, found)

print("3b. --candidate: the branch's own draft is the issue being published, not a duplicate")
f = U.preflight_findings(2026, 4, index(*PUBLISHED_1_3, (4, "draft")), index(*PUBLISHED_1_3), 404,
                         ["2026-wk03-ups-center"], [], candidate=True)
check("one draft entry on the catch-up branch -> clean", f == [], f)
f = U.preflight_findings(2026, 4, index(*PUBLISHED_1_3, (4, "live")), index(*PUBLISHED_1_3), 404, [], [],
                         candidate=True)
check("a live entry still blocks", len(f) == 1 and "status live" in f[0], f)
f = U.preflight_findings(2026, 4, index(*PUBLISHED_1_3, (4, "draft")), index(*PUBLISHED_1_3, (4, "draft")), 200,
                         [], [], candidate=True)
check("a draft that already reached Pages still blocks (index + page)", len(f) == 2, f)
f = U.preflight_findings(2026, 4, index(*PUBLISHED_1_3, (4, "draft")), index(*PUBLISHED_1_3), 404, [],
                         [{"id": "9", "content": "**UPS Center: Week 4** is up."}], candidate=True)
check("an existing announcement still blocks", len(f) == 1, f)
f = U.preflight_findings(2026, 4, index(*PUBLISHED_1_3, (4, "draft")), index(*PUBLISHED_1_3), 404,
                         ["2026-wk04-ups-center"], [], candidate=True)
check("a ups_wire_threads row for it still blocks", len(f) == 1 and "ups_wire_threads" in f[0], f)
f = U.preflight_findings(2026, 4, index(*PUBLISHED_1_3, (4, "draft")), index(*PUBLISHED_1_3, (4, "live")), 404,
                         [], [], candidate=True)
check("a live copy in the Pages index still blocks", len(f) == 1 and "live Pages index" in f[0], f)
two = index(*PUBLISHED_1_3, (4, "draft"))
two["families"][0]["articles"].append({"id": "2026-wk04-ups-center-v2", "path": "articles/2026/2026-wk04-ups-center.html",
                        "status": "draft"})
f = U.preflight_findings(2026, 4, two, index(*PUBLISHED_1_3), 404, [], [], candidate=True)
check("two entries for the same page still block", len(f) == 2, f)
wrong_path = index(*PUBLISHED_1_3)
wrong_path["families"][0]["articles"].append({"id": "2026-wk04-ups-center", "path": "articles/2026/other.html", "status": "draft"})
f = U.preflight_findings(2026, 4, wrong_path, index(*PUBLISHED_1_3), 404, [], [], candidate=True)
check("a draft with the right id but the wrong page still blocks", len(f) == 1, f)
wrong_id = index(*PUBLISHED_1_3)
wrong_id["families"][0]["articles"].append({"id": "2026-wk04-recap", "path": "articles/2026/2026-wk04-ups-center.html",
                             "status": "draft"})
f = U.preflight_findings(2026, 4, wrong_id, index(*PUBLISHED_1_3), 404, [], [], candidate=True)
check("a draft for the page under another id still blocks", len(f) == 1, f)
live3 = index(*PUBLISHED_1_3)
f = U.preflight_findings(2026, 3, live3, live3, 200, ["2026-wk03-ups-center"],
                         [{"id": "7", "content": "UPS Center: Week 3 is up"}], candidate=True)
check("--candidate cannot republish a live, announced issue (Week 3: all 5 destinations)", len(f) == 5, f)
f = U.preflight_findings(2026, 4, index(*PUBLISHED_1_3, (4, "draft")), index(*PUBLISHED_1_3), 404,
                         ["2026-wk03-ups-center"], [{"id": "1", "content": "UPS Center: Week 3 is up"}], candidate=True)
check("Week 3's own thread and post do not block Week 4's candidate", f == [], f)

print("4. announce stage: page must be live, and only an existing announcement blocks")
live4 = index(*PUBLISHED_1_3, (4, "live"))
ok = U.preflight_findings(2026, 4, live4, live4, 200, ["2026-wk03-ups-center"], [], stage="announce")
check("published, not announced -> safe to announce", ok == [], ok)
f = U.preflight_findings(2026, 4, live4, index(*PUBLISHED_1_3), 404, [], [], stage="announce")
check("not live yet -> blocked", len(f) == 1 and "not live" in f[0], f)
f = U.preflight_findings(2026, 4, live4, live4, 200, ["2026-wk04-ups-center"], [], stage="announce")
check("already has a ups_wire_threads row -> blocked", len(f) == 1, f)
f = U.preflight_findings(2026, 4, live4, live4, 200, [], [{"id": "5", "content": "**UPS Center: Week 4** is up."}],
                         stage="announce")
check("already posted in Discord -> blocked", len(f) == 1, f)

print("5. weekly announcements go to #ups-wire ONLY (Week 10 and Week 12 went to #league-announcements; Keith 12-03)")
UPS_WIRE, LEAGUE_ANN = "1563205145880174624", "1057657441011109898"
check("the announce channel is #ups-wire", U.ANNOUNCE_CHANNEL == UPS_WIRE, U.ANNOUNCE_CHANNEL)
check("#league-announcements is legacy (read for duplicates, never posted to)", LEAGUE_ANN in U.LEGACY_CHANNELS and UPS_WIRE not in U.LEGACY_CHANNELS)
f = U.preflight_findings(2026, 4, live4, live4, 200, [], [], stage="announce", channel=LEAGUE_ANN)
check("announcing to #league-announcements -> blocked, named as the wrong channel", len(f) == 1 and "WRONG CHANNEL" in f[0] and "#league-announcements" in f[0], f)
f = U.preflight_findings(2026, 4, live4, live4, 200, [], [], stage="announce", channel="123")
check("announcing to any other channel -> blocked", len(f) == 1 and "WRONG CHANNEL" in f[0], f)
ok = U.preflight_findings(2026, 4, live4, live4, 200, [], [], stage="announce", channel=UPS_WIRE)
check("announcing to #ups-wire -> safe", ok == [], ok)
f = U.preflight_findings(2026, 4, live4, live4, 200, [], [{"id": "9", "content": "UPS Center: Week 4 is live", "_channel": UPS_WIRE}],
                         stage="announce", channel=UPS_WIRE)
check("an existing #ups-wire post blocks a second one, and says where", len(f) == 1 and "#ups-wire" in f[0], f)
f = U.preflight_findings(2026, 4, live4, live4, 200, [], [{"id": "8", "content": "UPS Center: Week 4 is live", "_channel": LEAGUE_ANN}],
                         stage="announce", channel=UPS_WIRE)
check("an existing #league-announcements post also blocks", len(f) == 1 and "#league-announcements" in f[0], f)
calls = []
msgs = U.recent_announcements(lambda path: calls.append(path) or [{"id": path[-30:-27]}])
check("the duplicate read covers #ups-wire and #league-announcements, tagged", sorted(c.split("/")[2] for c in calls) == sorted([UPS_WIRE, LEAGUE_ANN])
      and {m["_channel"] for m in msgs} == {UPS_WIRE, LEAGUE_ANN}, calls)
import subprocess as _sp  # noqa: E402
r = _sp.run([sys.executable, os.path.join(HERE, "ups_center_due.py"), "preflight", "--season", "2026", "--week", "4", "--stage", "announce",
             "--no-d1", "--no-discord"], capture_output=True, text=True, timeout=60)
check("CLI: --stage announce without --channel refuses (an old template that never names a channel cannot pass)",
      r.returncode == 1 and "--channel is required" in r.stdout, (r.returncode, r.stdout[-300:]))
src = open(os.path.join(HERE, "announce_weekly.py"), encoding="utf-8").read()
check("announce_weekly.py pins #ups-wire, has no channel option, and never names #league-announcements",
      'UPS_WIRE = "%s"' % UPS_WIRE in src and "--channel\"" not in src.replace('"--channel", CHANNEL', "") and LEAGUE_ANN not in src
      and "assert CHANNEL == UPS_WIRE" in src, "see announce_weekly.py")
for other in ("ups_center_auto.py", "ups_center_check.py"):
    t = open(os.path.join(HERE, other), encoding="utf-8").read()
    check("%s reads duplicates through recent_announcements (both channels)" % other,
          "recent_announcements(" in t and "% DUE.ANNOUNCE_CHANNEL)" not in t)

print("6. a special issue of the week (announce_weekly.py --article-id) gets the same channel and duplicate guards")
SPECIAL = "2026-wk17-championship-preview"


def special_index(**over):
    a = dict({"id": SPECIAL, "familyId": "weekly", "season": 2026, "week": 17, "status": "live",
              "path": "articles/2026/%s.html" % SPECIAL, "title": "UPS Center: Championship preview \u00b7 A Headline."}, **over)
    return {"families": [{"id": "weekly"}], "articles": [a]}


def special_error(week=17, aid=SPECIAL, **over):
    try:
        return "accepted: %s" % (U.special_issue(2026, week, aid, special_index(**over)),)
    except ValueError as e:
        return e


T = "UPS Center: Championship preview"
check("id and title come from the live index", U.special_issue(2026, 17, SPECIAL, special_index()) == (SPECIAL, T))
check("the weekly id still means the weekly issue", U.special_issue(2026, 17, "2026-wk17-ups-center", {}) == ("2026-wk17-ups-center", "UPS Center: Week 17"))
for name, kw in {"an id that is not in the index": dict(aid="2026-wk17-nope"), "the wrong week": dict(week=16), "a draft": dict(status="draft"),
                 "an article outside the weekly family": dict(familyId="season-review"), "a page at another path": dict(path="articles/2026/x.html"),
                 "a title that is the weekly issue's": dict(title="UPS Center: Week 17 \u00b7 X"), "a title without UPS Center": dict(title="Preview")}.items():
    e = special_error(**kw)
    check("refuses " + name, isinstance(e, ValueError), e)
si = special_index()
args = dict(stage="announce", aid=SPECIAL, title=T)
f = U.preflight_findings(2026, 17, si, si, 200, ["2026-wk16-ups-center"], [{"id": "1", "content": "UPS Center: Week 16"}], channel=UPS_WIRE, **args)
check("live and not announced -> safe (Week 16's post does not count)", f == [], f)
f = U.preflight_findings(2026, 17, si, si, 200, [], [], channel=LEAGUE_ANN, **args)
check("#league-announcements -> blocked as the wrong channel", len(f) == 1 and "WRONG CHANNEL" in f[0], f)
f = U.preflight_findings(2026, 17, si, si, 200, [SPECIAL], [], channel=UPS_WIRE, **args)
check("already has a ups_wire_threads row -> blocked", len(f) == 1, f)
post = {"id": "5", "content": "Read it: https://x/wire/articles/2026/%s.html" % SPECIAL, "embeds": [{"title": T, "url": ""}], "_channel": UPS_WIRE}
f = U.preflight_findings(2026, 17, si, si, 200, [], [post], channel=UPS_WIRE, **args)
check("already posted -> blocked", len(f) == 1 and "#ups-wire" in f[0], f)
both = special_index()
both["articles"].append({"id": "2026-wk17-ups-center", "path": "articles/2026/2026-wk17-ups-center.html", "status": "live"})
f = U.preflight_findings(2026, 17, both, both, 200, [SPECIAL], [post], stage="announce", channel=UPS_WIRE)
check("the special issue's post does not block the Week 17 recap later", f == [], f)

print("\n" + ("ALL PASS" if not fails else "%d FAILURE(S)" % fails))
sys.exit(1 if fails else 0)
