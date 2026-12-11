#!/usr/bin/env python3
"""UPS Center edition checker (ups_center_edition_check.py) -- every rule must FAIL on incorrect copy or data.

WHY (Keith 2026-12-10): the validator checks only the generated draft through its claim ledger; editors then hand-edit
the issue (Week 13 was hand-built) and nothing checked the reader edition or the publish copy, so the same mistakes came
back each week. "Finding a number somewhere on the page is not a factual check": each data rule compares a sentence with
an MFL export, and each rule has a negative case below that mutates a copy of the published Week 13 and expects the
specific ERROR.

Offline. Inputs: the published site/wire/articles/2026/2026-wk13-ups-center.html and the trimmed Week 13 MFL exports in
tests/fixtures/ups_center_edition/2026_wk13/ (public league data MFL already serves).

Usage:
  python3 pipelines/etl/wire/test_ups_center_edition_check.py
"""
import json
import os
import re
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ups_center_edition_check as E  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
ART = os.path.join(REPO, "site", "wire", "articles", "2026", "2026-wk13-ups-center.html")
DATA = os.path.join(REPO, "tests", "fixtures", "ups_center_edition", "2026_wk13")
W13 = open(ART, encoding="utf-8").read()

fails = 0


def check(name, ok, detail=""):
    global fails
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "\n     " + str(detail)[:600]))
    if not ok:
        fails += 1


def errs(rep, kind=None):
    return [r for r in rep["errors"] if kind is None or r["check"] == kind]


def has_err(rep, kind, pattern):
    return any(re.search(pattern, r["msg"]) for r in errs(rep, kind))


def sub1(doc, old, new):
    assert doc.count(old) == 1, (old, doc.count(old))
    return doc.replace(old, new)


def section_span(doc, sid):
    m = re.search(r'<section class="wire-sec" id="%s"' % sid, doc)
    n = re.search(r'<section class="wire-sec" id=', doc[m.end():])
    end = m.end() + n.start() if n else doc.index("</body>")
    return m.start(), end


def run(doc, data=DATA, reviewed=None):
    return E.check(doc, data, reviewed)


# ---------------------------------------------------------------- the published Week 13: everything but Boomer's length
base = run(W13)
check("Week 13: exactly one ERROR, and it is Boomer's word count (about 140 words, the spec is 350-425)",
      len(base["errors"]) == 1 and base["errors"][0]["check"] == "boomer" and re.search(r"Boomer speaks 1[34]\d words", base["errors"][0]["msg"]),
      base["errors"])
check("Week 13: no WARN (QB bet and Hall present; clinch flags given)", not base["warnings"], base["warnings"])
passed = {r["check"] for r in base["results"] if r["level"] == "PASS"}
check("Week 13: structure, boomer (toss, handback, desk line), language, rooting, attribution, picks and history each PASS",
      {"structure", "boomer", "language", "rooting", "attribution", "picks", "history"} <= passed, sorted(passed))
check("Week 13 Boomer: toss, handback and desk line all pass",
      sum(1 for r in base["results"] if r["check"] == "boomer" and r["level"] == "PASS") == 3, [r for r in base["results"] if r["check"] == "boomer"])
att = base["attribution"]
print("     Week 13 attributions verified (%d): %s" % (len(att["verified"]), sorted({"%s->%s" % (v["player"], v["owner"]) for v in att["verified"]})))
print("     skipped (%d): %s" % (len(att["skipped"]), sorted({"%s: %s" % (v.get("player"), v["why"]) for v in att["skipped"]})))
check("Week 13: real attributions verified against MFL's Week 13 rosters (> 20), zero false positives",
      len(att["verified"]) > 20 and not att["errors"], att["errors"])
want = {("Cam Ward", "Brian Cross"), ("Ja'Marr Chase", "Eric Martel"), ("Rome Odunze", "Josh Martel"), ("Tommy DeVito", "Keith Creelman"),
        ("Jaxon Smith-Njigba", "Bear Dunn"), ("Jayden Daniels", "Bear Dunn"), ("Chris Olave", "Shawn Blake"), ("Brock Purdy", "Shawn Blake"),
        ("Quentin Lake", "Eric Martel"), ("Carnell Tate", "Chris Klingenberg")}
got = {(v["player"], v["owner"]) for v in att["verified"]}
check("Week 13: each covered phrasing is recognized (Player for Owner, on Owner's bench, Owner started, Owner's Player, "
      "Player (POS, Owner), Player gave Owner, Player, Owner's position, scored X for Owner)", want <= got, want - got)
check("an ambiguous player name is skipped, never guessed (two MFL players print as Justin Jefferson)",
      any(v.get("player") == "Justin Jefferson" and "2 MFL players" in v["why"] for v in att["skipped"]), att["skipped"])
pk = base["picks"]
check("Week 13: pick holders verified against futureDraftPicks, none wrong",
      len(pk["verified"]) >= 10 and not pk["errors"] and ("Keith Creelman", "Matt Gerardi") in {(v["holder"], v["original"]) for v in pk["verified"]}, pk)
check("a pick sentence with an ambiguous short name ('Martel holds Keith's first') is skipped, not guessed",
      any(v.get("text", "").startswith("Martel holds") for v in pk["skipped"]), pk["skipped"])

# ---------------------------------------------------------------- Tier A negatives
r = run(sub1(W13, '<span class="seg">5</span>', '<span class="seg">4</span>'), data=None)
check("duplicated section number -> ERROR", has_err(r, "structure", r"segment numbers must run 1\.\.10"), r["errors"])
d = sub1(W13, '<span class="seg">5</span>', '<span class="seg">X</span>')
d = sub1(d, '<span class="seg">6</span>', '<span class="seg">5</span>').replace('<span class="seg">X</span>', '<span class="seg">6</span>')
r = run(d, data=None)
check("section numbers out of order -> ERROR", has_err(r, "structure", r"divweek=6, plays=5"), r["errors"])

a, b = section_span(W13, "boomer")
r = run(W13[:a] + W13[b:], data=None)
check("Boomer segment removed -> ERROR", has_err(r, "boomer", r"Boomer's Three-Minute Rundown is missing"), r["errors"])

a, b = section_span(W13, "boomer")
_sec = W13[a:b]
_box = re.sub(r'<div class="desk-lines"[\s\S]*</div>', '<div class="editor-gap" data-editor-gap="boomer:rundown">EDITOR REVIEW &mdash; write the rundown</div>', _sec, count=1)
r = run(W13[:a] + _box + W13[b:], data=None)
check("a generated draft's open boomer:rundown box -> one Boomer ERROR naming the box (no crash, no generic toss/word errors)",
      [x["msg"][:40] for x in errs(r, "boomer")] == ["Boomer's rundown is still an open editor"] and "boomer:rundown" in errs(r, "boomer")[0]["msg"], r["errors"])
r = run(sub1(W13, "That is your rundown. Stu, Rich, back to you.", "That is your rundown."), data=None)
check("Boomer handback removed -> ERROR (and nothing else about the toss)",
      has_err(r, "boomer", r"no handback") and not has_err(r, "boomer", r"no toss"), r["errors"])
r = run(sub1(W13, "Boomer, the floor is yours.", "The floor is yours."), data=None)
check("toss without Boomer's name -> ERROR", has_err(r, "boomer", r"no toss"), r["errors"])
r = run(sub1(W13, '<div class="lt rich"><div class="who">Rich</div><p>Thanks, Boomer.',
              '<div class="lt boomer"><div class="who">Boomer</div><p>Thanks, Boomer.'), data=None)
check("no desk line after the handback -> ERROR", has_err(r, "boomer", r"no Stuart or Rich line after"), r["errors"])

# Boomer's length: grow his lines to the target, then to the warning band
def boomer_words(n_extra_lines, per=None):
    line = '<div class="lt boomer"><div class="who">Boomer</div><p>%s</p></div>' % ("word " * (per or 50)).strip()
    return sub1(W13, '<div class="lt boomer"><div class="who">Boomer</div><p>That is your rundown.',
                line * n_extra_lines + '<div class="lt boomer"><div class="who">Boomer</div><p>That is your rundown.')
r = run(boomer_words(5), data=None)        # 140 + 250 = 390 words
check("Boomer at ~390 words -> PASS on length", not errs(r, "boomer") and any(x["check"] == "boomer" and "390 words" in x["msg"] and x["level"] == "PASS" for x in r["results"]),
      [x for x in r["results"] if x["check"] == "boomer"])
r = run(boomer_words(4), data=None)        # 340 words
check("Boomer at ~340 words -> WARN, not ERROR", not errs(r, "boomer") and any(x["check"] == "boomer" and "340 words" in x["msg"] for x in r["warnings"]), r["results"])
r = run(boomer_words(7), data=None)        # 490 words
check("Boomer at ~490 words -> ERROR", has_err(r, "boomer", r"490 words"), r["errors"])
d = sub1(W13, '<div class="lt boomer"><div class="who">Boomer</div><p>And the bench.', '<div class="lt rich"><div class="who">Rich</div><p>And the bench.')
r = run(sub1(d, '<div class="lt boomer"><div class="who">Boomer</div><p>Rome Odunze', '<div class="lt rich"><div class="who">Rich</div><p>Rome Odunze'), data=None)
check("fewer than four Boomer lines -> ERROR", has_err(r, "boomer", r"3 Boomer line\(s\); at least four"), r["errors"])

a, b = section_span(W13, "qbbet")
q = W13[a:b]
w14 = section_span(W13, "week14")[0]
r = run(W13[:w14] + q + W13[w14:a] + W13[b:], data=None)
check("QB bet moved before the playoff segments -> ERROR", has_err(r, "structure", r"qbbet must come after the story and playoff segments"), r["errors"])
a, b = section_span(W13, "qbbet")
r = run(W13[:a] + W13[b:].replace('<section class="wire-sec" id="hall"', '<section class="wire-sec" id="hall"'), data=None)
check("no QB bet this week -> WARN, not ERROR", any("no QB bet" in w["msg"] for w in r["warnings"]) and not has_err(r, "structure", r"qbbet must"), r["warnings"])

r = run(sub1(W13, "<title>UPS Center: Week 13</title>", "<title>UPS Center: Week 12</title>"), data=None)
check("meta week disagrees with the <title> -> ERROR", has_err(r, "structure", r"edition week disagrees"), r["errors"])

LINE = "Eric Mannila has clinched one of the byes."
for name, new, kind, pat in (
        ("an 'H1' label", "Eric Mannila is H1 in the bracket.", "language", r"internal label \(H1-H6\)"),
        ("'we say so'", "Eric Mannila has clinched one of the byes, and we say so.", "language", r"note to the writer"),
        ("'None had been ruled out before kickoff.'", LINE + " None had been ruled out before kickoff.", "language", r"injury-timing claim"),
        ("technical narration ('nflverse')", LINE + " The nflverse box score agrees.", "language", r"technical narration"),
        ("technical narration ('D1')", LINE + " The D1 rows agree.", "language", r"technical narration"),
        ("'every early exit'", LINE + " Every early exit helps Josh Martel.", "rooting", r"WINNER gets 1\.07.*LOSER gets 1\.09"),
        ("'the earlier Cutting goes out, the better'", LINE + " For Josh, the earlier Cutting goes out, the better.", "rooting", r"broad pick-rooting claim")):
    r = run(sub1(W13, LINE, new), data=None)
    check("%s -> ERROR" % name, has_err(r, kind, pat), r["errors"])
check("allowed: Week 13's '10,000 simulated seasons.' is not technical narration", not errs(base, "language"))

# ---------------------------------------------------------------- Tier B negatives
r = run(sub1(W13, "Cam Ward for Brian Cross", "Cam Ward for Josh Martel"))
check("player attributed to the wrong owner (Cam Ward for Josh Martel) -> ERROR naming his real Week 13 franchise",
      has_err(r, "attribution", r"Cam Ward is attributed to Josh Martel.*Brian Cross \(0006\)"), r["errors"])
r = run(sub1(W13, "Jaxon Smith-Njigba (WR, Bear Dunn)", "Jaxon Smith-Njigba (WR, Ryan Bousquet)"))
check("wrong owner in the projection ledger -> ERROR", has_err(r, "attribution", r"Jaxon Smith-Njigba is attributed to Ryan Bousquet"), r["errors"])
r = run(sub1(W13, "Tommy DeVito went 19 of 25 for 265 and two touchdowns: 23.8 points, on Keith Creelman&rsquo;s bench.",
             "Tommy DeVito went 19 of 25 for 265 and two touchdowns: 23.8 points, on Matt Gerardi&rsquo;s bench."))
check("wrong owner's bench -> ERROR", has_err(r, "attribution", r"Tommy DeVito is attributed to Matt Gerardi"), r["errors"])
r = run(sub1(W13, "Cam Ward for Brian Cross", "In Week 12, Cam Ward for Josh Martel"))
check("a sentence about another week is skipped, not checked against Week 13 rosters",
      not errs(r, "attribution") and any("another week" in v["why"] for v in r["attribution"]["skipped"]), r["errors"])

r = run(sub1(W13, "<b>Matt Gerardi</b><br><small>owned by <b>Keith Creelman</b>", "<b>Matt Gerardi</b><br><small>owned by <b>Shawn Blake</b>"))
check("wrong pick holder in the table (Gerardi's first owned by Shawn Blake) -> ERROR",
      has_err(r, "picks", r"Matt Gerardi's 2027 first held by Keith Creelman, not Shawn Blake"), r["errors"])
r = run(sub1(W13, LINE, LINE + " Shawn Blake holds Matt Gerardi&rsquo;s 2027 first."))
check("wrong pick holder in prose ('Shawn Blake holds Matt Gerardi's 2027 first') -> ERROR",
      has_err(r, "picks", r"held by Keith Creelman, not Shawn Blake"), r["errors"])
r = run(sub1(W13, "Josh Martel holds Brian Cutting&rsquo;s and Shawn Blake&rsquo;s firsts.", "Josh Martel holds Brian Cutting&rsquo;s and Bear Dunn&rsquo;s firsts."))
check("wrong second pick in 'holds A's and B's firsts' -> ERROR", has_err(r, "picks", r"Bear Dunn's 2027 first held by Matt Gerardi, not Josh Martel"), r["errors"])

SURV = " The Survival Line: of teams with %s&rsquo;s All-Play rank at this point, 18 of 19 made the playoffs."
r = run(sub1(W13, LINE, LINE + SURV % "Bear Dunn"))
check("Survival Line sentence about Bear Dunn (clinched) -> ERROR", has_err(r, "history", r"Bear Dunn, who is clinched"), r["errors"])
r = run(sub1(W13, LINE, LINE + SURV % "Ryan Bousquet"))
check("Survival Line sentence about Ryan Bousquet (eliminated) -> ERROR", has_err(r, "history", r"Ryan Bousquet, who is eliminated"), r["errors"])
r = run(sub1(W13, LINE, LINE + SURV % "Derrick Whitman"))
check("Survival Line sentence about Derrick Whitman (still alive) -> no history ERROR", not errs(r, "history"), r["errors"])
tmp = tempfile.mkdtemp()
try:
    for f in os.listdir(DATA):
        if f != "clinch.json":
            shutil.copy(os.path.join(DATA, f), tmp)
    r = run(sub1(W13, LINE, LINE + SURV % "Bear Dunn"), data=tmp)
    check("no clinch flags -> history check WARNs that it was skipped (never passes by default)",
          not errs(r, "history") and any(w["check"] == "history" and "no clinch flags" in w["msg"] for w in r["warnings"]), r["results"])
    # the clinch engine's own letters are accepted too: {byFid: {fid: {x, y, z, e}}}
    json.dump({"byFid": {"0009": {"x": True, "y": True, "z": True, "e": False}}}, open(os.path.join(tmp, "clinch.json"), "w"))
    r = run(sub1(W13, LINE, LINE + SURV % "Bear Dunn"), data=tmp)
    check("clinch flags in the engine's x/y/z/e shape are read (Bear Dunn clinched -> ERROR)", has_err(r, "history", r"Bear Dunn, who is clinched"), r["errors"])
finally:
    shutil.rmtree(tmp)

# owner names: the repo snapshot first, then owners.json in the data dir
src, own = E.owner_names("2026", DATA)
check("owner names come from the repo's franchise_assets snapshot (owner, not franchise, names)",
      src == "site/rookies/franchise_assets_2026.json" and own.get("0006") == "Brian Cross" and own.get("0009") == "Bear Dunn" and len(own) == 12, (src, own))
src, own = E.owner_names("1999", DATA)
check("fallback: owners.json in the data dir when the repo has no snapshot for the season",
      src == "owners.json (data dir)" and own.get("0008") == "Keith Creelman", (src, own))

# ---------------------------------------------------------------- Tier C: publish copy vs reviewed copy
REV = W13.replace("status: live\n  publishedAt: 2026-12-10T17:27:00Z\n", "status: draft\n  publishedAt:\n", 1)
REV = REV.replace("<title>UPS Center: Week 13</title>", "<title>UPS Center: Week 13 (draft)</title>", 1)
REV = sub1(REV, "Week 13 recap.</p>", "Week 13 recap. <b>Draft for review: not published.</b></p>")
check("reviewed copy fixture: the three publish edits reversed", REV != W13 and "(draft)" in REV and "status: draft" in REV and "Draft for review" in REV)
r = E.check(W13, None, REV, tiers="C")
check("publish copy == reviewed copy + publish edits -> PASS", not r["errors"] and sum(1 for x in r["results"] if x["check"] == "publish" and x["level"] == "PASS") == 2, r["errors"])
r = E.check(W13.replace("Bear 52.3%", "Bear 52.4%", 1), None, REV, tiers="C")
check("publish copy with one changed figure -> ERROR showing the first differing text",
      has_err(r, "publish", r"text differs.*Bear 52\.3%.*Bear 52\.4%"), r["errors"])
r = E.check(REV, None, REV, tiers="C")
check("a 'publish copy' still marked draft -> ERROR", has_err(r, "publish", r"must be status: live"), r["errors"])

# ---------------------------------------------------------------- CI policy and CLI
check("CI policy: Week 13 (published 2026-12-10) is grandfathered", E.ci_policy(W13)[0] is False)
check("CI policy: a draft is reported, not gated", E.ci_policy(REV)[0] is False)
check("CI policy: a publish copy on or after 2026-12-11 is gated",
      E.ci_policy(W13.replace("publishedAt: 2026-12-10T17:27:00Z", "publishedAt: 2026-12-17T17:00:00Z"))[0] is True)
tmp = tempfile.mkdtemp()
try:
    p = os.path.join(tmp, "a.html")
    open(p, "w", encoding="utf-8").write(W13.replace("publishedAt: 2026-12-10T17:27:00Z", "publishedAt: 2026-12-17T17:00:00Z"))
    import contextlib, io
    with contextlib.redirect_stdout(io.StringIO()) as out:
        rc_gated = E.main([p, "--ci"])
        rc_w13 = E.main([ART, "--ci"])
        rc_full = E.main([ART, "--data", DATA, "--json", os.path.join(tmp, "r.json")])
    check("CLI --ci: exit 1 on a gated publish copy with a Tier A error; 0 for grandfathered Week 13", rc_gated == 1 and rc_w13 == 0, out.getvalue()[-400:])
    check("CLI with --data: exit 1 (Boomer), report lists ERROR/WARN/PASS and the editorial standards; JSON written",
          rc_full == 1 and all(s in out.getvalue() for s in ("ERROR (1)", "WARN (0)", "PASS (", "Editorial judgment, not checked")) and
          json.load(open(os.path.join(tmp, "r.json")))["errors"][0]["check"] == "boomer", out.getvalue()[-300:])
finally:
    shutil.rmtree(tmp)

print("\n" + ("ALL PASS" if not fails else "%d FAILURE(S)" % fails))
sys.exit(1 if fails else 0)
