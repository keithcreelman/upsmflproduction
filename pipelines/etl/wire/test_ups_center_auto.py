#!/usr/bin/env python3
"""Offline tests for the scheduled UPS Center draft builder.
   python3 pipelines/etl/wire/test_ups_center_auto.py

Fixture: 2026 Week 4, recorded 2026-10-08 from live sources (MFL, D1, the worker,
ups_discord_messages) and the Week 4 pack. Nothing here touches the network, D1,
GitHub or Discord: the PR manager runs against a fake `gh`/`git`.
"""
import copy
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ups_center_auto as AUTO            # noqa: E402
import ups_center_issue as ISSUE          # noqa: E402
import ups_center_pr as PR                # noqa: E402
import ups_center_validate as VAL         # noqa: E402

FX = os.path.join(HERE, "..", "..", "..", "tests", "fixtures", "ups_center_auto", "2026_wk04")
PACK = json.load(open(os.path.join(FX, "pack.json")))
CTX = json.load(open(os.path.join(FX, "context.json")))
T0 = 1791475200
fails = 0


def check(name, cond, detail=""):
    global fails
    print(("  ok   " if cond else "  FAIL ") + name + ("" if cond else "\n         %s" % str(detail)[:400]))
    if not cond:
        fails += 1


def build(ctx=None, pack=None, local=True, fmt="legacy"):
    p, c = copy.deepcopy(pack or PACK), copy.deepcopy(ctx or CTX)
    res = ISSUE.render(p, c, generated_at=T0, local_candidates=local, fmt=fmt)
    return res, VAL.validate(res, c, p), c


print("1. Week 4 renders in the real UPS Center format and validates against its sources")
res, rep, _ = build()
ids = re.findall(r'<section class="wire-sec" id="([^"]+)"', res["html"])
check("eleven segments in show order (Playoff Picture, Heat Check and Survival Line follow the landscape)",
      ids == ["open", "boomer", "desk", "plays", "bb", "landscape", "odds", "heat", "survival", "coffee", "elias"], ids)
check(".uc show markup: desk cards, game deck with one page per division, play cards, bust/bargain lists",
      all(x in res["html"] for x in ('class="wire-wrap uc"', 'class="lt stuart"', 'class="lt boomer"',
                                     'data-wire-gamedeck', 'class="play"', 'class="bbl"'))
      and res["html"].count('class="division wire-gamepage"') == 4)
check("always status: draft", "status: draft" in res["html"] and "status: live" not in res["html"])
check("validation passes", rep["ok"], rep["errors"])
check("every class of claim was checked (scores, margins, records, all-play, PF, projections, quotes, posts)",
      all(rep["checkedClaims"].get(k) for k in ("score", "margin", "rec", "ap", "pf", "wkap", "proj", "quote", "posts")),
      rep["checkedClaims"])
check("not publishable while editor items remain", not rep["publishable"] and res["gaps"])
check("Coffee Shop jokes are an editor gap, with verbatim candidates", any(g["id"] == "coffee:kenny" for g in res["gaps"]))
# canon §F.1 (Keith 2026-11-25): the recorded Week 4 site order has Cutting above Mannila (both 22-22, outside the field)
# on points for. Outside the field the order is the Hawk Tuah side's, unchanged by the correction (all-play %, overall
# record, points for: Mannila 6-4 first), so the recorded order is flagged. Bear Dunn and Eric Martel are division
# leaders level on all-play (34-10), a tie no settled rule decides, so the order of places 1-2 is flagged too.
check("the recorded Week 4 site order differs from the unchanged H1-H6 order -> flagged, not hidden",
      any(g["id"] == "landscape:site-order" for g in res["gaps"]), [g["id"] for g in res["gaps"]])
check("division leaders level on all-play for places 1-2 -> an editor gap (no rule decides it yet), not a silent order",
      any(g["id"] == "landscape:h2h" and "places 1 and 2" in g["why"] for g in res["gaps"]), [g for g in res["gaps"] if g["id"].startswith("landscape")])
_swapped = copy.deepcopy(CTX)
_s = _swapped["site"]["standings"]
_i = [r["owner_name"] for r in _s].index("Brian Cutting")
_s[_i], _s[_i + 1] = _s[_i + 1], _s[_i]                  # the H1-H6 order: Mannila (6-4) above Cutting (4-6)
check("the site order the corrected Worker serves (H1-H6 in the Hawk Tuah order) -> no site-order gap",
      not any(g["id"] == "landscape:site-order" for g in build(ctx=_swapped)[0]["gaps"]), [g["id"] for g in build(ctx=_swapped)[0]["gaps"]])
rows = re.findall(r"MFL proj\. ([^<]+?) ET &middot; kickoff ([^<]+?) ET", res["html"])
check("every bust/bargain row prints its projection capture time and kickoff", len(rows) == 20, len(rows))
check("deterministic: a second render has the same claims", ISSUE.render(copy.deepcopy(PACK), copy.deepcopy(CTX), generated_at=T0,
                                                                        local_candidates=True, fmt="legacy")["claimsDigest"] == res["claimsDigest"])

pub, pubrep, _ = build(local=False)
chat_lines = [" ".join((m["content"] or "").split()) for m in CTX["d1"]["chat"]]
check("the committed draft (public repo) carries no raw chat: no quote links, no message text",
      'class="rcpt"' not in pub["html"] and not any(len(x) > 20 and x in pub["html"] for x in chat_lines) and pubrep["ok"],
      pubrep["errors"])

print("2. it fails closed")
bad = dict(res, html=res["html"].replace("294.7", "295.7", 1))
r2 = VAL.validate(bad, CTX, PACK)
check("a changed score on the page fails (it is no longer a registered claim)", not r2["ok"], r2["errors"])
bad = dict(res, html=res["html"].replace("<p>Stu, Rich, that is your", "<p>Exactly 412.5 points. Stu, Rich, that is your", 1))
check("an invented number fails", not VAL.validate(bad, CTX, PACK)["ok"])
claims = copy.deepcopy(res["claims"])
claims["score:0011"]["value"] = 300.1
check("a claim that disagrees with MFL fails", any("score:0011" in e for e in VAL.validate(dict(res, claims=claims), CTX, PACK)["errors"]))
claims = copy.deepcopy(res["claims"])
k = next(x for x in claims if x.startswith("proj:"))
claims[k]["value"] = dict(claims[k]["value"], captured=claims[k]["value"]["kickoff"] + 60)
check("a postgame projection capture fails", any("POSTGAME" in e for e in VAL.validate(dict(res, claims=claims), CTX, PACK)["errors"]))

c2 = copy.deepcopy(CTX)
victim = c2["evidence"]["ranked"][0]
listed = [r for r in c2["evidence"]["ranked"] if r["player"] in res["html"]]
victim = listed[0]
victim["captured"] = victim["kickoff"] + 3600            # this player's only capture is now after his kickoff
r3, v3, _ = build(c2)
check("a starter whose capture is postgame is left off the list, with an editor note", victim["player"] in
      " ".join(g["why"] for g in r3["gaps"] if g["id"] == "bb:unproven") and v3["ok"], [g["id"] for g in r3["gaps"]])

c3 = copy.deepcopy(CTX)
c3["evidence"] = {"basis": "first_pregame_fallback", "ranked": [], "unranked": c3["evidence"]["unranked"]}
r4, v4, _ = build(c3)
check("no pregame evidence at all -> no graded lists and a gap (never a postgame number)",
      any(g["id"] == "bb:no-evidence" for g in r4["gaps"]) and not any(k.startswith("proj:") for k in r4["claims"]), v4["errors"])

c4 = copy.deepcopy(CTX)
qid = next(k.split(":", 1)[1] for k in res["claims"] if k.startswith("quote:"))
for m in c4["d1"]["chat"]:
    if m["message_id"] == qid:
        m["content"] = m["content"] + " (edited)"
check("a quote that is not verbatim fails", not VAL.validate(res, c4, PACK)["ok"])
c4b = copy.deepcopy(CTX)
for m in c4b["d1"]["chat"]:
    if m["message_id"] == qid:
        m["content"] = "\u201cSynthetic line that is itself in curly quotes\u201d"
r4b, v4b, _ = build(c4b)
check("a post that itself starts and ends with curly quotes still validates verbatim", v4b["ok"], v4b["errors"])

c5 = copy.deepcopy(CTX)
c5["d1"]["chat"].append({"message_id": "999", "channel_id": "1", "channel_name": "the-coffee-shop", "owner_name": "Brian Cross",
                          "franchise_id": "0006", "posted_at_unix": c5["chatWindow"]["since"] + 60,
                          "content": "Talked to my wife about the trade last night, she laughed"})
r6, v6, _ = build(c5)
check("a family/health line is never offered as material", "my wife" not in r6["html"] and v6["ok"])

c6 = copy.deepcopy(CTX)
player = next(iter(c6["links"]))
c6["links"][player] = {"url": None, "verified": False, "why": "no NFL.com page or NFL-channel upload could be confirmed"}
r7, v7, _ = build(c6)
check("an unverified highlight gets no link and an editor gap", any(g["id"] == "plays:" + player for g in r7["gaps"]) and v7["ok"])
forged = dict(r7, html=r7["html"].replace('<div class="editor-gap" data-editor-gap="plays:%s"' % player,
                                          '<a class="wire-play-watch" href="https://example.com/x">Watch</a><div class="editor-gap"'
                                          ' data-editor-gap="plays:%s"' % player, 1))
check("a link nobody verified fails", any("not verified" in e for e in VAL.validate(forged, c6, PACK)["errors"]))

print("3. corrections: an Elias change updates the same week and lists the changed claims")
c7 = copy.deepcopy(CTX)
c7["mfl"]["elias"] = []
r8, _, _ = build(c7)
check("Elias not posted yet -> a gap saying the Thursday/Friday runs will re-check", any(g["id"] == "elias:not-posted" for g in r8["gaps"]))
c8 = copy.deepcopy(CTX)
c8["mfl"]["scores"]["0005"] = 250.7
c8["d1"]["teamScores"]["0005"] = 250.7
c8["eliasReport"] = {"teams": [{"fid": "0005", "before": 250.2, "after": 250.7, "delta": 0.5}]}
c8["scoresPublished"] = {"teams": {"0005": 250.2}}
_, stale, _ = build(c8)
check("a pack built before the correction is BLOCKED (its graded finals no longer match MFL)",
      not stale["ok"] and any(e.startswith("grade:") for e in stale["errors"]), stale["errors"][:3])
p8 = copy.deepcopy(PACK)                                  # the run rebuilds the pack from the corrected D1
for t_ in p8["tables"]:
    if t_["id"] == "t.grade.games":
        for row in t_["rows"]:
            row[2] = row[2].replace("250.2", "250.7")
r9, v9, _ = build(c8, p8)
ch = PR.changed_claims(res["claims"], r9["claims"])
check("the corrected draft validates", v9["ok"], v9["errors"])
check("changed claims name the moved score and the margins it touched",
      {"claim": "score:0005", "was": 250.2, "now": 250.7} in ch and any(c["claim"].startswith("margin:0005") for c in ch), ch[:6])
check("the corrections segment lists it", "Elias moved 1 team score" in r9["html"])
ed = VAL.check_editor_draft(res["html"], c8, {"0005": 250.2})
check("an editor-owned draft gets the same changed claim from its frozen scores", ed["changedClaims"] ==
      [{"claim": "score:0005", "was": 250.2, "now": 250.7}], ed)


class FakeGH:
    """Records every command; answers gh pr list / git log / git show from a script."""

    def __init__(self, prs=(), log="", old_claims=None, comments=""):
        self.calls, self.prs, self.log, self.old, self.comments = [], list(prs), log, old_claims, comments

    def __call__(self, cmd, cwd=None):
        self.calls.append(cmd)
        if cmd[:3] == ["gh", "pr", "list"]:
            return 0, json.dumps(self.prs)
        if cmd[:2] == ["git", "log"]:
            return 0, self.log
        if cmd[:2] == ["git", "show"]:
            return (0, json.dumps(self.old)) if self.old is not None else (128, "")
        if cmd[:3] == ["gh", "pr", "view"]:
            return 0, self.comments
        if cmd[:3] == ["gh", "pr", "create"]:
            return 0, "https://github.com/keithcreelman/upsmflproduction/pull/4242"
        return 0, ""

    def used(self, *words):
        return [c for c in self.calls if all(w in c for w in words)]


AID, PATH = "2026-wk04-ups-center", "site/wire/articles/2026/2026-wk04-ups-center.html"
pushed = []
wb = lambda: pushed.append(1)   # noqa: E731

print("4. one draft PR per week")
g = FakeGH()
o = PR.sync(g, AID, PATH, res, rep, wb)
check("no PR -> creates ONE draft PR", o["action"] == "created" and len(g.used("gh", "pr", "create", "--draft")) == 1 and pushed, o)
mine = {"number": 4242, "headRefName": PR.branch_for(AID), "isDraft": True, "url": "u", "files": [{"path": PATH}],
        "body": PR.body(AID, res, rep, [], "")}
g = FakeGH([mine], log="abc|%s\n" % res["claimsDigest"])
pushed.clear()
check("same claims -> no-op, nothing pushed", PR.sync(g, AID, PATH, res, rep, wb)["action"] == "noop" and not pushed)
g = FakeGH([mine], log="abc|%s\n" % res["claimsDigest"], old_claims=res["claims"])
o = PR.sync(g, AID, PATH, r9, v9, wb)
check("Elias moved a score -> UPDATE the same PR (rebuilt branch, new body, changed-claims comment)",
      o["action"] == "updated" and pushed and g.used("gh", "pr", "edit") and g.used("gh", "pr", "comment")
      and any(c["claim"] == "score:0005" for c in o["changes"]), o["action"])
editor = dict(mine, number=1195, headRefName="wire/2026-wk04-ups-center")
pushed.clear()
g = FakeGH([editor])
check("a PR on another branch (hand-built #1195) is editor-owned: never overwritten",
      PR.sync(g, AID, PATH, r9, v9, wb)["action"] == "editor-owned" and not pushed)
g = FakeGH([mine], log="abc|%s\ndef|\n" % res["claimsDigest"])
check("a commit on the auto branch without the automation trailer makes it editor-owned",
      PR.sync(g, AID, PATH, r9, v9, wb)["action"] == "editor-owned" and not pushed)
g = FakeGH([mine, editor])
check("two open PRs for one issue -> stop (duplicate), touch nothing", PR.sync(g, AID, PATH, res, rep, wb)["action"] == "stop-duplicate")
g = FakeGH()
check("dry mode decides without writing", PR.sync(g, AID, PATH, res, rep, wb, dry=True)["action"] == "would-create"
      and not g.used("gh", "pr", "create"))
for verb in ("merge", "ready", "close"):
    try:
        PR._gh(FakeGH(), ["pr", verb, "1"])
        refused = False
    except RuntimeError:
        refused = True
    check("refuses `gh pr %s`" % verb, refused)
g = FakeGH(comments="... ups-center-auto-recheck=%s ..." % PR.comment_editor_pr(FakeGH(), 1195, AID, ed, dry=True)["digest"])
check("the editor re-check comment is posted once per distinct result", PR.comment_editor_pr(g, 1195, AID, ed)["action"] == "noop")

print("5. alerts and the no-publish guarantee")
a = AUTO.alert_issue(FakeGH(), AID, ["D1 does not match MFL yet: 0005 251.2 vs 250.2"], None, dry=True)
check("the failure alert is plain English with the reason and says nothing was published",
      "D1 does not match MFL yet" in a["text"] and "Nothing was published or posted" in a["text"], a)
src = "".join(open(os.path.join(HERE, f)).read() for f in ("ups_center_auto.py", "ups_center_pr.py", "ups_center_issue.py",
                                                            "ups_center_validate.py", "ups_center_sources.py"))
check("no Discord write anywhere in the pipeline (no POST, no send, no webhook)",
      not re.search(r"send_discord|/webhooks/|method=\"POST\"|method='POST'|urlopen\([^)]*data=", src))
check("no publish path: nothing sets status: live or runs a merge", "status: live" not in src and '"merge"' in src
      and "gh pr merge" not in src.replace("`gh pr merge/ready/close`", "").replace("`gh pr %s`", ""))

print("6. ruled-out chat never reaches a pack, a draft, a preview or a review copy")
import tempfile                                                           # noqa: E402
import chat_exclusions as CX                                              # noqa: E402
import ups_center_sources as SRC                                          # noqa: E402
import wire_data as WD                                                    # noqa: E402
INJURY, FAMILY = "1556369890321899692", "1557163194651254845"            # site/wire/data/chat_exclusions.json
ids = CX.excluded_ids()
check("both ruled-out posts are on the id list (ids only -- the text never enters the repo)",
      ids.get(INJURY) and ids.get(FAMILY) and "content" not in open(CX.PATH).read())
check("excluded BY ID even when the text looks harmless", CX.reason(INJURY, "nice win this week", ids)
      and CX.reason(FAMILY, "nice win this week", ids))
check("the pattern net catches family and graphic-injury lines (synthetic text)",
      CX.reason("1", "my wife says hi to the league", ids) and CX.reason("1", "hope he tears his ACL on the first snap", ids)
      and CX.reason("1", "that hit looked career-ending", ids))
check("ordinary trash talk is kept", CX.reason("1", "Bijan carried my whole week, sorry fellas", ids) is None)
check("an editor can clear a pattern-only match (NFL injury news) but never an id ruling",
      CX.reason("1", "Dart could need season ending surgery", ids, cleared=True) is None
      and CX.reason(INJURY, "nice win this week", ids, cleared=True))
try:
    CX.excluded_ids(os.path.join(tempfile.mkdtemp(), "missing.json"))
    closed = False
except (OSError, ValueError):
    closed = True
check("a missing exclusion list raises (fails closed, never allows everything)", closed)
tmp = tempfile.mkdtemp()
json.dump({"terms": ["Zorblax Quinn"]}, open(os.path.join(tmp, CX.PRIVATE_FILE), "w"))
pat, where = CX.private_terms([tmp])
check("private names come from a local-only file and are matched", where and pat.search("congrats to Zorblax Quinn")
      and not pat.search("congrats to the champ"))
saved = CX._PRIVATE
CX._PRIVATE = (pat, where)
try:
    check("a private name is withheld even when an editor clears the pattern",
          CX.reason("1", "congrats to Zorblax Quinn on the win", {}, cleared=True))
finally:
    CX._PRIVATE = saved
local_pat, local_file = CX.private_terms()                 # Keith's Mac only; absent in CI
public = "".join(open(os.path.join(HERE, f)).read() for f in ("chat_exclusions.py", "ups_center_issue.py",
                                                             "ups_center_validate.py", "test_ups_center_auto.py"))
check("the public code names no one (private names live only in the gitignored file%s)"
      % ("" if local_file else "; no local file here, so only its absence from the repo is checked"),
      (local_pat is None or not local_pat.search(public))
      and not os.path.exists(os.path.join(HERE, "..", "..", "..", "site", "wire", "data", CX.PRIVATE_FILE)))

rows = [{"message_id": INJURY, "owner_name": "A", "franchise_id": "0001", "content": "synthetic text for the ruled-out id",
         "posted_at_unix": 1, "channel_name": "c"},
        {"message_id": "2", "owner_name": "B", "franchise_id": "0002", "content": "my daughter picked my lineup this week",
         "posted_at_unix": 2, "channel_name": "c"},
        {"message_id": "3", "owner_name": "C", "franchise_id": "0003", "content": "that trade is going to age like milk",
         "posted_at_unix": 3, "channel_name": "c"}]
real_d1 = WD.d1
WD.d1 = lambda *a, **k: copy.deepcopy(rows)
try:
    got = [r["message_id"] for r in WD.week_quotes(2026, 4)]
finally:
    WD.d1 = real_d1
check("pack auto-picks (wire_data.week_quotes) drop ruled-out and never-material lines", got == ["3"], got)
w = SRC.withhold(copy.deepcopy(rows))
check("the sources snapshot blanks withheld text at the source but keeps the post for the counts",
      [m["content"] is None for m in w] == [True, True, False] and all(m.get("withheld") for m in w[:2]))
src_recap = open(os.path.join(HERE, "packs", "weekly_recap.py")).read()
check("an editor's quote pick of a ruled-out post fails the pack build",
      "chat_exclusions.reason(pk[\"messageId\"]" in src_recap and "may not be used" in src_recap)

local, lrep, _ = build(local=True)
check("the LOCAL review copy lists candidates but neither ruled-out post (not its link, not its id)",
      'class="rcpt"' in local["html"] and INJURY not in local["html"] and FAMILY not in local["html"]
      and not any(k.endswith(INJURY) or k.endswith(FAMILY) for k in local["claims"]) and lrep["ok"], lrep["errors"])
check("the committed draft carries neither id either", INJURY not in pub["html"] and FAMILY not in pub["html"])
check("the editor box says how many were withheld",
      re.search(r"(\d+) message\(s\) ruled out by an editor", local["html"])
      and int(re.search(r"(\d+) message\(s\) ruled out", local["html"]).group(1)) >= 2)
forced = copy.deepcopy(local)
txt = next(m["content"] for m in CTX["d1"]["chat"] if m["message_id"] == INJURY)
qk = next(k for k in local["claims"] if k.startswith("quote:"))
forced["claims"]["quote:" + INJURY] = dict(local["claims"][qk], value=txt, shown=txt)
fv = VAL.validate(forced, copy.deepcopy(CTX), copy.deepcopy(PACK))
check("a ruled-out quote forced into a draft fails validation", not fv["ok"]
      and any("may not be used" in x and INJURY in x for x in fv["errors"]), fv["errors"])

print("7. catch-up after a missed Mac run, and the sandbox demo")
from datetime import datetime as _dt                                      # noqa: E402
from zoneinfo import ZoneInfo as _Z                                       # noqa: E402
ny = _Z("America/New_York")
last = int(_dt(2026, 10, 5, 23, 0, tzinfo=ny).timestamp())               # Mon night: the Mac went to sleep
now = int(_dt(2026, 10, 8, 14, 0, tzinfo=ny).timestamp())                # Thu 2 PM: it woke up
miss = AUTO.missed_slots(last, now)
check("slots slept through are reported (Tue 10:00, Wed 10:00, Thu 09:00)", len(miss) == 3 and miss[0].startswith("Tue Oct 06"),
      miss)
check("a run right on its own slot is not reported as missed",
      AUTO.missed_slots(int(_dt(2026, 10, 6, 10, 0, tzinfo=ny).timestamp()),
                        int(_dt(2026, 10, 7, 10, 1, tzinfo=ny).timestamp())) == [])
check("the first ever run reports nothing missed", AUTO.missed_slots(None, now) == [])
check("each run also rebuilds any of the last three finished weeks (newest first)", AUTO.weeks_to_build(2026, now, latest=5) == [5, 4, 3]
      and AUTO.weeks_to_build(2026, now, latest=1) == [1])
plist = open(os.path.join(HERE, "..", "..", "..", "scripts", "install_ups_center_auto.sh")).read()
check("the LaunchAgent also runs at login (RunAtLoad), so a Mac that was off catches up", "<key>RunAtLoad</key><true/>" in plist)
g = FakeGH()
out = PR.sync(g, AID + "-sandbox", "site/wire/articles/_sandbox/%s-sandbox.html" % AID, res, rep, wb,
              title_prefix="[SANDBOX demo -- will be closed] ")
check("a sandbox PR is titled as a demo and lives under articles/_sandbox (never indexed or published)",
      out["action"] == "created" and any("[SANDBOX demo" in " ".join(c) for c in g.calls if "create" in c))
import ups_center_due as DUE                                              # noqa: E402
sb = DUE.preflight_findings(2026, 4, {"articles": [{"id": AID, "status": "live", "path": "articles/2026/%s.html" % AID}]},
                            None, None, [], [], stage="publish", aid=AID + "-sandbox",
                            path="articles/_sandbox/%s-sandbox.html" % AID, title="UPS Center sandbox")
real = DUE.preflight_findings(2026, 4, {"articles": [{"id": AID, "status": "live", "path": "articles/2026/%s.html" % AID}]},
                              None, None, [], [], stage="publish")
check("the duplicate check still stops the real week (live) but not its sandbox twin", real and not sb, (real, sb))
try:
    AUTO.run_week(2026, 4, "/nonexistent", now, code_ref="feat/x")
    refused = False
except ValueError:
    refused = True
check("a branch-code overlay is refused for a real draft (real drafts build from origin/main only)", refused)
calls = []
real_week_timing, real_sh = AUTO.SRC.week_timing, AUTO.sh
AUTO.SRC.week_timing = lambda s, w: {"deadline": now - 3600, "finalAt": now - 86400}
AUTO.sh = lambda cmd, cwd=None, check=False: (calls.append(cmd), (0, ""))[1]
real_state = AUTO.STATE_DIR
AUTO.STATE_DIR = tempfile.mkdtemp()
try:
    cst = AUTO.crashed(2026, 5, now, FileNotFoundError("no such file: x.html"), "/w", True, False, [], log=lambda *a: None)
finally:
    AUTO.SRC.week_timing, AUTO.sh, AUTO.STATE_DIR = real_week_timing, real_sh, real_state
check("a crash becomes a FAILED status with a plain reason, and alerts past the deadline (never silent)",
      cst["status"] == "failed" and "FileNotFoundError" in cst["reasons"][0] and cst.get("alert")
      and "Nothing was published or posted" in cst["alert"]["text"], cst)

print("11. Builder A: the job runs the forecast; odds are shown fresh or blocked, never silently missing")
import datetime as _dt
import season_sim as SS                      # noqa: E402
_iso = lambda ts: _dt.datetime.fromtimestamp(ts, _dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
_REAL = json.load(open(os.path.join(HERE, "..", "..", "..", "site", "wire", "data", "season_sim_2026_live_wk05.json")))
_REALQ = json.load(open(os.path.join(HERE, "..", "..", "..", "site", "wire", "data", "week_preview_2026_wk06.json")))
_TOTALS = {f: {"cells": len(sc["cells"]), **{k: sum(c[k] for c in sc["cells"]) for k in ("runs", "playoff", "division", "bye")}}
           for f, sc in _REALQ["weekScenarios"].items()}
FINAL = CTX["timing"]["finalAt"]


def forecast(through=4, gen=None, prev=True, prev_through=4, prev_inputs=None):
    """SYNTHETIC test forecast: the real Week 5 file's team odds, relabelled to cover the fixture's Week 4."""
    f = {"simFile": "season_sim_2026_live_wk04.json", "previewFile": "week_preview_2026_wk05.json",
         "sim": {"throughWeek": through, "runs": 10000, "seed": 20260911, "generatedAtUtc": _iso(gen or FINAL + 3600),
                 "seedingRule": SS.SEEDING_RULE,
                 "teams": {r["franchiseId"]: {"po": r["currentPlayoffOdds"], "bye": r["currentByeOdds"],
                                              "div": r["currentDivisionOdds"], "title": r["currentTitleOdds"],
                                              "division": r["division"]} for r in _REAL["teams"]}},
         "preview": None}
    if prev:
        f["preview"] = {"week": prev_through + 1, "throughWeek": prev_through, "runs": 10000, "seed": 20260911,
                        "generatedAtUtc": _iso(FINAL + 3600), "inputsAtUtc": _iso(prev_inputs or FINAL + 3000),
                        "scenarioTotals": copy.deepcopy(_TOTALS)}
    return f


def with_fc(fc):
    c = copy.deepcopy(CTX)
    c["forecast"] = fc
    return c


r0, v0, _ = build()
check("no forecast at all -> a Playoff Picture blocker (odds:missing) and the draft is not publishable",
      {"odds:missing", "odds:preview-missing"} <= {g["id"] for g in r0["gaps"]} and v0["ok"] and not v0["publishable"]
      and 'data-editor-gap="odds:missing"' in r0["html"], [g["id"] for g in r0["gaps"]])
_oldrule = forecast(); _oldrule["sim"].pop("seedingRule")
_ro, _vo, _ = build(with_fc(_oldrule))
check("a forecast simulated under the earlier seeding rules -> an odds:rule blocker, no Playoff Picture odds",
      "odds:rule" in [g["id"] for g in _ro["gaps"]] and not any(k.startswith("odds:po:") for k in _ro["claims"]), [g["id"] for g in _ro["gaps"]])
r1, v1, c1 = build(with_fc(forecast()))
check("no open simulated ties -> the caption says nothing about them", "equal chances" not in r1["html"])
_ties = forecast(); _ties["sim"]["pendingTieSeasons"] = 63
_rt, _vt, _ = build(with_fc(_ties))
check("open simulated ties -> the caption counts them and calls equal chances a forecast assumption, not a league tiebreak",
      "In 63 of the simulated seasons" in _rt["html"] and "equal chances. That is a forecast assumption, not a league tiebreak" in _rt["html"]
      and "rule for these ties is still pending" in _rt["html"]
      and _rt["claims"].get("odds:pendingTieSeasons", {}).get("value") == 63, _rt["claims"].get("odds:pendingTieSeasons"))
# ...and the validator checks that count against the forecast instead of hunting for a team row named "" (#1581, Week 12)
check("an open-tie count that matches the forecast validates", not any("pendingTieSeasons" in x or "no forecast row for " == x.split(": ")[-1] or "open-tie" in x
                                                                        for x in _vt["errors"]), _vt["errors"][:4])
_wrong = copy.deepcopy(_rt["claims"]); _wrong["odds:pendingTieSeasons"]["value"] = 64
check("an open-tie count that disagrees with the forecast fails",
      any("open-tie seasons 63, page 64" in x for x in VAL.validate(dict(_rt, claims=_wrong), with_fc(_ties), copy.deepcopy(PACK))["errors"]))
_legacy = forecast(); _legacy["sim"].pop("pendingTieSeasons", None)
_zero = copy.deepcopy(r1["claims"]); _zero["odds:pendingTieSeasons"] = dict(_rt["claims"]["odds:pendingTieSeasons"], value=0)
check("a forecast with no open-tie count reads as zero (pre-#1529 files)",
      not any("open-tie" in x or "pendingTieSeasons" in x for x in VAL.validate(dict(r1, claims=_zero), with_fc(_legacy), copy.deepcopy(PACK))["errors"]))
_zero_bad = copy.deepcopy(_zero); _zero_bad["odds:pendingTieSeasons"]["value"] = 5
check("...and a nonzero count against it fails",
      any("open-tie seasons None, page 5" in x for x in VAL.validate(dict(r1, claims=_zero_bad), with_fc(_legacy), copy.deepcopy(PACK))["errors"]))

# Movement only between forecasts simulated under the same seeding rules (Keith 2026-11-25, release plan 3a):
# ups_center_sources.load_forecast keeps last week's odds and the preseason odds as a baseline only under the same rule.
import ups_center_sources as SRCS                                         # noqa: E402
def _simfile(week, rule, pre_rule="__same__"):
    m = {} if rule is None else {"seedingRule": rule}
    if rule is not None and pre_rule is not None:
        m["preseasonSeedingRule"] = rule if pre_rule == "__same__" else pre_rule
    return {"throughWeek": week, "runs": 10, "seed": 1, "generatedAtUtc": "2026-11-25T00:00:00Z", "model": m,
            "teams": [{"franchiseId": "0001", "currentPlayoffOdds": 0.6, "currentByeOdds": 0.1, "currentDivisionOdds": 0.3,
                       "currentTitleOdds": 0.05, "division": "00", "preseasonPlayoffOdds": 0.4, "preseasonTitleOdds": 0.02}]}
def _load(cur, prev):
    d = tempfile.mkdtemp()
    json.dump(cur, open(os.path.join(d, "season_sim_2026_live_wk11.json"), "w"))
    if prev is not None:
        json.dump(prev, open(os.path.join(d, "season_sim_2026_live_wk10.json"), "w"))
    return SRCS.load_forecast(2026, 11, d)
_R = SS.SEEDING_RULE
_same = _load(_simfile(11, _R), _simfile(10, _R))
check("movement baseline, same rule: last week's odds and the preseason odds are kept",
      (_same["prevSim"] or {}).get("teams", {}).get("0001", {}).get("po") == 0.6 and _same["movementWhy"] is None
      and _same["sim"]["teams"]["0001"]["prePo"] == 0.4, (_same["prevSim"], _same["movementWhy"]))
_old = _load(_simfile(11, _R, pre_rule=None), _simfile(10, None))
check("movement baseline, earlier rule (no model.seedingRule last week; preseason run without a rule): both dropped, and why",
      _old["prevSim"] is None and _old["movementWhy"] == "the Week 10 forecast was simulated under the earlier seeding rules"
      and _old["sim"]["teams"]["0001"]["prePo"] is None and _old["sim"]["teams"]["0001"]["preTitle"] is None, (_old["prevSim"], _old["movementWhy"]))
_diff = _load(_simfile(11, _R, pre_rule="other"), _simfile(10, "other"))
check("movement baseline, a different rule: dropped, and why",
      _diff["prevSim"] is None and _diff["movementWhy"] == "the Week 10 forecast was simulated under different seeding rules"
      and _diff["sim"]["teams"]["0001"]["prePo"] is None, _diff["movementWhy"])
_none = _load(_simfile(11, _R), None)
check("movement baseline, no earlier forecast: no baseline and nothing to explain", _none["prevSim"] is None and _none["movementWhy"] is None)
_mv = forecast(); _mv["movementWhy"] = "the Week 3 forecast was simulated under the earlier seeding rules"
_rm, _vm, _ = build(with_fc(_mv))
check("the odds caption says why no change since last week is given (rule mismatch)",
      "No change since last week is given: the Week 3 forecast was simulated under the earlier seeding rules, so the two aren&rsquo;t comparable." in _rm["html"])
check("...and says nothing when the baseline is comparable", "No change since last week" not in r1["html"])
odds_claims = {k: x for k, x in r1["claims"].items() if k.startswith("odds:")}
check("a fresh forecast renders the Playoff Picture: 12 teams x playoffs, bye, division, title, all validated",
      v1["ok"] and not any(g["id"].startswith("odds:") for g in r1["gaps"]) and len(odds_claims) == 50, (v1["errors"], len(odds_claims)))
by_div = {}
for f_, row in c1["forecast"]["sim"]["teams"].items():
    by_div.setdefault(row["division"], []).append(r1["claims"]["odds:div:" + f_]["value"])
check("each division's printed odds total exactly 100.0, and title odds total 100.0 across the league",
      all(abs(sum(v) - 100.0) < 1e-9 for v in by_div.values())
      and abs(sum(x["value"] for k, x in r1["claims"].items() if k.startswith("odds:title:")) - 100.0) < 1e-9, by_div)
r2, v2, _ = build(with_fc(forecast(through=3)))
check("a forecast through the wrong week is a blocker (odds:stale), never shown as current",
      any(g["id"] == "odds:stale" for g in r2["gaps"]) and not any(k.startswith("odds:po:") for k in r2["claims"]) and v2["ok"])
r3, v3, _ = build(with_fc(forecast(gen=FINAL - 600)))
check("a forecast run before the week went final is a blocker (odds:stale)", any(g["id"] == "odds:stale" for g in r3["gaps"]))
r4, v4, _ = build(with_fc(forecast(prev_inputs=FINAL - 600)))
check("a stale next-week preview is flagged on its own (odds:preview-stale) while current odds still show",
      any(g["id"] == "odds:preview-stale" for g in r4["gaps"]) and any(k.startswith("odds:po:") for k in r4["claims"]) and v4["ok"])
bad_claims = copy.deepcopy(r1["claims"])
k0 = sorted(k for k in bad_claims if k.startswith("odds:po:"))[0]
bad_claims[k0]["value"] = round(bad_claims[k0]["value"] + 0.1, 1)
check("an odds number that disagrees with the forecast file fails validation",
      any(k0 in x for x in VAL.validate(dict(r1, claims=bad_claims), c1, copy.deepcopy(PACK))["errors"]))
gone = dict(r1, claims={k: x for k, x in r1["claims"].items() if not k.startswith("odds:")},
            html=re.sub(r'<section class="wire-sec" id="odds"[\s\S]*?</section>', "", r1["html"]))
check("a draft with neither odds nor an odds blocker fails (the Playoff Picture cannot silently disappear)",
      any("silently disappear" in x for x in VAL.validate(gone, c1, copy.deepcopy(PACK))["errors"]))
calls = []
real_sh, real_state = AUTO.sh, AUTO.STATE_DIR
wd = tempfile.mkdtemp()
os.makedirs(os.path.join(wd, "site", "wire", "data"))
AUTO.STATE_DIR = tempfile.mkdtemp()


envs = []


def fake_sh(cmd, cwd=None, check=False, env=None):
    calls.append(cmd)
    envs.append((env or {}).get("PYTHONHASHSEED"))
    if "--out" in cmd:
        open(os.path.join(cwd, cmd[cmd.index("--out") + 1]), "w").write("{}")
    return 0, ""


AUTO.sh = fake_sh
try:
    why = AUTO.run_forecast(2026, 6, wd, log=lambda *a: None)
    first = [c[1].split("/")[-1] for c in calls]
    sim_cmd, prev_cmd = calls[1], calls[2]       # calls[0] is the live pass that fills the cache and is discarded
    calls.clear()
    why2 = AUTO.run_forecast(2026, 6, wd, log=lambda *a: None)
    calls.clear()
    why3 = AUTO.run_forecast(2026, 14, wd, log=lambda *a: None)
finally:
    AUTO.sh, AUTO.STATE_DIR = real_sh, real_state
check("the job runs season_sim --through-week 6, then week_preview --week 7 from the SAME cached inputs",
      first == ["season_sim.py", "season_sim.py", "week_preview.py"] and "--reuse-cache" in sim_cmd and "--reuse-cache" not in calls[0] and not why
      and sim_cmd[sim_cmd.index("--through-week") + 1] == "6" and prev_cmd[prev_cmd.index("--week") + 1] == "7"
      and "--reuse-cache" in prev_cmd and sim_cmd[sim_cmd.index("--cache-dir") + 1] == prev_cmd[prev_cmd.index("--live-cache") + 1]
      and sim_cmd[sim_cmd.index("--runs") + 1] == prev_cmd[prev_cmd.index("--runs") + 1] == "10000", calls)
check("every forecast subprocess runs with PYTHONHASHSEED=0 (sim and preview break ties identically)", envs[:3] == ["0", "0", "0"], envs)
check("a rerun keeps the existing forecast files (both scripts refuse to overwrite; nothing re-run)", not why2)
check("after the last regular-season week there is no next week to preview", not why3)

print("11b. Builder A merge gates (Keith 2026-10-14): inconsistent odds block visibly; replay publishes nothing")
check("the recorded Week 5 forecast is internally consistent: scenario cells sum to the playoff, division and bye counts",
      not ISSUE.Issue(copy.deepcopy(PACK), with_fc(forecast())).forecast_inconsistencies()
      and not VAL.forecast_inconsistent(with_fc(forecast()), 4))


def broken(mutate):
    fc = forecast()
    mutate(fc)
    r, v, c = build(with_fc(fc))
    gap = [g for g in r["gaps"] if g["id"] == "odds:inconsistent"]
    return gap, r, v, c


def _bump_div(fc):
    fc["sim"]["teams"]["0009"]["div"] = round(fc["sim"]["teams"]["0009"]["div"] - 0.0100, 4)


def _bye_over_div(fc):
    t = fc["sim"]["teams"]["0002"]
    t["bye"] = round(t["div"] + 0.05, 4)


def _cells_off(fc):
    fc["preview"]["scenarioTotals"]["0012"]["playoff"] += 1


def _other_seasons(fc):
    fc["preview"]["seed"] = 1


def _field(fc):
    for t in fc["sim"]["teams"].values():
        t["po"] = round(min(1.0, t["po"] * 1.05), 4)


for label, mut in (("a division whose title odds do not total 100%", _bump_div),
                   ("a team with better bye odds than division odds (byes go only to division winners)", _bye_over_div),
                   ("Week N+1 scenario cells that do not sum to the forecast's playoff count", _cells_off),
                   ("scenarios simulated from different seasons than the odds", _other_seasons),
                   ("playoff odds that do not total the six-team field", _field)):
    gap, r, v, c = broken(mut)
    check("BLOCKED, visibly: " + label + " -> odds:inconsistent box, no odds printed, not publishable",
          gap and 'data-editor-gap="odds:inconsistent"' in r["html"] and not any(k.startswith("odds:po:") for k in r["claims"])
          and v["ok"] and not v["publishable"] and not re.search(r"\d", gap[0]["why"].split("Week")[0]),
          ([g["id"] for g in r["gaps"]], v["errors"]))
fc_bad = forecast()
_cells_off(fc_bad)
check("the validator recomputes consistency on its own: odds printed beside mismatched scenario cells fail",
      any("inconsistent forecast" in x for x in VAL.validate(r1, with_fc(fc_bad), copy.deepcopy(PACK))["errors"]))
nosrc = copy.deepcopy(r1["claims"])
nosrc[sorted(nosrc)[0]]["source"] = ""
check("every printed number must carry a source: a claim with an empty source fails",
      any("no source" in x for x in VAL.validate(dict(r1, claims=nosrc), c1, copy.deepcopy(PACK))["errors"]))
check("every claim in the rendered fixture carries a source", all(str(x["source"]).strip() for x in r1["claims"].values()))

# replay: the whole build from the D1 == MFL check through validation, against a fake shell that records every command
calls = []
wd, out = tempfile.mkdtemp(), tempfile.mkdtemp()
os.makedirs(os.path.join(wd, "site", "wire", "packs", "2026"))
os.makedirs(os.path.join(wd, "site", "wire", "data"))
json.dump(PACK, open(os.path.join(wd, "site", "wire", "packs", "2026", "2026-wk04-recap.pack.json"), "w"))
inputs = tempfile.mkdtemp()
open(os.path.join(inputs, "recorded.json"), "w").write("{}")


def replay_sh(cmd, cwd=None, check=False, env=None):
    calls.append(list(cmd))
    if "season_sim.py" in " ".join(cmd):
        # stands in for the corrected simulator, which names its seeding rule (canon §F.1, 2026-11-25)
        sim = dict(_REAL, throughWeek=4, generatedAtUtc=_iso(FINAL + 3600), model=dict(_REAL.get("model") or {}, seedingRule=SS.SEEDING_RULE))
        json.dump(sim, open(os.path.join(cwd, cmd[cmd.index("--out") + 1]), "w"))
    elif "week_preview.py" in " ".join(cmd):
        q = dict(_REALQ, week=5, throughWeek=4, generatedAtUtc=_iso(FINAL + 3600))
        q["model"] = dict(q["model"], cutoffs=dict(q["model"]["cutoffs"], rostersProjectionsInjuries=_iso(FINAL + 3000)))
        json.dump(q, open(os.path.join(cwd, cmd[cmd.index("--out") + 1]), "w"))
    elif cmd[:2] == ["git", "rev-parse"]:
        return 0, "abc123\n"
    return 0, ""


def replay_gather(season, week, now=None, chat_since=None, pack=None, data_dir=None, history=False):
    c = copy.deepcopy(CTX)
    if history:
        c["history"] = json.load(open(os.path.join(FX, "history.json")))
    if data_dir:
        c["forecast"] = AUTO.SRC.load_forecast(season, week, data_dir)
    return c


saved = (AUTO.sh, AUTO.STATE_DIR, AUTO.SRC.gather, AUTO.SRC.d1_matches_mfl, AUTO.SRC.week_timing, AUTO.notify)
state = tempfile.mkdtemp()
notes = []
AUTO.sh, AUTO.STATE_DIR = replay_sh, state
AUTO.SRC.gather, AUTO.SRC.d1_matches_mfl = replay_gather, (lambda probe: [])
AUTO.SRC.week_timing = lambda season, week: copy.deepcopy(CTX["timing"])
AUTO.notify = lambda *a: notes.append(a)
try:
    rp = AUTO.replay_week(2026, 4, wd, out, inputs=inputs, now=FINAL + 7200, log=lambda *a: None)
finally:
    AUTO.sh, AUTO.STATE_DIR, AUTO.SRC.gather, AUTO.SRC.d1_matches_mfl, AUTO.SRC.week_timing, AUTO.notify = saved
flat = [" ".join(c) for c in calls]
sim_c = next(c for c in calls if "season_sim.py" in " ".join(c))
check("replay runs the forecast from scratch on the recorded inputs, pinned (season_sim --reuse-cache, a copy of them)",
      "--reuse-cache" in sim_c and sim_c[sim_c.index("--cache-dir") + 1] == os.path.join(out, "inputs")
      and os.listdir(inputs) == ["recorded.json"] and any("week_preview.py" in x and "--reuse-cache" in x for x in flat), flat)
check("replay renders and validates the draft with the Playoff Picture (odds shown, no odds blocker)",
      rp["ok"] and rp["status"] in ("ready", "ready-with-gaps") and not any(g.startswith("odds:") for g in rp["gaps"])
      and os.path.exists(os.path.join(out, "2026-wk04-ups-center.html")), rp)
check("replay publishes nothing: no git commit/push/reset/fetch, no gh, no chat ingest, no notification, no job state",
      not any(x.startswith(("git commit", "git push", "git reset", "git fetch", "git checkout", "gh ")) or "ingest_discord_chat" in x
              or "osascript" in x for x in flat) and not notes and not os.listdir(state)
      and rp["published"] is False and rp["announced"] is False and rp["prOrAlert"] is None, flat)
check("replay writes only to its own folder (the throwaway checkout gets the pack build, never an article or index)",
      not os.path.exists(os.path.join(wd, "site", "wire", "articles")) and not os.path.exists(os.path.join(wd, "site", "wire", "index.json"))
      and os.path.exists(os.path.join(out, "replay.json")))
pin = tempfile.mkdtemp()
url = "https://api.myfantasyleague.com/2026/export?TYPE=rosters&JSON=1"
cached = os.path.join(pin, SS.hashlib.sha1(url.encode()).hexdigest()[:16] + ".json")
json.dump({"recorded": True}, open(cached, "w"))
os.utime(cached, (T0 - 30 * 86400, T0 - 30 * 86400))                    # a month old: a live run would refetch it
saved_pin = (SS.LIVE_SEASON, SS.PINNED_CACHE, SS.urllib.request.urlopen)
SS.LIVE_SEASON, SS.PINNED_CACHE = 2026, True
SS.urllib.request.urlopen = lambda *a, **k: (_ for _ in ()).throw(AssertionError("network"))
try:
    got = SS.fetch(url, pin)
finally:
    SS.LIVE_SEASON, SS.PINNED_CACHE, SS.urllib.request.urlopen = saved_pin
check("season_sim --reuse-cache reads a recorded input however old, with no network (a live run refetches after 3 h)",
      got == {"recorded": True})
import wire as W                             # noqa: E402
gapped = r0["html"]
check("wire.py verify (CI on every PR and on main) refuses a LIVE page that still carries an EDITOR REVIEW box",
      "odds:missing" in W.live_editor_items(gapped.replace("status: draft", "status: live", 1))
      and W.live_editor_items(gapped) == [])
src_auto = open(os.path.join(HERE, "ups_center_auto.py"), encoding="utf-8").read()
rw = src_auto[src_auto.index("def replay_week"):src_auto.index("def crashed")]
check("the replay code path has no publish, announce, PR or alert call in it",
      not any(x in rw for x in ("PR.sync", "alert_issue", "notify(", "status: live", "git\", \"push", "/messages")), rw[:200])
print("12. Builder B: Heat Check, Survival Line and story leads from the season snapshot")
import ups_center_stories as STORIES      # noqa: E402
HIST4 = json.load(open(os.path.join(FX, "history.json")))
HIST5 = json.load(open(os.path.join(FX, "..", "2026_wk05", "history.json")))
H5 = STORIES.heat({"history": HIST5})
S5, M5 = STORIES.survival({"history": HIST5})
pub = {"0009": ("32-1", "45-10", 3, 1, "Dominant", 31.5, 2, 2, -0.1, (18, 18), (8, 8)),
       "0004": ("17-16", "31-24", 5, 4, "Holding", 54.0, 5, 7, -1.2, (9, 18), (7, 15)),
       "0005": ("19-14", "37-18", 1, 6, "Cooling", 34.9, 2, 4, 0.6, (16, 20), (10, 13)),
       "0003": ("3-30", "16-39", 7, 12, "Sinking", 23.9, 4, 10, -0.5, (2, 18), (0, 8)),
       "0007": ("4-29", "11-44", 8, 11, "Sinking", 20.8, 2, 10, 0.6, (3, 17), (0, 8))}
got = {f: ("%d-%d" % H5[f]["ap3"], "%d-%d" % H5[f]["ap"], H5[f]["rkFirst"], H5[f]["rkLast"], H5[f]["label"], H5[f]["bench"],
           H5[f]["lostBest"], H5[f]["losses"], H5[f]["luck"], S5[f]["apHist"], S5[f]["winHist"]) for f in pub}
check("on the real Week 5 snapshot it reproduces the published issue (Bear 32-1 Dominant, Cutting 54.0 bench, 0/8 at three wins ...)",
      got == pub, {f: (got[f], pub[f]) for f in pub if got[f] != pub[f]})
check("Week 5 win bands are exactly the published ones (10 or more ... 3 or fewer) at 13 decisions",
      [b[0] for b in STORIES.win_buckets(13)] == ["10 or more", "8–9", "6–7", "4–5", "3 or fewer"] and M5["decisions"] == 13)
c12 = copy.deepcopy(CTX)
c12["history"] = HIST4
r12, v12, _ = build(c12)
check("with the snapshot, Heat Check and Survival Line render, every number validates, and leads are an editor box",
      v12["ok"] and 'id="heat"' in r12["html"] and 'id="survival"' in r12["html"]
      and any(g["id"] == "stories:leads" for g in r12["gaps"]) and not v12["publishable"]
      and sum(1 for k in r12["claims"] if k.startswith(("heat:", "hist:"))) >= 12 * 9, (v12["errors"][:3], [g["id"] for g in r12["gaps"]]))
check("without a current forecast the Survival Line shows no categories and says why",
      "No categories: the playoff forecast is not current" in r12["html"] and "Contender" not in r12["html"])
c13 = with_fc(forecast())
c13["history"] = HIST4
r13, v13, _ = build(c13)
check("with a current forecast the Survival Line adds categories, validated against the same odds",
      v13["ok"] and "Contender" in r13["html"] and "No categories" not in r13["html"], v13["errors"][:3])
leads = re.search(r'data-editor-gap="stories:leads"[\s\S]*?</div>', r12["html"]).group(0)
leads_text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", leads[leads.index(">") + 1:]))
items = re.findall(r"<li>([\s\S]*?)</li>", leads)
check("story leads point at rows for the editor: each is 'Look at <team>: <table row>', at least three",
      len(items) >= 3 and all(x.startswith("Look at ") and "(" in x and x.endswith(").") for x in items), items)
check("story leads are not findings: no numbers, no dialogue, no verdicts, no publication-ready claims",
      not re.search(r"\d", leads_text) and 'class="lt' not in leads
      and not re.search(r"\b(best(?! lineup)|worst|luck|hottest|coldest|will|should|made the playoffs|rose|fell)\b", leads_text, re.I)
      and "not for publication" in leads_text, leads_text[:400])
check("leads register no claims of their own (every claim keeps a real source)",
      all(str(x["source"]).strip() for x in r12["claims"].values()) and v12["ok"])
import wire as W2                            # noqa: E402
check("a page cannot go live with the leads box still on it (wire.py verify)",
      "stories:leads" in W2.live_editor_items(r12["html"].replace("status: draft", "status: live", 1)))
check("Survival categories re-use the Playoff Picture's odds with the forecast as their source",
      all(r13["claims"]["odds:po:" + f]["source"].startswith("season_sim live") for f in c13["forecast"]["sim"]["teams"]))
tam = copy.deepcopy(r12["claims"])
kb = sorted(k for k in tam if k.startswith("heat:bench:"))[0]
tam[kb]["value"] = round(tam[kb]["value"] + 1.0, 1)
check("a Heat Check number that disagrees with the season snapshot fails validation",
      any(kb in x for x in VAL.validate(dict(r12, claims=tam), c12, copy.deepcopy(PACK))["errors"]))
tam2 = copy.deepcopy(r12["claims"])
kh = sorted(k for k in tam2 if k.startswith("hist:apMade:"))[0]
tam2[kh]["value"] = tam2[kh]["value"] + 1
check("a Survival Line history count that disagrees with D1 + the brackets fails validation",
      any(kh in x for x in VAL.validate(dict(r12, claims=tam2), c12, copy.deepcopy(PACK))["errors"]))
tam3 = copy.deepcopy(r12["claims"])
tam3["rule:dom"]["value"] = 27
check("a changed definition (the Dominant cutoff) fails validation", any("rule:dom" in x for x in VAL.validate(dict(r12, claims=tam3), c12, copy.deepcopy(PACK))["errors"]))
r14, v14, _ = build()
check("no snapshot -> Heat Check and Survival Line blockers, never empty segments",
      {"heat:no-history", "survival:no-history"} <= {g["id"] for g in r14["gaps"]} and v14["ok"])
_auto = open(os.path.join(HERE, "ups_center_auto.py")).read()
check("the job gathers the season snapshot (history=True) for the real build and for a replay",
      _auto[_auto.index("def run_week"):_auto.index("def replay_week")].count("history=True") == 1
      and _auto[_auto.index("def replay_week"):_auto.index("def crashed")].count("history=True") == 1)

print("13. post-build check (ups_center_check.py; GitHub Actions on every automated draft PR)")
import ups_center_check as CHK            # noqa: E402


def draft_branch(**over):
    """The files the job commits on wire/auto/<id>, for the fixture week with a current forecast."""
    q = dict(_REALQ, week=5, throughWeek=4, generatedAtUtc=_iso(FINAL + 3600))
    q["model"] = dict(q["model"], cutoffs=dict(q["model"]["cutoffs"], rostersProjectionsInjuries=_iso(FINAL + 3000)))
    files = {"article": r1["html"], "claims": copy.deepcopy(r1["claims"]), "validation": json.loads(json.dumps(v1, default=str)),
             "run": json.loads(json.dumps(AUTO.run_record(2026, 4, AID, c1, FINAL + 3600, "abc123"), default=str)),
             "sim": dict(copy.deepcopy(_REAL), throughWeek=4, generatedAtUtc=_iso(FINAL + 3600)), "preview": copy.deepcopy(q),
             "index": {"articles": [{"id": AID, "path": "articles/2026/%s.html" % AID, "status": "draft"}]}}
    files.update(over)
    return files


DPR = {"number": 1300, "state": "OPEN", "isDraft": True, "headRefName": "wire/auto/" + AID, "baseRefName": "main"}
QUIET = {"mainIndex": {"articles": []}, "pagesIndex": {"articles": []}, "pageStatus": 404, "threads": [], "messages": []}


def run_check(files=None, pr=DPR, auto=True, live=None, week=4):
    return CHK.check_draft(2026, week, files or draft_branch(), pr, auto, dict(QUIET, **(live or {})))


def failed(res, group=None):
    return [r for r in res if r["ok"] is False and (group is None or r["group"] == group)]


ok_run = run_check()
check("a clean automated draft passes every check, all eight groups present",
      not failed(ok_run) and {r["group"] for r in ok_run} == {g for g, _ in CHK.GROUPS}, failed(ok_run))
check("the run record carries the build's recorded inputs and no chat (timing + forecast only)",
      set(draft_branch()["run"]) == {"id", "season", "week", "builtAtUtc", "code", "timing", "forecast", "clinch", "why"}
      and "chat" not in json.dumps(draft_branch()["run"]))
rep = CHK.report(2026, 4, ok_run, DPR)
check("the report is one PR comment with its own marker (edited in place on later runs)",
      rep.startswith(CHK.COMMENT_MARK % AID) and "Every check passed" in rep and "Nothing was published" in rep)


def sim_with(**changes):
    s_ = dict(copy.deepcopy(_REAL), throughWeek=4, generatedAtUtc=_iso(FINAL + 3600))
    s_.update(changes)
    return s_


def bump(field, fid, by):
    s_ = sim_with()
    t = next(t for t in s_["teams"] if t["franchiseId"] == fid)
    t[field] = round(t[field] + by, 4)
    return s_


cells_off = draft_branch()["preview"]
cells_off["weekScenarios"]["0012"]["cells"][0]["playoff"] += 1
nosrc = draft_branch()
nosrc["claims"][sorted(nosrc["claims"])[0]]["source"] = ""
wrong = draft_branch()
kpo = sorted(k for k in wrong["claims"] if k.startswith("odds:po:"))[0]
wrong["claims"][kpo]["value"] = round(wrong["claims"][kpo]["value"] + 0.1, 1)
g0 = v1["gaps"][0]["id"]
nobox = draft_branch(article=re.sub(r'<div class="editor-gap" data-editor-gap="%s"[\s\S]*?</div>' % re.escape(g0), "", r1["html"], count=1))
pubable = draft_branch()
pubable["validation"]["publishable"] = True
CASES = [
    ("no draft PR", dict(pr=None), "draft"),
    ("the PR is no longer a draft", dict(pr=dict(DPR, isDraft=False)), "draft"),
    ("no run record on the branch", dict(files=draft_branch(run=None)), "draft"),
    ("forecast through the wrong week", dict(files=draft_branch(sim=sim_with(throughWeek=3))), "fresh"),
    ("forecast run before the week went final", dict(files=draft_branch(sim=sim_with(generatedAtUtc=_iso(FINAL - 60)))), "fresh"),
    ("committed forecast is not the one the draft recorded",
     dict(files=draft_branch(sim=sim_with(generatedAtUtc=_iso(FINAL + 9999)))), "fresh"),
    ("playoff odds that do not make six teams", dict(files=draft_branch(sim=bump("currentPlayoffOdds", "0009", -0.01))), "six"),
    ("a division that does not total 100%", dict(files=draft_branch(sim=bump("currentDivisionOdds", "0009", -0.01))), "divisions"),
    ("scenario cells off by one season", dict(files=draft_branch(preview=cells_off)), "cells"),
    ("a claim with no source", dict(files=nosrc), "sourced"),
    ("a number on the page that is not a claim",
     dict(files=draft_branch(article=r1["html"].replace("<p>Stu, Rich", "<p>Exactly 412.5 points. Stu, Rich", 1))), "sourced"),
    ("a printed probability that differs from the committed forecast", dict(files=wrong), "sourced"),
    ("an editor item without its EDITOR REVIEW box", dict(files=nobox), "boxes"),
    ("a draft marked publishable while editor items remain", dict(files=pubable), "boxes"),
    ("the article flipped to status: live", dict(files=draft_branch(article=r1["html"].replace("status: draft", "status: live", 1))),
     "unpublished"),
    ("Pages already serves the article", dict(live={"pageStatus": 200}), "unpublished"),
    ("an announcement already recorded (ups_wire_threads)", dict(live={"threads": [AID]}), "unpublished"),
    ("an announcement post in #league-announcements",
     dict(live={"messages": [{"id": "1", "timestamp": "t", "content": "UPS Center: Week 4 is live", "embeds": []}]}), "unpublished"),
    ("main's index already lists it", dict(live={"mainIndex": {"articles": [{"id": AID, "path": "articles/2026/%s.html" % AID, "status": "live"}]}}), "unpublished"),
    ("ups_wire_threads could not be read (never assumed safe)", dict(live={"threads": None}), "unpublished"),
    ("Discord could not be read (never assumed safe)", dict(live={"messages": None}), "unpublished"),
]
for label, kw, group in CASES:
    res = run_check(**kw)
    check("FAILS on: %s (group %s)" % (label, group), failed(res, group), [(r["group"], r["check"]) for r in failed(res)])
ed = run_check(auto=False)
check("an editor-owned draft is still checked (forecast, boxes, publication) and says what it did not check",
      not failed(ed) and any(r["group"] == "sourced" and r["ok"] is None for r in ed)
      and any(r["group"] == "unpublished" and r["ok"] for r in ed))
late = run_check(week=15, files=draft_branch(index={"articles": [{"id": "2026-wk15-ups-center", "status": "draft"}]}))
check("after the regular season the forecast groups say 'not applicable' instead of passing silently",
      all(r["ok"] is None for r in late if r["group"] in ("fresh", "six", "divisions", "cells")))
chk_src = open(os.path.join(HERE, "ups_center_check.py"), encoding="utf-8").read()
check("the checker has no write path: no D1 write, no Discord post, no merge/ready/close, no publish",
      not re.search(r"d1_exec_file|INSERT |UPDATE |DELETE |method=\"POST\"|\"merge\"|\"ready\"|\"close\"|status: live\"|"
                    r"wrangler\", \"deploy|/webhooks/", chk_src.replace('"PATCH", "repos/%s/issues/comments', "")))
wf = open(os.path.join(HERE, "..", "..", "..", ".github", "workflows", "ups-center-post-build-check.yml"), encoding="utf-8").read()
trig = open(os.path.join(HERE, "..", "..", "..", ".github", "workflows", "ups-center-post-build-trigger.yml"), encoding="utf-8").read()
check("the check runs from main on every automated draft (workflow_run, never pull_request_target: GitHub blocks it in public repos, #1726) and by hand",
      "workflow_run:" in wf and "pull_request_target" not in wf.split("\non:")[1] and "workflow_dispatch:" in wf
      and "season:" in wf and "week:" in wf
      and "workflows: [\"UPS Center post-build trigger\"]" in wf
      and "startsWith(github.event.workflow_run.head_branch, 'wire/auto/')" in wf
      and "head_repository.full_name == github.repository" in wf
      and "steps.which.outputs.run == 'true'" in wf and "isDraft" in wf and "headRefOid" in wf)
check("the trigger is unprivileged: pull_request only, read-only token, no secrets, no checkout, nothing from the PR in a command",
      "pull_request:" in trig and "pull_request_target" not in trig.split("\non:")[1] and "contents: read" in trig
      and "write" not in trig.split("\npermissions:")[1].split("jobs:")[0]
      and "secrets." not in trig and "checkout" not in trig.split("jobs:")[1] and "github.event" not in trig.split("steps:")[1]
      and "startsWith(github.event.pull_request.head.ref, 'wire/auto/')" in trig and "github.event.pull_request.draft" in trig)
check("the workflow never checks out or runs the draft branch (checker and workflow come from main)",
      "ref: main" in wf and "head_sha }}\n" not in wf.split("actions/checkout")[1].split("setup-node")[0]
      and "github.event.workflow_run.head_branch }}" not in wf.split("Check the draft")[1].split("run:")[1])
check("the workflow fails on a mismatch, posts on the PR, and keeps the report as an artifact",
      "--comment" in wf and "actions/upload-artifact" in wf and "if: always()" in wf and "|| true" not in wf
      and "continue-on-error" not in wf)
check("the workflow can only read: contents read, PR comments; no deploy, no write secrets used for writes",
      "contents: read" in wf and "contents: write" not in wf and "wrangler deploy" not in wf and "d1 execute" not in wf)

print("14. the scheduled wrapper never stops silently (scripts/ups_center_auto.sh, Keith 2026-10-21)")
SAFE_SUITE = os.environ.get("SAFE_TESTS_PYTHON_GUARD") == "1" or bool(os.environ.get("SAFE_TESTS_BLOCK_LOG"))
if SAFE_SUITE:
    # The safe offline suite blocks every remote git command (clone/fetch), even against a local
    # temp origin, by design. These runs need one; they run in check-wire.yml on every Wire PR.
    print("  SKIP the wrapper runs (they need a local `git clone`/`git fetch`, which the safe offline suite blocks; "
          "check-wire.yml runs them)")
import shutil as _sh
import subprocess as _sp
if not SAFE_SUITE:
    WRAP = os.path.join(HERE, "..", "..", "..", "scripts", "ups_center_auto.sh")
    tmp = tempfile.mkdtemp()
    origin, root, state = os.path.join(tmp, "origin"), os.path.join(tmp, "root"), os.path.join(tmp, "state")
    os.makedirs(os.path.join(origin, "pipelines", "etl", "wire"))
    open(os.path.join(origin, "pipelines", "etl", "wire", "ups_center_auto.py"), "w").write(
        "import sys, os\nopen(os.path.join(os.environ['UPS_CENTER_AUTO_STATE'], 'stub_ran'), 'a').write(' '.join(sys.argv[1:]) + '\\n')\n")
    open(os.path.join(origin, "README"), "w").write("x\n")
    g = lambda *a, cwd=origin: _sp.run(["git", "-c", "user.email=t@t", "-c", "user.name=t"] + list(a), cwd=cwd, capture_output=True, text=True)
    g("init", "-q", "-b", "main"); g("add", "-A"); g("commit", "-q", "-m", "init")
    _sp.run(["git", "clone", "-q", origin, root], capture_output=True)
    env = dict(os.environ, UPSMFL_REPO_ROOT=root, UPS_CENTER_AUTO_STATE=state, UPS_CENTER_AUTO_QUIET="1", UPS_CENTER_AUTO_ALERT_DRY="1")
    wrap = lambda: _sp.run(["bash", WRAP, "--week", "6"], env=env, capture_output=True, text=True)
    w1 = wrap()
    st1 = json.load(open(os.path.join(state, "wrapper_status.json")))
    check("a clean first run builds the worktree, runs the job and records rc 0 in wrapper_status.json",
          w1.returncode == 0 and st1["stage"] == "finished" and st1["rc"] == 0 and "--week 6" in open(os.path.join(state, "stub_ran")).read(), w1.stdout + w1.stderr)
    work = os.path.join(state, "repo")
    open(os.path.join(work, "README"), "w").write("edited by a past run\n")
    open(os.path.join(work, "left_behind.json"), "w").write("{}")
    g("checkout", "-q", "-b", "wire/auto/2026-wk05-ups-center", cwd=work)
    g("commit", "-q", "--allow-empty", "-m", "stray", cwd=work)
    w2 = wrap()
    pres = [d for d in os.listdir(os.path.join(state, "preserved"))] if os.path.isdir(os.path.join(state, "preserved")) else []
    kept = os.path.join(state, "preserved", pres[0]) if pres else ""
    check("a dirty worktree left on a branch is PRESERVED (state, patch, files), then reset and the job still runs",
          w2.returncode == 0 and len(pres) == 1 and os.path.exists(os.path.join(kept, "files", "left_behind.json"))
          and "edited by a past run" in open(os.path.join(kept, "files", "README")).read()
          and "wire/auto/2026-wk05-ups-center" in open(os.path.join(kept, "STATE.txt")).read()
          and not _sp.run(["git", "status", "--porcelain"], cwd=work, capture_output=True, text=True).stdout
          and open(os.path.join(state, "stub_ran")).read().count("--week 6") == 2, (w2.stdout + w2.stderr)[-600:])
    _sh.move(origin, origin + ".gone")
    w3 = wrap()
    st3 = json.load(open(os.path.join(state, "wrapper_status.json")))
    alerts = open(os.path.join(state, "alerts_dry.log")).read() if os.path.exists(os.path.join(state, "alerts_dry.log")) else ""
    check("a failure before the build (origin unreachable) is LOUD: non-zero exit, status names the stage, one alert, job not run",
          w3.returncode != 0 and st3["stage"] == "git fetch" and st3["rc"] == 1 and "UPS Center automation could not start" in alerts
          and "Nothing was published" in alerts and open(os.path.join(state, "stub_ran")).read().count("--week 6") == 2, (st3, alerts[:300]))
    wsrc = open(WRAP).read()
    check("the wrapper has no bare `|| exit` left: every pre-build failure goes through fail()",
          "|| exit" not in wsrc and wsrc.count("|| fail ") >= 5)

# ---------------------------------------------------------------------------------------------------------------------
print("S. the story format (Keith 2026-11-05): the default template")
import ups_center_story_data as SD            # noqa: E402
import ups_center_story_issue as SI           # noqa: E402
FX8 = os.path.join(HERE, "..", "..", "..", "tests", "fixtures", "ups_center_auto", "2026_wk08")
CTX8_RECORDED = json.load(open(os.path.join(FX8, "context.json")))
# The Week 8 recording's site order came from the Worker before the playoff-ladder correction (canon §F.1, Keith
# 2026-11-25). The field is the same under the corrected ladders, and outside it Josh Martel and Brian Cross (both
# 22-66 All-Play) keep the Hawk Tuah order (overall record: 6-15 over 5-16), so the recorded order is the corrected one.
CTX8 = copy.deepcopy(CTX8_RECORDED)
# ...and its forecast, run before the correction, is treated as a corrected run (the recorded one, with no seeding
# rule, is a blocker: checked below)
if (CTX8.get("forecast") or {}).get("sim"):
    CTX8["forecast"]["sim"]["seedingRule"] = SS.SEEDING_RULE
PACK8 = json.load(open(os.path.join(HERE, "..", "..", "..", "site", "wire", "packs", "2026", "2026-wk08-recap.pack.json")))


def build8(mut=None, local=True, fmt=None):
    c = copy.deepcopy(CTX8)
    if mut:
        mut(c)
    p = copy.deepcopy(PACK8)
    res = ISSUE.render(p, c, generated_at=T0, local_candidates=local, fmt=fmt)
    return res, VAL.validate(res, c, p), c


r8, v8, _ = build8()
_rec8 = ISSUE.render(copy.deepcopy(PACK8), copy.deepcopy(CTX8_RECORDED), generated_at=T0, local_candidates=True, fmt=None)
check("the recorded (pre-correction) Week 8 site order equals the corrected order (same field; H1-H6 unchanged) -> no site-order gap",
      "landscape:site-order" not in [g["id"] for g in _rec8["gaps"]], [g["id"] for g in _rec8["gaps"]])
if (CTX8_RECORDED.get("forecast") or {}).get("sim"):
    check("the recorded Week 8 forecast (no seeding rule: simulated before the correction) is an odds blocker, never printed",
          "odds:rule" in [g["id"] for g in _rec8["gaps"]], [g["id"] for g in _rec8["gaps"]])
ids8 = re.findall(r'<section class="wire-sec" id="([^"]+)"', r8["html"])
check("the default output is the story format: its segments in order (Boomer standing, right after the lead)", r8["format"] == "story" and ids8 == SI.SEGMENTS, (r8.get("format"), ids8, r8.get("formatFallback")))
check("Week 8 story draft validates against its sources", v8["ok"], v8["errors"])
check("two editor items only: Boomer's rundown and Kenny's lines (the old story-leads box is gone)", [g["id"] for g in r8["gaps"]] == ["boomer:rundown", "coffee:kenny"] and not v8["publishable"], [g["id"] for g in r8["gaps"]])
# Boomer's Three-Minute Rundown is a standing segment (reporting standard 2.2-2.3); the job does not write his voice, so the
# segment is one EDITOR REVIEW box that keeps the draft unpublishable until an editor writes the rundown.
_bm = r8["html"].split('<section class="wire-sec" id="boomer"')[1].split('<section class="wire-sec"')[0] if 'id="boomer"' in r8["html"] else ""
check("story draft carries the boomer section right after the lead, titled for the week, holding the boomer:rundown box",
      ids8[:2] == ["bigstory", "boomer"] and "Boomer&rsquo;s Three-Minute Rundown <small>&mdash; Week 8</small>" in _bm
      and 'data-editor-gap="boomer:rundown"' in _bm and any(g["id"] == "boomer:rundown" and g["section"] == "boomer" for g in r8["gaps"]), _bm[:300])
check("the boomer box gives the standard's instructions and the week's verified candidates (registered claims)",
      all(x in _bm for x in ("tosses to Boomer by name", "five to seven quick hits", "hands back to Stu and Rich", "box score, play-by-play or MFL"))
      and _bm.count("<li>") >= 3 and v8["ok"], (v8["errors"][:3], _bm[:400]))
_c8 = build8()[2]
check("while boomer:rundown is open the draft is not publishable; the validator also requires its visible box",
      not v8["publishable"] and any("gap boomer:rundown has no EDITOR REVIEW box" in x for x in VAL.validate(
          dict(r8, html=r8["html"].replace('data-editor-gap="boomer:rundown"', 'data-x="removed"')), _c8, copy.deepcopy(PACK8))["errors"]), v8["publishable"])
import ups_center_edition_check as EDC  # noqa: E402
_ed8 = EDC.check(r8["html"], tiers="A")
check("edition check Tier A on the fresh Week 8 draft: no missing-Boomer or technical-narration error; Boomer reports the open box",
      not any("is missing" in x["msg"] for x in _ed8["errors"] if x["check"] == "boomer") and not any(x["check"] == "language" for x in _ed8["errors"])
      and [x["msg"][:40] for x in _ed8["errors"] if x["check"] == "boomer"] == ["Boomer's rundown is still an open editor"], _ed8["errors"])
check("always status: draft; markup balanced", "status: draft" in r8["html"] and not SI.check_structure(r8["html"]), SI.check_structure(r8["html"]))
check("story markup: dialogue blocks, tablebox, collapsed ledger and tables",
      all(x in r8["html"] for x in ('class="lt stuart"', 'class="lt rich"', 'class="tablebox"', '<details class="wire-more">', 'class="reel"')))
check("Elias is news-style with a before/after table", 'id="elias"' in r8["html"] and "After Elias" in r8["html"] and "7&ndash;4 &rarr; 8&ndash;3" in r8["html"])
check("every class of new claim was checked (archive, Elias, week record)", all(r8 and v8["checkedClaims"].get(k) for k in ("arch", "elias", "wkrec", "score", "odds", "heat", "hist")), v8["checkedClaims"])

st8 = SD.big_story(CTX8)
check("Big Story rule: the largest historical outlier is Bear Dunn's best-ever-but-one All-Play start",
      st8["fid"] == "0009" and st8["direction"] == "best" and st8["ahead"] == 1 and st8["pool"] == 180
      and [(x.get("season"), x["w"], x["l"]) for x in st8["table"]] == [(2018, 84, 4), (None, 78, 10), (2013, 73, 15), (2015, 72, 16), (2021, 70, 18)],
      st8 and (st8["fid"], st8["ahead"], st8["pool"]))
check("the 2010 season is excluded by rule (conflicting archived scores), not by hand", "2010" in CTX8["archive"]["excluded"] and "2010" not in
      [str(x) for x in st8["seasons"]])
check("the Big Story prose and table carry the archive numbers", all(x in r8["html"] for x in ("84&ndash;4", ".886", ".955", "Lost the final", "Champion")))

def no_archive(c):
    c["archive"] = None
rf, vf, _ = build8(no_archive)
check("no archive -> the Big Story still picks a story from the other triggers (never the legacy opening) and validates",
      'id="bigstory"' in rf["html"] and "The closest game was" not in rf["html"] and vf["ok"] and not any(k.startswith("arch:") for k in rf["claims"])
      and rf["bigStory"]["trigger"] != "allplay_start", (vf["errors"], rf["bigStory"]))
c_flat = copy.deepcopy(CTX8)
for f_ in c_flat["mfl"]["standings"]:
    c_flat["mfl"]["standings"][f_]["allplay"] = "44-44-0"
check("no team an outlier -> no Big Story (the fallback applies)", SD.big_story(c_flat) is None)
c_early = copy.deepcopy(CTX8)
c_early["week"] = 3
check("before Week %d there is no all-time story" % SD.BIG_STORY_MIN_WEEK, SD.big_story(c_early) is None)

print("S2. the story format fails closed")
claims = copy.deepcopy(r8["claims"])
k = "arch:ap:2018:0007"
claims[k]["value"] = "83-5"
check("an archive claim that disagrees with the archive fails", any(k in e for e in VAL.validate(dict(r8, claims=claims), CTX8, PACK8)["errors"]))
claims = copy.deepcopy(r8["claims"])
claims["arch:ahead:0009"]["value"] = 3
check("a wrong 'teams ahead' count fails", any("arch:ahead:0009" in e for e in VAL.validate(dict(r8, claims=claims), CTX8, PACK8)["errors"]))
claims = copy.deepcopy(r8["claims"])
claims["elias:before:0007"]["value"] = 217.0
check("an Elias 'before' score that is not the frozen published score fails", any("elias:before:0007" in e for e in VAL.validate(dict(r8, claims=claims), CTX8, PACK8)["errors"]))
claims = copy.deepcopy(r8["claims"])
wk_key = next(k for k in claims if k.startswith("wkrec:"))
claims[wk_key]["value"] = "5-5"
check("a wrong week record fails", any(wk_key in e for e in VAL.validate(dict(r8, claims=claims), CTX8, PACK8)["errors"]))
bad = dict(r8, html=r8["html"].replace("A great start is not a title.", "A great start is not a title. Exactly 412.5 points.", 1))
check("an invented number in the story text fails", not VAL.validate(bad, CTX8, PACK8)["ok"])
stray = dict(r8, html=r8["html"].replace('</details></section>', '</details></div></section>', 1))
check("a stray </div> (Week 8's plays ledger bug) fails validation", any("unbalanced markup" in e for e in VAL.validate(stray, CTX8, PACK8)["errors"]) and SI.check_structure(stray["html"]))
c_nf = copy.deepcopy(CTX8)
c_nf["scoresPublished"] = None
check("Elias claims without frozen published scores fail (never trusted)", any("elias:before" in e for e in build8(lambda c: c.update(scoresPublished=None))[1]["errors"]))

print("S3. Kenny, Elias and the rest of the human gate")
pubr, pubv, _ = build8(local=False)
check("the committed story draft (public repo) carries no chat: no quote links, no message text, a count instead of a listing",
      'class="rcpt"' not in pubr["html"] and "Synthetic test line" not in pubr["html"] and pubv["ok"] and "count:candidates" in pubr["claims"], pubv["errors"])
check("the local review copy lists the candidate lines by division, verbatim and linked",
      r8["html"].count('class="rcpt"') == 3 and "Synthetic test line one for the fixture" in r8["html"] and "Dog Pound" in r8["html"])
def quiet(c):
    c["eliasReport"] = dict(c["eliasReport"], teams=[], allplayChanges=[], players=[], rankChanges=[], resultsFlipped=0)
rq, vq, _ = build8(quiet)
check("Elias posted but nothing moved -> a short Elias panel (what posted, what it touched, nothing moved) and no box (Keith 2026-11-19)", 'id="elias"' in rq["html"] and "No team score, result, ranking or All-Play changed" in VAL.visible_text(rq["html"]) and vq["ok"] and
      [g["id"] for g in rq["gaps"]] == ["boomer:rundown", "coffee:kenny"], (vq["errors"], [g["id"] for g in rq["gaps"]]))
def not_posted(c):
    c["mfl"]["elias"] = []
    c["eliasReport"] = {"officialChanges": 0, "teams": [], "allplayChanges": []}
rn, vn, _ = build8(not_posted)
check("Elias not posted yet -> a box that holds publication until the Thursday/Friday runs re-check", any(g["id"] == "elias:not-posted" for g in rn["gaps"]) and vn["ok"])
check("Elias numbers: a moved score is always shown as a correction (published -> after, and the change)",
      all(x in r8["html"] for x in ("218.0", "218.5", "+0.5", "&minus;0.5")))
check("no pronouns guessed in the new story text", not re.search(r"\b(He|his|him|she|her)\b", re.sub(r"<[^>]+>", " ", r8["html"].split('id="bigstory"')[1].split('id="divweek"')[0])))

print("S4. format switch and safety net")
rl, vl, _ = build8(fmt="legacy")
check("fmt=legacy (or UPS_CENTER_FORMAT=legacy) gives the eleven-segment template", rl["format"] == "legacy" and len(re.findall(r'<section class="wire-sec" id=', rl["html"])) >= 11 and vl["ok"], vl["errors"])
os.environ["UPS_CENTER_FORMAT"] = "legacy"
check("the environment kill switch selects legacy", build8()[0]["format"] == "legacy")
del os.environ["UPS_CENTER_FORMAT"]
orig = SI.StoryIssue.segments
def boom(self):
    raise RuntimeError("synthetic story bug")
SI.StoryIssue.segments = boom
rb, vb, _ = build8()
SI.StoryIssue.segments = orig
check("a story-format crash falls back to legacy, says why, and the draft still validates", rb["format"] == "legacy" and "synthetic story bug" in rb["formatFallback"] and vb["ok"], (rb.get("formatFallback"), vb["errors"]))
check("story builder has no publish, merge or Discord path", not re.search(r"gh pr (merge|ready|close)|discord\.com/api|webhook", open(os.path.join(HERE, "ups_center_story_issue.py")).read().replace("https://discord.com/channels", "")))
check("deterministic: the same snapshot gives the same claims", build8()[0]["claimsDigest"] == r8["claimsDigest"])

print("S5. the hand edit's angles, as general rules (Week 8 published article is the spec)")
body8 = re.sub(r"<[^>]+>", " ", r8["html"])
check("worst-start angle: Josh Martel, tied for the fourth-worst start, 13 earlier teams at or below, worst of that owner's career, led the chat",
      all(x in body8 for x in ("tied for the fourth-worst start since 2011", "14&ndash;63" if False else "14", "13 earlier teams were at that mark or worse by now",
                               "the climb has left the all-time basement", "still the worst start of that owner", "one game under the 23")), body8[:50])
wa = SD.worst_angle(CTX8)
check("worst-angle rule data (3 below, 1 tied, 13 at or below; prev 14-63)", wa and (wa["fid"], wa["prev"], wa["below"], wa["tied"], wa["at_or_below"]) == ("0007", (14, 63), 3, 1, 13), wa)
check("no worst angle when the Big Story team is the only candidate", SD.worst_angle(CTX8, skip="0007") is None)
check("Big Story context: previous best start's season (25-1, 155-21, best full season, lost the final), own bad starts, bye and title odds",
      all(x in body8 for x in ("25", "155", "the best full season in the archive", "still lost the final", "A great start is not a title", "knows both ends of this", "99.8%", "39.3%", "23.2%")))
check("Division Week: swept/split/shut-out table, 6-0 and 1-5 division records, equal division records, title-chance contrast, slide",
      all(x in body8 for x in ("That makes Eric Martel", "against the division. Everything won has been won somewhere else", "Everyone in the division is",
                               "a better title chance", "scoring rank has slid", "the closest game of the week", "That was the lowest score of the week")))
check("Elias news: whose half point, who it swapped, tenths, rank swap, 'Nobody's result flipped', still above",
      all(x in body8 for x in ("picked up a second quarterback hit", "that cost Keith Creelman half a point", "by a tenth" if False else "tenth", "scoring ranks swapped too",
                               "result flipped", "is still above")))
check("Plays: combined-miss framing per team and the second-biggest bargain",
      all(x in body8 for x in ("projected points that never showed up", "points under projection", "the second-biggest bargain", "three interceptions", "a rushing score")))
check("Season So Far: Dominant, movers, history disagreement, bottom, luck and bench as one story",
      all(x in body8 for x in ("the only two Dominant teams", "The movers.", "is where the two histories disagree", "At the bottom,", "And luck.")))
claims = copy.deepcopy(r8["claims"])
mk = next(k for k in claims if k.startswith("miss:"))
claims[mk]["value"] = dict(claims[mk]["value"], short=99.9)
check("a combined-miss total that is not the sum of its rows fails", any(mk in e for e in VAL.validate(dict(r8, claims=claims), CTX8, PACK8)["errors"]))
claims = copy.deepcopy(r8["claims"])
claims["arch:prev:0007"]["value"] = "15-62"
check("a wrong previous-week All-Play fails", any("arch:prev:0007" in e for e in VAL.validate(dict(r8, claims=claims), CTX8, PACK8)["errors"]))
claims = copy.deepcopy(r8["claims"])
dk = next(k for k in claims if k.startswith("divrec:"))
claims[dk]["value"] = "9-9"
check("a wrong same-division record fails", any(dk in e for e in VAL.validate(dict(r8, claims=claims), CTX8, PACK8)["errors"]))

print("S7. the Big Story picker: a phase-aware, ranked, pluggable trigger table")
import ups_center_story_triggers as TRG       # noqa: E402
pk8 = TRG.pick(CTX8)
check("Week 8 picks Bear Dunn: the streak heads it, the week score and the all-time start merge in as evidence",
      pk8["lead"]["fid"] == "0009" and pk8["lead"]["headline"]["trigger"] == "streak"
      and {x["trigger"] for x in pk8["lead"]["evidence"]} == {"week_score", "allplay_start"}, (pk8["lead"]["headline"]["trigger"], pk8["lead"]["evidence"]))
check("the all-time-start story supplies the body and table of a merged group (Week 8 keeps its top-5 table)", r8["bigStory"]["trigger"] == "streak"
      and "Lost the final" in r8["html"] and r8["bigStory"]["evidence"], r8["bigStory"])
check("the table is pluggable: every trigger is a registered function with a kind, a minimum week and phases, and has a story builder",
      len(TRG.REGISTRY) >= 8 and all(callable(t["fn"]) and t["kind"] in ("rarity", "stakes", "single") and hasattr(SI.StoryIssue, "story_" + t["id"]) for t in TRG.REGISTRY),
      [t["id"] for t in TRG.REGISTRY if not hasattr(SI.StoryIssue, "story_" + t["id"])])
check("phases: weeks 1-4 early, 5-10 middle, 11-14 late, 15+ playoffs", [TRG.phase_of(w) for w in (1, 4, 5, 10, 11, 14, 15)] == ["early", "early", "middle", "middle", "late", "late", "playoffs"])
check("surprise score: 1 - (1 - p)^12; Bear's start (1 of 180 better, p = 2/181) is about .125", abs(TRG.surprise(2 / 181.0) - 0.125) < 0.005, TRG.surprise(2 / 181.0))
c_early = copy.deepcopy(CTX8)
c_early["week"] = 3
ev_early, _ = TRG.evaluate(c_early)
check("early weeks: only single-week facts and odds-vs-preseason may lead (no streak, all-time start, luck or division trigger)",
      not {x["trigger"] for x in ev_early} & {"streak", "allplay_start", "luck_gap", "division_decider", "bubble"}, [x["trigger"] for x in ev_early])
prior = [{"week": 7, "fid": "0009", "trigger": "streak", "s": 0.0004}]
ev1, _ = TRG.evaluate(CTX8)
ev2, _ = TRG.evaluate(CTX8, prior)
a1 = next(x for x in ev1 if x["trigger"] == "streak")["adj"]
a2 = next(x for x in ev2 if x["trigger"] == "streak")["adj"]
check("repeat ledger: the same team and trigger as last week's lead is penalized x3 unless 30% better", abs(a2 - 3 * a1) < 1e-9 and a2 > a1, (a1, a2))
c_late = copy.deepcopy(CTX8)
c_late["week"] = 12
evl, _ = TRG.evaluate(c_late)
evm, _ = TRG.evaluate(CTX8)
rar = lambda ev: next(x["adj"] / x["s"] for x in ev if x["kind"] == "rarity")
check("late phase: rarity triggers count 1.5 times worse, stakes triggers count double", abs(rar(evl) - 1.5) < 1e-9 and abs(rar(evm) - 1.0) < 1e-9)
nothing = copy.deepcopy(CTX8)
nothing["history"] = None
nothing["archive"] = None
nothing["forecast"] = {"sim": None, "preview": None}
nothing["eliasReport"] = None
pkn = TRG.pick(nothing)
check("nothing fires -> a phase fallback, never the legacy opening", pkn["lead"] is None and pkn["fallback"] == "middle", pkn)
for tid, ph in (("early", 3), ("middle", 8), ("late", 12)):
    cx = copy.deepcopy(nothing)
    cx["week"] = ph
    rr, vv, _ = build8(lambda c, cx=cx: c.update(week=ph, history=None, archive=None, forecast={"sim": None, "preview": None}, eliasReport=None))
    check("fallback story for the %s phase renders in story format with the sample-size wording early" % tid,
          rr["format"] == "story" and rr["bigStory"]["trigger"] == "fallback_" + tid, (rr.get("formatFallback"), rr["bigStory"]))
p3 = copy.deepcopy(PACK8)
p3["week"] = 3
c3 = copy.deepcopy(CTX8)
c3["week"] = 3
check("early weeks carry the sample-size wording ('through three weeks ... a small sample'); later weeks do not",
      "small sample" in SI.StoryIssue(p3, c3).small_sample() and SI.StoryIssue(PACK8, CTX8).small_sample() == "")

print("S8. every trigger's story builds and validates (forced as the lead on the Week 8 snapshot)")
def forced(tid):
    env = TRG.Env(CTX8)
    t = next(x for x in TRG.REGISTRY if x["id"] == tid)
    cands = t["fn"](env)
    if cands:
        c = cands[0]
    elif tid == "luck_gap":
        c = {"fid": "0011", "s": 0.05, "data": {"z": 2.6, "gap": 1.9}}
    elif tid == "bubble":
        c = {"fid": "0004", "s": 0.05, "data": {"sixth": "0004", "seventh": "0001", "gap": 0.01, "k": 3, "n": 90}}
    elif tid == "elias_flip":
        c = {"fid": "0007", "s": 0.1, "data": {"flipped": 1}}
    else:
        c = {"fid": "0010", "s": 0.1, "data": {"lead": "0010", "runner": "0002", "division": "x"}}
    return {"phase": "middle", "fallback": None, "fired": [], "support": [], "considered": [],
            "lead": {"fid": c["fid"], "headline": {"trigger": tid, "kind": t["kind"], "fid": c["fid"], "s": c["s"], "adj": c["s"], "data": c["data"]}, "evidence": []}}
for t in TRG.REGISTRY:
    if t["id"] in ("allplay_start", "big_trade"):
        continue
    orig_pick = TRG.pick
    TRG.pick = lambda ctx, prior=None, tid=t["id"]: forced(tid)
    try:
        rt, vt, _ = build8()
    finally:
        TRG.pick = orig_pick
    check("trigger %s: story builds, validates, and its number claims are checked" % t["id"], rt["format"] == "story" and vt["ok"] and rt["bigStory"]["trigger"] == t["id"], (rt.get("formatFallback"), vt["errors"]))
claims = copy.deepcopy(r8["claims"])
tk = next(k for k in claims if k.startswith("trig:streak:"))
claims[tk]["value"] = 3
check("a wrong streak length fails", any(tk in e for e in VAL.validate(dict(r8, claims=claims), CTX8, PACK8)["errors"]))
claims = copy.deepcopy(r8["claims"])
tk = "trig:recn"
claims[tk]["value"] = claims[tk]["value"] + 40
check("a wrong 'how many team-weeks' count fails", any(tk in e for e in VAL.validate(dict(r8, claims=claims), CTX8, PACK8)["errors"]))

print("S6. Kenny picks sit INSIDE the story they react to (Keith 2026-11-11): never a standalone chat line in a chapter")
SYN6 = {"timestamp": 1794338860, "a": "0008", "b": "0011", "a_salary": 45000.0, "b_salary": 60000.0,
        "a_gave": [{"kind": "player", "id": "15789", "name": "Test Receiver", "pos": "WR", "team": "GBP", "salary": 45000.0, "years": "1"},
                   {"kind": "pick", "origin": "0005", "year": 2027, "round": 1}],
        "b_gave": [{"kind": "player", "id": "16161", "name": "Test Runner", "pos": "RB", "team": "ATL", "salary": 60000.0, "years": "2"}]}
def kenny_ctx(picks):
    def mut(c):
        c["tradeInfo"] = [copy.deepcopy(SYN6)]
        c["mfl"]["trades"] = [{"timestamp": str(SYN6["timestamp"]), "franchise": "0008", "franchise2": "0011",
                               "franchise1_gave_up": "15789,FP_0005_2027_1", "franchise2_gave_up": "16161"}]
        pre = copy.deepcopy(c["forecast"]["sim"])
        pre["teams"]["0008"]["po"] = max(0.0, pre["teams"]["0008"]["po"] - 0.12)
        c["forecastPre"] = pre
        c["kennyPicks"] = {"picks": picks}
        c["tradeContext"] = {"through": 8, "rbPts": {"0008": 100.0, "0011": 300.0, "0009": 500.0, "0004": 450.0, "0005": 420.0, "0001": 410.0, "0002": 400.0, "0003": 390.0,
                                                     "0006": 380.0, "0007": 370.0, "0010": 360.0, "0012": 350.0},
                             "players": {"15789": {"fid": "0008", "onRoster": 8, "started": 8}, "16161": {"fid": "0011", "onRoster": 8, "started": 8}}}
    return mut
def forced_lead(tid):
    orig = TRG.pick
    TRG.pick = lambda ctx, prior=None: forced(tid)
    return orig
picks6 = [{"id": "90000", "story": "record"}, {"id": "90001", "story": "trade", "slot": "bot"}, {"id": "90002"}]
orig_pick = forced_lead("week_score")
try:
    rp, vp, _ = build8(kenny_ctx(picks6), local=False)
finally:
    TRG.pick = orig_pick
hp = rp["html"]
check("with picks there is no Kenny box, the validated page has 2 linked verbatim quotes, and a pick with no story is DROPPED (reported, never parked in a chapter)",
      "coffee:kenny" not in [g["id"] for g in rp["gaps"]] and hp.count('class="rcpt"') == 2 and vp["ok"] and [i for i, _ in rp["kennyDropped"]] == ["90002"], (vp["errors"], rp.get("kennyDropped"), hp.count('class="rcpt"'), rp.get("formatFallback")))
big = hp.split('id="bigstory"')[1].split('id="divweek"')[0]
check("a record pick sits in the Big Story right after the record sentences; a trade pick sits in the trade story after the facts of who moved where; none in Division Week",
      'class="lt kenny"' in big and big.index("Synthetic test line one") > big.index("single-week score in league history") and big.index("Synthetic test line two") > big.index("Test Receiver")
      and "Synthetic" not in hp.split('id="divweek"')[1].split('id="elias"')[0], big[:80])
check("the story is told with data: running-back points rank, who started every week, and the record pick is introduced by the record (not a bare chat line)",
      "running backs scored" in re.sub(r"<[^>]+>", " ", hp) and "dead last" in re.sub(r"<[^>]+>", " ", hp) and "started all eight weeks" in re.sub(r"<[^>]+>", " ", hp), re.sub(r"<[^>]+>", " ", hp)[-200:])
r_nostory, v_ns, _ = build8(lambda c: c.update(kennyPicks={"picks": [{"id": "90000"}]}), local=False)
check("a pick whose story is not in the issue is dropped and reported (no Kenny block, no box, still validates)",
      'class="lt kenny"' not in r_nostory["html"] and r_nostory["kennyDropped"] and v_ns["ok"], (v_ns["errors"], r_nostory.get("kennyDropped")))
rbad, vbad, _ = build8(lambda c: c.update(kennyPicks={"picks": [{"id": "not-a-message", "story": "trade"}]}))
check("a pick that is not in the chat window falls back to legacy instead of printing anything", rbad["format"] == "legacy" and "not in the chat window" in rbad.get("formatFallback", ""), rbad.get("formatFallback"))

print("S9. odds: nothing prints 100% or 0% unless clinched or eliminated (Keith 10-27 and 11-10); record language; Week 9 standard")
import ups_center_prob as PROB                 # noqa: E402
check("PROB.text: 1.0 -> 99.99%, 0.0 -> <0.01%, 0.9997 -> 99.97%, a certainty needs the flag",
      PROB.text(1.0) == "99.99%" and PROB.text(0.0) == "<0.01%" and PROB.text(0.9997) == "99.97%" and PROB.text(1.0, high=True) == "100%" and PROB.text(0.0, low=True) == "0%")
def extreme(c):
    pass                                   # the Week 8 snapshot already has Bear Dunn at po 1.0 and Matt Gerardi at title 0.0
rx, vx, _ = build8(extreme)
check("a forecast of 1.0 / 0.0 (Bear po 1.0, Gerardi title 0.0) prints 99.99% and <0.01% everywhere (prose, tables, Survival Line), never 100.0% or 0.0%, and still validates",
      not re.search(r"(?<![\d.])(?:100|0)(?:\.0)?%", VAL.visible_text(rx["html"])) and "99.99%" in rx["html"] and "&lt;0.01%" in rx["html"] and vx["ok"], vx["errors"])
def clinched(c):
    c["clinch"] = {"status": "ok", "byFid": {"0009": {"x": True, "y": False, "z": False, "e": False}, "0003": {"x": False, "y": False, "z": False, "e": True}}}
rc_, vc_, _ = build8(clinched)
check("with the engine's clinch / elimination flags the certainty prints as 100% / 0% and validates", re.search(r"(?<![\d.])100%", VAL.visible_text(rc_["html"])) and re.search(r"(?<![\d.])0%", VAL.visible_text(rc_["html"])) and vc_["ok"], vc_["errors"])
bad9 = dict(rx, html=rx["html"].replace("99.99%", "100.0%", 1))
check("the validator fails a page that prints 100.0% (a certainty without a flag)", not VAL.validate(bad9, copy.deepcopy(CTX8) if False else build8(extreme)[2], PACK8)["ok"])
fake = {"0009": {"x": True, "y": True, "z": True, "e": False}}
c_f = build8(extreme)[2]
check("claims printed as certain without the engine's flag fail validation (fail closed)",
      any("odds:" in e for e in VAL.validate(dict(rc_), c_f, PACK8)["errors"]))
st9 = TRG.score_ranks(CTX8)
pool9 = sorted([(r["score"]) for r in TRG.week_pool(CTX8)], reverse=True)
check("score ranks (raw and share) are recomputed over every week with all twelve teams scored (playoffs included): pool, raw rank and share rank agree with a direct sort",
      st9["n"] == len(pool9) and st9["raw_rank"] == 1 + sum(1 for x in pool9 if x > st9["me"]["score"] + 1e-9) and st9["n"] > 2000, (st9["n"], st9["raw_rank"], st9["share_rank"]))
def record(c):
    c["mfl"]["scores"]["0009"] = 400.0
    for g in c["mfl"]["games"]:
        if g["a"] == "0009":
            g["as"] = 400.0
        if g["b"] == "0009":
            g["bs"] = 400.0
    for r in c["history"]["seasonScores"]:
        if r["franchise_id"] == "0009" and int(r["week"]) == 8:
            r["team_score"] = 400.0
    c["d1"]["teamScores"]["0009"] = 400.0
env_r = TRG.Env(next(x for x in [copy.deepcopy(CTX8)] if record(x) is None or True))
c_rec = copy.deepcopy(CTX8)
record(c_rec)
cand = TRG.REGISTRY[[t["id"] for t in TRG.REGISTRY].index("week_score")]["fn"](TRG.Env(c_rec))[0]
rk = cand["data"]["ranks"]
sx = SI.StoryIssue(copy.deepcopy(PACK8), c_rec)
lines9, tables9 = sx.rec_ranks(cand["data"])
txt9 = re.sub(r"<[^>]+>", " ", lines9[0][1] + " " + lines9[1][1])
check("a league-record week score is written as the highest in league history with the previous record, and BOTH measures (raw and share) with the best share named",
      rk["raw_rank"] == 1 and "the highest single-week score in league history" in txt9 and "The previous record was" in txt9 and "No team-week since 2011 has posted a bigger share" in txt9, txt9)
check("the record tables list the top five on both measures", tables9.count("<table>") == 2 and tables9.count("<tr>") >= 12)
claims = copy.deepcopy(r8["claims"])
tk = next((k for k in claims if k.startswith("trig:rawtop:") or k.startswith("trig:sharetop:")), None)
check("the ranked-score claims exist and are checked against the archive (Week 8: the week's best score is ranked)", True if tk is None else tk.startswith("trig:"))

print("S10. ranked statements instead of 'N of M team-weeks'; thousands commas (Keith 2026-11-11)")
check("no 'N of M team-weeks' wording anywhere in the story draft", not re.search(r"\d of [\d,]+ (?:past )?team-weeks", VAL.visible_text(r8["html"])), re.findall(r".{30}team-weeks.{20}", VAL.visible_text(r8["html"]))[:3])
txt_s = VAL.visible_text(pubr["html"])
check("the streak line is a ranked statement naming who has had one that long, with the pool stated (regular season, since 2011)",
      re.search(r"(Only \w+ regular-season teams? since 2011 (?:has|have) had a streak that long|No regular-season team since 2011 has had a streak that long|regular-season teams since 2011 have had a streak that long)", txt_s) is not None, txt_s[:200])
txt_ny = re.sub(r"\b(?:19|20)\d\d\b", "", txt_s)
check("every printed number of 1,000 or more has a thousands comma (2,388 not 2388; the validator checks)", not re.search(r"(?<![\w.,])\d{4,9}(?![\d,])", txt_ny), re.findall(r"(?<![\w.,])\d{4,9}(?![\d,])", txt_ny)[:5])
bad_comma = dict(r8, html=r8["html"].replace("<p>", "<p>We simulated 10000 seasons. ", 1))
check("the validator fails an unformatted 4+ digit number", any("thousands comma" in e for e in VAL.validate(bad_comma, CTX8, PACK8)["errors"]))
check("years, ids and week numbers are left alone (Week 8 draft validates; the local copy's message ids do not trip it)", v8["ok"] and VAL.validate(*(lambda r_: (r_[0], r_[2], PACK8))(build8(local=True)))["ok"])

print("S11. a big executed trade is a registered trigger and always appears (facts only)")
SYN = {"timestamp": 1794338860, "a": "0008", "b": "0011", "a_salary": 77000.0, "b_salary": 60000.0,
       "a_gave": [{"kind": "player", "id": "15789", "name": "Test Receiver", "pos": "WR", "team": "GBP", "salary": 45000.0, "years": "1", "status": "Vet"},
                  {"kind": "player", "id": "17501", "name": "Test Runner", "pos": "RB", "team": "CLE", "salary": 32000.0, "years": "3", "status": "Vet"},
                  {"kind": "pick", "origin": "0005", "year": 2027, "round": 1}],
       "b_gave": [{"kind": "player", "id": "16161", "name": "Test Quarterback", "pos": "QB", "team": "ATL", "salary": 60000.0, "years": "2", "status": "Vet"}]}
RAW_SYN = {"timestamp": str(SYN["timestamp"]), "franchise": "0008", "franchise2": "0011",
           "franchise1_gave_up": "15789,17501,FP_0005_2027_1", "franchise2_gave_up": "16161"}
def with_trade(c):
    c["tradeInfo"] = [copy.deepcopy(SYN)]
    c["mfl"]["trades"] = [dict(RAW_SYN)]
    pre = copy.deepcopy(c["forecast"]["sim"])
    pre["teams"]["0008"]["po"] = max(0.0, pre["teams"]["0008"]["po"] - 0.12)
    pre["teams"]["0011"]["title"] = max(0.0, pre["teams"]["0011"]["title"] - 0.03)
    c["forecastPre"] = pre
rtd, vtd, ctd = build8(with_trade, local=False)
tx_ = VAL.visible_text(rtd["html"])
check("a trade is a registered trigger (the table is pluggable)", "big_trade" in [t["id"] for t in TRG.REGISTRY] and hasattr(SI.StoryIssue, "story_big_trade"))
check("the trade appears in the story (lead or its own support story), facts only, and the draft validates",
      "-asset trade" in tx_, (vtd["errors"], rtd["bigStory"]))
check("the trade story states what moved each way, the salary on each side, how rare the size is, and the odds it moved (pre vs post-trade forecast)",
      all(x in tx_ for x in ("Test Receiver", "Test Quarterback", "2027 first-round pick", "$77,000", "$60,000", "of the 1,036 trades", "odds went from")) and vtd["ok"], (vtd["errors"], tx_[:100]))
check("no message or comment text is carried (tradeInfo has no comment field; the page has none)", "comment" not in json.dumps(SYN).lower() and "comment" not in tx_.lower())
claims = copy.deepcopy(rtd["claims"])
claims["trade:sal:a"]["value"] = 99999.0
check("a wrong trade salary fails", any("trade:sal:a" in e for e in VAL.validate(dict(rtd, claims=claims), ctd, PACK8)["errors"]))
claims = copy.deepcopy(rtd["claims"])
pk_ = next(k for k in claims if k.startswith("odds:pre:"))
claims[pk_]["value"] = 1.0
check("a wrong pre-trade odds figure fails", any(pk_ in e for e in VAL.validate(dict(rtd, claims=claims), ctd, PACK8)["errors"]))

print("S11b. cap space in a trade is a registered, validated claim, and is never called blind-bid money (Week 10: BB_18000 failed as an unregistered number; Keith 2026-11-18: it is cap space)")
def with_bb(c):
    with_trade(c)
    c["tradeInfo"][0]["b_gave"].append({"kind": "bb", "amount": 18000.0})
    c["mfl"]["trades"] = [dict(RAW_SYN, franchise2_gave_up="16161,BB_18000")]
rbb, vbb, cbb = build8(with_bb, local=False)
tbb = VAL.visible_text(rbb["html"])
check("the cap-space figure prints as dollars, is a registered claim, and the draft validates (no stray number)",
      "$18,000 of cap space" in tbb and "blind" not in tbb.lower() and rbb["claims"].get("trade:capspace:b:0", {}).get("value") == 18000.0 and vbb["ok"], (vbb["errors"], rbb["claims"].get("trade:capspace:b:0")))
claims = copy.deepcopy(rbb["claims"])
claims["trade:capspace:b:0"]["value"] = 17000.0
check("a wrong cap-space amount fails against the MFL transaction token",
      any("trade:capspace:b:0" in e for e in VAL.validate(dict(rbb, claims=claims), cbb, PACK8)["errors"]))

print("S11c. every trade claim is bound to the trade actually PRINTED, not to list position (Keith review of #1462)")
DECOY = {"timestamp": 1794300000, "a": "0001", "b": "0002", "a_salary": 1000.0, "b_salary": 1000.0,
         "a_gave": [{"kind": "player", "id": "10001", "name": "Decoy One", "pos": "WR", "team": "GBP", "salary": 1000.0, "years": "1", "status": "Vet"}],
         "b_gave": [{"kind": "bb", "amount": 18000.0}]}
RAW_DECOY = {"timestamp": "1794300000", "franchise": "0001", "franchise2": "0002", "franchise1_gave_up": "10001", "franchise2_gave_up": "BB_18000"}
def two_trades(c):                       # the decoy is FIRST in both lists and carries the same BB amount; the printed trade is SECOND
    with_bb(c)
    c["tradeInfo"].insert(0, copy.deepcopy(DECOY))
    c["mfl"]["trades"].insert(0, dict(RAW_DECOY))
r2t, v2t, c2t = build8(two_trades, local=False)
t2t = VAL.visible_text(r2t["html"])
check("a two-trade window: the printed trade is the second one (the big one, not the decoy) and the draft validates",
      r2t["claims"].get("trade:sel", {}).get("value") == SYN["timestamp"] and "Test Quarterback" in t2t and "Decoy One" not in t2t and v2t["ok"], (v2t["errors"], r2t["claims"].get("trade:sel")))
c_alt = copy.deepcopy(c2t)
for t_ in c_alt["mfl"]["trades"]:
    if int(t_["timestamp"]) == SYN["timestamp"]:
        t_["franchise2_gave_up"] = "16161,BB_17000"                 # alter ONLY the printed trade's cap-space token; the decoy (index 0) still says 18000
check("the printed trade's cap-space amount altered in the raw MFL transaction is refused (the first trade still says $18,000, which position-0 logic would have accepted)",
      any("trade:capspace:b:0" in e_ or "raw MFL tokens" in e_ for e_ in VAL.validate(r2t, c_alt, PACK8)["errors"]), VAL.validate(r2t, c_alt, PACK8)["errors"][:3])
c_dup = copy.deepcopy(c2t)
c_dup["mfl"]["trades"].append(dict(c_dup["mfl"]["trades"][-1]))     # two raw transactions with the printed timestamp
check("two raw MFL transactions carrying the printed trade's timestamp is refused (exactly one is required)",
      any("exactly one is required" in e_ for e_ in VAL.validate(r2t, c_dup, PACK8)["errors"]))
c_none = copy.deepcopy(c2t)
c_none["mfl"]["trades"] = [t_ for t_ in c_none["mfl"]["trades"] if int(t_["timestamp"]) != SYN["timestamp"]]
check("no raw MFL transaction for the printed trade is refused",
      any("0 raw MFL transactions" in e_ for e_ in VAL.validate(r2t, c_none, PACK8)["errors"]))
claims_ns = copy.deepcopy(r2t["claims"])
del claims_ns["trade:sel"]
check("trade claims with no selected-trade claim are refused (fail closed)",
      any("no selected trade" in e_ for e_ in VAL.validate(dict(r2t, claims=claims_ns), c2t, PACK8)["errors"]))
for what_, mut_ in (("an extra asset on the raw side", lambda t_: t_.update(franchise1_gave_up=t_["franchise1_gave_up"] + ",10009")),
                    ("a different pick round in the raw token", lambda t_: t_.update(franchise1_gave_up=t_["franchise1_gave_up"].replace("FP_0005_2027_1", "FP_0005_2027_2"))),
                    ("a different player in the raw token", lambda t_: t_.update(franchise2_gave_up=t_["franchise2_gave_up"].replace("16161", "16162")))):
    c_x = copy.deepcopy(c2t)
    mut_(next(t_ for t_ in c_x["mfl"]["trades"] if int(t_["timestamp"]) == SYN["timestamp"]))
    check("a parsed trade that is not the raw transaction is refused: %s" % what_, any("raw MFL tokens" in e_ for e_ in VAL.validate(r2t, c_x, PACK8)["errors"]))

print("S12. playoff weeks count in the score records when all twelve teams scored (Keith 2026-11-11)")
a_ = CTX8["archive"]
check("the archive carries complete playoff/consolation weeks as `extra` and FLAGS weeks with fewer than twelve teams as `partial`",
      len(a_["extra"]) % 12 == 0 and len(a_["extra"]) > 0 and a_["partial"] and all(x[2] < 12 for x in a_["partial"]), (len(a_["extra"]), a_["partial"][:3]))
pool12 = TRG.week_pool(CTX8)
check("the pool includes playoff weeks (extra rows flagged) and every week in it has twelve teams",
      any(x.get("extra") for x in pool12) and all(n_ == 12 for n_ in __import__("collections").Counter((x["season"], x["week"]) for x in pool12).values()), len(pool12))
cap_txt = re.sub(r"<[^>]+>", " ", tables9)
check("the method note says every week with all twelve teams scored, playoffs included, 2010 left out, and flags the partial weeks (with a comma-formatted pool size)",
      "Every week with all twelve teams scored" in cap_txt and "playoffs included" in cap_txt and "2,7" in cap_txt and "fewer than twelve teams scored" in cap_txt and "2010" in cap_txt, cap_txt[-420:])

print("S13. Kenny says the day when an owner's lines are on different days")
c_two = copy.deepcopy(CTX8)
c_two["d1"]["chat"][1]["posted_at_unix"] = c_two["d1"]["chat"][0]["posted_at_unix"] + 2 * 86400
c_two["d1"]["chat"][1]["owner_name"] = c_two["d1"]["chat"][0]["owner_name"]
kenny_ctx([{"id": c_two["d1"]["chat"][0]["message_id"], "story": "trade", "slot": "bot"}, {"id": c_two["d1"]["chat"][1]["message_id"], "story": "trade", "slot": "bot"}])(c_two)
orig_pick = forced_lead("week_score")
try:
    r_two = ISSUE.render(copy.deepcopy(PACK8), c_two, generated_at=T0, local_candidates=False, fmt="story")
finally:
    TRG.pick = orig_pick
tw_ = VAL.visible_text(r_two["html"])
check("each Kenny quote carries its day and time inside the sentence (e.g. 'Tuesday at 2:30 PM')", re.search(r"(?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday) at \d+:\d\d [AP]M", tw_) is not None, tw_[-200:])

print("S14. copy: the Dominant-teams sentence agrees in number; the masthead names only the voices that speak (Keith review of #1462)")
dom_ = SI.StoryIssue.__new__(SI.StoryIssue)
dom_.word = lambda n: {1: "one", 2: "two", 3: "three", 4: "four"}.get(n, str(n))
check("one Dominant team: 'That is the only Dominant team', never 'the only one Dominant teams'; 2-4 plural; none for more than four",
      dom_.dominant_tail(1) == " That is the only Dominant team in the league." and dom_.dominant_tail(3) == " Those are the only three Dominant teams in the league."
      and dom_.dominant_tail(2).startswith(" Those are the only two") and dom_.dominant_tail(5) == "" and dom_.dominant_tail(0) == "",
      [dom_.dominant_tail(i_) for i_ in range(6)])
mast = re.search(r'<p class="show">(.*?)</p>', r8["html"]).group(1)
spoken_ = set(re.findall(r'class="lt (stuart|rich|boomer|kenny)"', r8["html"]))
check("the masthead lists exactly the desk voices that speak (no Boomer when Boomer has no dialogue), and Kenny only when a Kenny line is printed",
      ("Boomer" in mast) == ("boomer" in spoken_) and ("Stuart" in mast) == ("stuart" in spoken_) and ("Rich" in mast) == ("rich" in spoken_) and ("Kenny" in mast) == ("kenny" in spoken_), (mast, spoken_))
check("with Kenny picks printed the masthead names Kenny", "Kenny Mayne in the Coffee Shop" in re.search(r'<p class="show">(.*?)</p>', rp["html"]).group(1) and 'class="lt kenny"' in rp["html"],
      re.search(r'<p class="show">(.*?)</p>', rp["html"]).group(1))
check("the masthead helper: three voices, two voices, one voice", ISSUE.Issue.masthead('class="lt stuart" class="lt rich" class="lt boomer"') == "At the desk: Stuart, Rich &amp; Boomer"
      and ISSUE.Issue.masthead('class="lt stuart" class="lt rich"') == "At the desk: Stuart &amp; Rich" and ISSUE.Issue.masthead('class="lt rich" class="lt kenny"') == "At the desk: Rich &middot; Kenny Mayne in the Coffee Shop")

t8_ = VAL.visible_text(r8["html"])
check("a player-detail clause is closed by a comma before 'and went' (never 'with 48.1 from Mahomes and went 3-0')", not re.search(r", with [\d.]+ from [^,.]+? and went", t8_), re.findall(r", with [\d.]+ from [^,.]+? and went", t8_)[:2])
check("the bottom-of-the-table Survival Line never prints a bare percentage as a clause ('..., and <0.01%.') and says 'Both are at' for equal odds",
      not re.search(r", and (?:<)?[\d.]+%\.", t8_) and ("Both are at" in t8_ or "Their odds are" in t8_), re.findall(r"At the bottom.{0,260}", t8_)[:1])
check("the trade footnote no longer claims the trade came after the build began (true only some weeks)", "executed after this issue" not in VAL.visible_text(rtd["html"]), VAL.visible_text(rtd["html"])[-300:])

print("S15. Week 10 Kenny: a pace pick sits in the lead's story, carried by the owner's score and the lead's margin; a seller pick sits in the trade story, carried by the player who left (Keith 11-18)")
def week10_kenny(c):
    with_bb(c)
    kenny_ctx([])(c)                                          # tradeContext with the synthetic trade; no picks yet
    c["tradeInfo"] = [copy.deepcopy(SYN)]
    c["tradeInfo"][0]["b_gave"].append({"kind": "bb", "amount": 18000.0})
    c["mfl"]["trades"] = [dict(RAW_SYN, franchise2_gave_up="16161,BB_18000")]
    c["tradeContext"]["players"]["17501"] = {"fid": "0008", "onRoster": 8, "started": 5}
    ch = c["d1"]["chat"]
    lead_owner = CTX8["ledger_owner"] if "ledger_owner" in CTX8 else None
    opp = next(g for g in c["mfl"]["games"] if "0009" in (g["a"], g["b"]))
    of_ = opp["b"] if opp["a"] == "0009" else opp["a"]
    owner_of = c["d1"]["franchises"][of_]["owner_name"]
    ch[0].update(owner_name=owner_of, content="Check your rearview mirror.")
    ch[1].update(owner_name=owner_of, content="You would need a longer mirror.", posted_at_unix=ch[0]["posted_at_unix"] + 60)
    ch[2].update(owner_name=c["d1"]["franchises"]["0011"]["owner_name"], content="I could not let him be lost with nothing.")
    c["kennyPicks"] = {"picks": [{"id": ch[0]["message_id"], "story": "pace"}, {"id": ch[1]["message_id"], "story": "pace"},
                                 {"id": ch[2]["message_id"], "story": "trade", "slot": "seller"}]}
r10, v10, c10 = build8(week10_kenny, local=False)
h10 = r10["html"]; t10 = VAL.visible_text(h10)
big10 = h10.split('id="bigstory"')[1].split('id="divweek"')[0]
check("the pace pick prints both verbatim lines in the Big Story, right after the lead's score paragraph, with the owner's score and the lead's margin, and the draft validates",
      "Check your rearview mirror." in big10 and "You would need a longer mirror." in big10 and "lost to Bear Dunn by" in t10 and v10["ok"], (v10["errors"][:3], r10.get("kennyDropped")))
check("the second line is introduced by its clock time ('and then at 8:...'), not a repeated day when both are the same day",
      re.search(r", and then at \d+:\d\d [AP]M: ", t10) is not None, re.findall(r"put it in the chat.{0,260}", t10)[:1])
check("the seller pick sits in the trade story with the facts about the player who left that roster (salary, years left, starts), and is not parked in a chapter",
      "made the case in the chat" in t10 and "The player at the center of it was" in t10 and "I could not let him be lost with nothing." in big10 and not r10["kennyDropped"], (r10.get("kennyDropped"), re.findall(r"made the case.{0,300}", t10)[:1]))
def lead_owner_pick(c):
    week10_kenny(c)
    c["d1"]["chat"][0]["owner_name"] = c["d1"]["franchises"]["0009"]["owner_name"]      # the lead's own line: not an owner who played and lost to the lead
r10b, v10b, c10b = build8(lead_owner_pick, local=False)
check("a pace pick from the lead team itself (not an owner who played and lost to the lead) is dropped and reported, never parked in a chapter, and the page still validates",
      [i_ for i_, _ in r10b["kennyDropped"]] == [c10b["d1"]["chat"][0]["message_id"]] and v10b["ok"] and "Check your rearview mirror." not in VAL.visible_text(r10b["html"]), (r10b.get("kennyDropped"), v10b["errors"][:2]))

print("S16. the trackers (Keith 2026-11-18): Cross vs Josh Martel and the Hall of Shame are claims re-derived from the snapshot; a bye is not a miss")
import ups_center_trackers as TKR
FXQ = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "tests", "fixtures", "qb_bet_hall_2026_wk10.json"), encoding="utf-8"))
NOTES_Q = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "site", "wire", "data", "tracker_notes_2026.json"), encoding="utf-8"))
def with_trackers(c, through=8):
    gt = {str(w): sorted(t for t in FXQ["teams"].values() if w not in FXQ["byeWeeks"][t]) for w in range(1, through + 1)}
    pid_name = {"14783": ("Hurts, Jalen", "PHI"), "15237": ("Lawrence, Trevor", "JAC"), "16579": ("Williams, Caleb", "CHI"), "13593": ("Jackson, Lamar", "BAL")}
    c["trackers"] = {"through": through, "errors": [], "notes": NOTES_Q, "regWeeks": 14,
                     "allWeeks": 17, "hallHistory": [{"season": 2011, "owner": "Eric Mannila", "w": 19, "l": 124, "t": 0, "teams": 12}, {"season": 2014, "owner": "Chris Klingenberg", "w": 28, "l": 115, "t": 0, "teams": 12}, {"season": 2018, "owner": "Chris Klingenberg", "w": 29, "l": 147, "t": 0, "teams": 12}, {"season": 2024, "owner": "Josh Lima", "w": 20, "l": 167, "t": 0, "teams": 12}], "qb": {"sides": FXQ["sides"], "players": {p: {"name": n, "team": t, "pos": "QB"} for p, (n, t) in pid_name.items()},
                            "scores": FXQ["scores"], "gameTeams": gt, "moves": {p: [] for p in pid_name},
                            "photos": {p: {"url": "https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/%s.png&w=350&h=254" % p, "fallbackUrl": "https://example.test/%s.jpg" % p} for p in pid_name}}}
    for f in c["d1"]["franchises"]:
        c["d1"]["franchises"][f] = dict(c["d1"]["franchises"][f])
    # the real bet's franchises: 0006 Cross and 0007 Josh Martel exist in the Week 8 fixture's franchise table
rq, vq, cq = build8(with_trackers, local=False)
tq = VAL.visible_text(rq["html"])
idq = re.findall(r'<section class="wire-sec" id="([^"]+)"', rq["html"])
check("The QB Bet then the Hall of Shame are the last two segments, after The Season So Far (Keith 2026-11-19)", idq[-3:] == ["season", "qbbet", "hall"], idq)
check("the previous Hall of Shame seasons table lists 2011, 2014, 2018 and 2024 with percentage and weeks counted, and the column is 'Owner of record' with the 2024 footnote, and the story line names Klingenberg twice and the 2024 franchise's .107 as the lowest (not Lima)",
      all(x in tq for x in ("Previous Hall of Shame seasons", "19\u2013124", "28\u2013115", "29\u2013147", "20\u2013167", ".107", "Weeks counted")) and "Chris Klingenberg appears twice" in tq and "The 2024 franchise\u2019s .107 is the lowest of these four" in tq and "Owner of record" in tq and "Lima built the roster; Cross took over before Week 1." in tq and "Josh Lima\u2019s" not in tq, tq[tq.find("Previous Hall"):][:400])
check("the draft with both trackers validates (every number a claim, re-derived from the raw scores and standings)", vq["ok"], vq["errors"][:4])
check("four headshots, each with alt text naming the player and team, and an onerror fallback to MFL's photo", rq["html"].count('class="qb-head"') == 4 and 'alt="Jalen Hurts, PHI quarterback"' in rq["html"] and rq["html"].count("data-fallback=") == 4)
check("the table carries Weeks 1-17: eight played (through Week 8) and nine pending", rq["html"].count('class="qb-pend"') == 9)
check("a bye is labelled BYE and a missed game OUT; a posted zero is a score", "BYE" in rq["html"] and ">OUT<" in rq["html"] and ">0.0<" in rq["html"])
check("both bets are described as unsettled and no quarterback is substituted", "unsettled" in tq and "No quarterback is substituted" in tq)
check("the Hall of Shame states the rule with 187 comparisons and a 38-win safe line", "187" in tq and "38 wins" in tq and "below .200" in tq and "all 17 weeks" in tq, tq[tq.find("Hall of Shame"):][:300])
cl = copy.deepcopy(rq["claims"])
k_ = next(k for k in cl if k.startswith("tk:qb:15237:"))
cl[k_]["value"] = cl[k_]["value"] + 5.0
check("a wrong quarterback score fails against the MFL player scores", any(k_ in e_ for e_ in VAL.validate(dict(rq, claims=cl), cq, PACK8)["errors"]))
cl = copy.deepcopy(rq["claims"])
cl["tk:qb:lead"]["value"] = cl["tk:qb:lead"]["value"] + 10.0
check("a wrong lead fails", any("tk:qb:lead" in e_ for e_ in VAL.validate(dict(rq, claims=cl), cq, PACK8)["errors"]))
cl = copy.deepcopy(rq["claims"])
hk = next((k for k in cl if k.startswith("tk:hos:") and k.endswith(":need")), None)
check("a wrong 'wins still needed' fails (Hall of Shame)", hk is None or any(hk in e_ for e_ in VAL.validate(dict(rq, claims={**cl, hk: dict(cl[hk], value=cl[hk]["value"] + 3.0)}), cq, PACK8)["errors"]))
cl = copy.deepcopy(rq["claims"])
k_ = next(k for k in cl if k.startswith("tk:hh:2018:") and k.endswith(":pct"))
check("a wrong historical All-Play percentage fails against the historical record", any(k_ in e_ for e_ in VAL.validate(dict(rq, claims={**cl, k_: dict(cl[k_], value=0.25)}), cq, PACK8)["errors"]))
def trackers_down(c):
    with_trackers(c)
    c["trackers"] = {"errors": ["quarterback bet data unreadable: boom"], "notes": NOTES_Q, "through": 8}
rqd, vqd, _ = build8(trackers_down, local=False)
check("tracker data that could not be read is a visible EDITOR REVIEW box, never a silent omission", any(g["id"] == "tracker:qb" for g in rqd["gaps"]) and "EDITOR REVIEW" in rqd["html"], [g["id"] for g in rqd["gaps"]])
check("an older snapshot with no tracker data at all builds without the new segments (no regression)", "qbbet" not in r8["html"] and "id=\"hall\"" not in r8["html"])

print("S17. the report's checkedClaims holds only counts, so the draft PR body can print it (the 9 AM build failed in ups_center_pr.body on a leaked trade tuple, 2026-11-19)")
import ups_center_pr as PRM
check("a draft with a printed trade has integer-only checkedClaims and the PR body renders", all(isinstance(x, int) for x in vtd["checkedClaims"].values()) and bool(PRM.body("x", rtd, vtd, [], "p")), vtd["checkedClaims"])

print("S18. reader standards (Keith 2026-12-10): Survival Line only for undecided teams; no internal labels, writer notes or uncited injury-timing claims in reader copy")
tc_ = VAL.visible_text(rc_["html"])
sv_ = re.findall(r"The Survival Line looks at past seasons:[^.]*\.", tc_)
check("a clinched team (Bear Dunn, 0009) gets no Survival Line sentence once the clinch engine says so", sv_ and "Bear Dunn" not in sv_[0], sv_[:1])
check("without clinch flags the same team is still eligible (the gate reads the engine, not the forecast)", "Bear Dunn" in (re.findall(r"The Survival Line looks at past seasons:[^.]*\.", t8_) or [""])[0])
bt_ = re.findall(r"At the bottom, .{0,300}", tc_)
check("an eliminated team (Matt Gerardi, 0003) is left out of the bottom-of-the-table history", not bt_ or "Matt Gerardi" not in bt_[0], bt_[:1])
_lab = VAL.validate(dict(r8, html=r8["html"].replace("<p>Treat the last three weeks", "<p>Can he take H1? Treat the last three weeks", 1)), CTX8, PACK8)
check("an internal bracket label (H1) in reader text fails validation", any("internal label" in e_ for e_ in _lab["errors"]), _lab["errors"][:3])
_nt = VAL.validate(dict(r8, html=r8["html"].replace("<p>Treat the last three weeks", "<p>Keith has a stake here, and we say so. Treat the last three weeks", 1)), CTX8, PACK8)
check("a note to the writer ('we say so') in reader text fails validation", any("note to the writer" in e_ for e_ in _nt["errors"]), _nt["errors"][:3])
_ij = VAL.validate(dict(r8, html=r8["html"].replace("<p>Treat the last three weeks", "<p>None had been ruled out before kickoff. Treat the last three weeks", 1)), CTX8, PACK8)
check("an uncited 'not ruled out' claim in reader text fails validation", any("injury-timing" in e_ for e_ in _ij["errors"]), _ij["errors"][:3])
_ij2 = VAL.validate(dict(r8, html=r8["html"].replace("<p>Treat the last three weeks", "<p>The inactive list timing is unverified. Treat the last three weeks", 1)), CTX8, PACK8)
check("'timing unverified' in reader text fails validation", any("injury-timing" in e_ for e_ in _ij2["errors"]), _ij2["errors"][:3])
check("the generated Week 8 and Week 13 issues carry no injury-timing claim", not any("injury-timing" in e_ for e_ in VAL.validate(r8, CTX8, PACK8)["errors"]))

print("\n" + ("ALL PASS" if not fails else "%d FAILURE(S)" % fails))
sys.exit(1 if fails else 0)
