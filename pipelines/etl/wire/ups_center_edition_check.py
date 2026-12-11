#!/usr/bin/env python3
"""Edition checker for a UPS Center weekly article: any edition (generated draft, editor's reader edition, publish copy).

ups_center_validate.py checks the GENERATED draft through its claim ledger. Editors then hand-edit the issue, and nothing
checked the final HTML. This does, against data, and every rule has a negative test (test_ups_center_edition_check.py).
Finding a number somewhere on the page is not a factual check: each Tier B rule compares a sentence with an MFL export.

    python3 pipelines/etl/wire/ups_center_edition_check.py ARTICLE.html [--data DIR] [--reviewed REVIEWED.html] [--json OUT]

Exit 1 on any ERROR. Standard: docs/wire/ups_center_reporting_standard.md.

Tier A (no data; also run in CI on changed articles, .github/workflows/check-wire.yml):
  structure   <section class="wire-sec" id> segments numbered 1..N in order; the meta week matches the title and kicker;
              QB bet / Hall of Shame are among the last segments, followed only by Elias            (standard 2.2)
  boomer      Boomer's segment: toss by name, at least four Boomer lines, a handback to Stu/Rich, a desk line after it;
              350-425 spoken words (WARN outside, ERROR outside 300-475)                          (standard 2.3)
  language    internal H1-H6 labels, notes to the writer, uncited injury-timing claims (the validator's own rules),
              and technical narration                                                              (standards 5, 10)
  rooting     broad pick-rooting claims the slot rules contradict ("every early exit")             (standard 6.2)
Tier B (--data DIR: the week's MFL exports, see load_data):
  attribution "<Player> for <Owner>" and similar: the player was on that franchise's roster in the article week
  picks       "<Owner> holds <Owner2>'s first": MFL futureDraftPicks' current holder
  history     playoff-qualification history only for a team the clinch engine has not decided    (standard 3)
Tier C (--reviewed REVIEWED.html):
  publish     the publish copy equals the reviewed copy apart from the publish edits               (standard 7.3)

Matchers are deliberately conservative: a name that is ambiguous, a sentence about another week, or a phrasing the
patterns do not cover is skipped and counted, never guessed. Editorial standards are listed at the end of the report.
"""
import argparse
import html as H
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ups_center_validate as VAL   # noqa: E402  (visible_text, reader_language_errors)

REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))

BOOMER_TARGET = (350, 425)     # Keith's Boomer spec, "approximate": WARN outside
BOOMER_HARD = (300, 475)       # ERROR outside
TAIL_IDS = ("qbbet", "hall")   # season-long trackers: toward the end
AFTER_TAIL_OK = {"qbbet", "hall", "elias"}

# Technical narration a reader should never see. Kept tight: Week 13's "from 10,000 simulated seasons." is fine; the
# validator's "simulat* seasons (" form is the parenthetical method note that is not.
TECH_RE = re.compile(r"(?i:claim kind|franchise[ _]id|nflverse|simulat\w* seasons? \()|\bD1\b")
# Standard 6.2: on the playoff side the Week-15 losers' game WINNER gets 1.07 and the semifinal losers' game LOSER gets 1.09
# (canon docs/league_context_v1.md A1; season_sim.SLOT_BY_FINISH), so an early exit is not good for a pick holder game by game.
ROOTING_RE = re.compile(r"(?i)[^.]{0,40}(?:\bevery early exit\b|\bthe earlier\b[^.]{0,60}\bgoes out,? the better\b)[^.]{0,40}")
ROOTING_WHY = ("the slot rules contradict it: the two Week 15 losers play and the WINNER gets 1.07; the two semifinal losers play "
               "and the LOSER gets 1.09 (docs/league_context_v1.md A1, season_sim.SLOT_BY_FINISH)")

EDITORIAL = [
    "2.1 one coherent, story-driven show; transitions name the next segment's subject",
    "2.2 story order responds to what mattered this week",
    "2.3 Boomer's voice: cold open on the week's clearest verified result, five to seven quick hits, his calls used naturally",
    "2.3 every play Boomer describes is grounded in a box score, play-by-play or MFL",
    "3 recurring segments re-justified; a historical comparison has a relevant question, comparable rules, correct owners, explicit window",
    "4 PPG / contribution windows and game counts; pregame projections; XFP use",
    "5 attribution outside the covered phrasings; quotes' speaker, context and relevance; injury timing searched and cited",
    "5 / 8 decision quality is not hindsight; never infer an owner's motives",
    "6.1 trades; 6.2 originating franchise vs holder vs slot result kept separate in prose; historical picks traced",
    "7 seeding thresholds stated both ways; one forecast snapshot; numbers consistent across segments",
    "9 Elias corrections carried through prose; the reviewer packet",
]


# ------------------------------------------------------------------ helpers
class Results(object):
    def __init__(self):
        self.items = []

    def add(self, level, check, msg):
        self.items.append({"level": level, "check": check, "msg": msg})

    def err(self, check, msg):
        self.add("ERROR", check, msg)

    def warn(self, check, msg):
        self.add("WARN", check, msg)

    def ok(self, check, msg):
        self.add("PASS", check, msg)


def vis(fragment):
    """Visible text of an HTML fragment, by the validator's own rules."""
    return VAL.visible_text("<body>" + fragment)


def _norm(s):
    return re.sub(r"\s+", " ", s.replace("’", "'").replace("‘", "'").replace(" ", " ")).strip()


def meta_field(doc, key):
    m = re.search(r"<!--wire-meta[\s\S]*?-->", doc)
    f = re.search(r"^\s*%s:[ \t]*(\S*)" % re.escape(key), m.group(0), re.M) if m else None
    return f.group(1).strip() if f else None


def sections(doc):
    """[{id, seg, label, html, start}] in document order, from <section class="wire-sec" ...> tags."""
    tags = list(re.finditer(r'<section\b[^>]*\bclass="wire-sec"[^>]*>', doc))
    out = []
    for i, m in enumerate(tags):
        end = tags[i + 1].start() if i + 1 < len(tags) else doc.find("</body>", m.end())
        body = doc[m.end():end if end > 0 else len(doc)]
        sid = re.search(r'\bid="([^"]*)"', m.group(0))
        seg = re.search(r'<span class="seg">\s*(\d+)\s*</span>', body)
        lab = re.search(r'<div class="label">([\s\S]*?)</div>', body)
        out.append({"id": sid.group(1) if sid else None, "seg": int(seg.group(1)) if seg else None,
                    "label": _norm(vis(lab.group(1))) if lab else "", "html": body, "start": m.start()})
    return out


def dialogue(fragment):
    """[(speaker, text)] for the desk lines <div class="lt X"><div class="who">Name</div><p>...</p></div>."""
    return [(_norm(H.unescape(w)), _norm(vis(t))) for w, t in
            re.findall(r'<div class="lt [\w-]+"><div class="who">([^<]*)</div>([\s\S]*?)</div>', fragment)]


# ------------------------------------------------------------------ Tier A
def tier_a(doc, R):
    secs = sections(doc)
    ids = [s["id"] for s in secs]
    # numbering
    if not secs:
        R.err("structure", "no <section class=\"wire-sec\"> segments found")
        return
    noid = [i for i, s in enumerate(secs) if not s["id"]]
    noseg = [s["id"] for s in secs if s["seg"] is None]
    if noid:
        R.err("structure", "segment(s) without an id at position(s) %s" % [i + 1 for i in noid])
    if noseg:
        R.err("structure", "segment(s) without a <span class=\"seg\"> number: %s" % noseg)
    nums = [s["seg"] for s in secs]
    if nums == list(range(1, len(secs) + 1)):
        R.ok("structure", "segments numbered 1..%d in order: %s" % (len(secs), ", ".join(ids)))
    elif not noseg:
        R.err("structure", "segment numbers must run 1..%d in document order with no gaps or duplicates; found %s"
              % (len(secs), ", ".join("%s=%s" % (s["id"], s["seg"]) for s in secs)))
    dup = sorted({i for i in ids if i and ids.count(i) > 1})
    if dup:
        R.err("structure", "duplicate segment id(s): %s" % dup)
    # week
    mw = meta_field(doc, "week")
    tw = re.search(r"<title>[^<]*?\bWeek\s+(\d+)", doc)
    kw = re.search(r'class="wire-eyebrow">[^<]*?\bWeek\s+(\d+)', doc)
    weeks = {"wire-meta": mw, "<title>": tw.group(1) if tw else None, "kicker": kw.group(1) if kw else None}
    have = {k: int(v) for k, v in weeks.items() if v and v.isdigit()}
    if "wire-meta" not in have:
        R.err("structure", "the wire-meta comment has no week")
    elif len(set(have.values())) > 1:
        R.err("structure", "edition week disagrees: %s" % ", ".join("%s Week %s" % kv for kv in sorted(have.items())))
    else:
        missing = [k for k in weeks if k not in have]
        (R.warn if missing else R.ok)("structure", "meta week %d matches %s%s" % (
            have["wire-meta"], ", ".join(k for k in have if k != "wire-meta") or "nothing else",
            "; no week found in %s" % ", ".join(missing) if missing else ""))
    # tail order: QB bet and Hall of Shame toward the end, followed only by Elias
    tail = [i for i, s in enumerate(ids) if s in TAIL_IDS]
    if not tail:
        R.warn("structure", "no QB bet (id qbbet) or Hall of Shame (id hall) segment this week")
    else:
        after = [s for s in ids[tail[0]:] if s not in AFTER_TAIL_OK]
        if after:
            R.err("structure", "%s must come after the story and playoff segments, followed only by Elias; after it: %s"
                  % (ids[tail[0]], ", ".join(after)))
        else:
            R.ok("structure", "%s %s among the last segments, followed only by %s" % (
                " and ".join(ids[i] for i in tail), "are" if len(tail) > 1 else "is",
                ", ".join(s for s in ids[tail[-1] + 1:]) or "nothing"))
        for t in TAIL_IDS:
            if t not in ids:
                R.warn("structure", "no %s segment this week" % {"qbbet": "QB bet (id qbbet)", "hall": "Hall of Shame (id hall)"}[t])
    tier_a_boomer(secs, R)
    # language
    text = VAL.visible_text(doc)
    lang = VAL.reader_language_errors(text)
    for e in lang:
        R.err("language", e)
    tech = [m.group(0) for m in re.finditer(r".{0,30}(?:%s).{0,30}" % TECH_RE.pattern, text)]
    if tech:
        R.err("language", "technical narration in reader text: %s" % tech[0].strip())
    if not lang and not tech:
        R.ok("language", "no internal labels, writer notes, uncited injury-timing claims or technical narration")
    root = ROOTING_RE.search(text)
    if root:
        R.err("rooting", "broad pick-rooting claim '%s': %s" % (root.group(0).strip(), ROOTING_WHY))
    else:
        R.ok("rooting", "no broad early-exit rooting claim")


def tier_a_boomer(secs, R):
    idx = [i for i, s in enumerate(secs) if s["id"] == "boomer"]
    if not idx:
        R.err("boomer", "Boomer's Three-Minute Rundown is missing (a segment with id \"boomer\"); it appears in every issue")
        return
    s = secs[idx[0]]
    if "Boomer" not in s["label"]:
        R.err("boomer", "the boomer segment's title does not name Boomer: %r" % s["label"])
    lines = dialogue(s["html"])
    bi = [i for i, (w, _) in enumerate(lines) if w == "Boomer"]
    box = re.findall(r'data-editor-gap="(boomer:[^"]*)"', s["html"])
    if box:
        # a generated draft: the segment is an open EDITOR REVIEW box until an editor writes the rundown
        R.err("boomer", "Boomer's rundown is still an open editor box (%s); the editor writes it (toss, cold open, quick hits, "
                        "handback, %d-%d words) and removes the box" % (", ".join(box), BOOMER_TARGET[0], BOOMER_TARGET[1]))
        if not bi:
            return
    if len(bi) < 4:
        R.err("boomer", "%d Boomer line(s); at least four" % len(bi))
    if not bi:
        return
    prev = dialogue(secs[idx[0] - 1]["html"])[-1:] if idx[0] > 0 else []
    toss = [t for w, t in prev + lines[:bi[0]] if w in ("Stuart", "Rich") and re.search(r"\bBoomer\b", t)]
    if toss:
        R.ok("boomer", "toss to Boomer by name: %r" % toss[-1][:80])
    else:
        R.err("boomer", "no toss: no Stuart or Rich line names Boomer before his first line")
    last = lines[bi[-1]][1]
    if re.search(r"\b(?:Stu|Stuart|Rich)\b", last):
        R.ok("boomer", "handback: %r" % last[:80])
    else:
        R.err("boomer", "no handback: Boomer's last line does not send it back to Stu or Rich: %r" % last[:80])
    desk = [w for w, _ in lines[bi[-1] + 1:] if w in ("Stuart", "Rich")]
    if desk:
        R.ok("boomer", "desk line after the handback (%s)" % desk[0])
    else:
        R.err("boomer", "no Stuart or Rich line after Boomer's handback")
    words = sum(len(t.split()) for w, t in lines if w == "Boomer")
    lo, hi = BOOMER_TARGET
    if not BOOMER_HARD[0] <= words <= BOOMER_HARD[1]:
        R.err("boomer", "Boomer speaks %d words in %d lines; target %d-%d, fails outside %d-%d" % ((words, len(bi), lo, hi) + BOOMER_HARD))
    elif not lo <= words <= hi:
        R.warn("boomer", "Boomer speaks %d words in %d lines; target %d-%d" % (words, len(bi), lo, hi))
    else:
        R.ok("boomer", "Boomer speaks %d words in %d lines (target %d-%d)" % (words, len(bi), lo, hi))


# ------------------------------------------------------------------ Tier B data
def _load(d, name, required=True):
    p = os.path.join(d, name)
    if not os.path.exists(p):
        if required:
            raise SystemExit("missing %s in %s" % (name, d))
        return None
    with open(p, encoding="utf-8") as fh:
        return json.load(fh)


def _aslist(x):
    return x if isinstance(x, list) else ([x] if x else [])


def clinch_flags(raw):
    """{fid: (clinched, eliminated)} from clinch.json: {fid: {clinched, eliminated}}, the clinch engine's letters
    {fid: {x, y, z, e}} (X = clinched a playoff spot, E = eliminated; ups_center_prob), either one under "byFid", or a run
    record's {"clinch": {"byFid": ...}}. None when there are no usable flags."""
    if not isinstance(raw, dict):
        return None
    if isinstance(raw.get("clinch"), dict):
        raw = raw["clinch"]
    if isinstance(raw.get("byFid"), dict):
        raw = raw["byFid"]
    out = {}
    for f, v in raw.items():
        if not (re.fullmatch(r"\d{4}", str(f)) and isinstance(v, dict)):
            continue
        if "clinched" in v or "eliminated" in v:
            out[f] = (bool(v.get("clinched")), bool(v.get("eliminated")))
        elif "x" in v or "e" in v:
            out[f] = (bool(v.get("x")), bool(v.get("e")))
    return out or None


def owner_names(season, data_dir):
    """{fid: owner display name}. Owner names are not franchise names. Source order: the repo's committed snapshot
    site/rookies/franchise_assets_<season>.json (refreshed from D1 franchises: original_owner_name per original franchise),
    then owners.json ({fid: name}) in the data dir. (source, map) or (None, {}) when neither covers every franchise."""
    p = os.path.join(REPO, "site", "rookies", "franchise_assets_%s.json" % season)
    if os.path.exists(p):
        with open(p, encoding="utf-8") as fh:
            fa = json.load(fh)
        m = {}
        for fr in (fa.get("by_fid") or {}).values():
            for pk in (fr.get("future_picks") or []) + (fr.get("current_picks") or []):
                if pk.get("original_fid") and pk.get("original_owner_name"):
                    m[pk["original_fid"]] = pk["original_owner_name"]
        if len(m) == len(fa.get("by_fid") or {}) and m:
            return os.path.relpath(p, REPO), m
    o = _load(data_dir, "owners.json", required=False) if data_dir else None
    if isinstance(o, dict):
        m = {f: n for f, n in o.items() if re.fullmatch(r"\d{4}", str(f)) and isinstance(n, str)}
        if m:
            return "owners.json (data dir)", m
    return None, {}


def load_data(d, season):
    """The week's MFL exports, in the shapes the MFL API serves:
    mfl_weeklyResults_YTD.json (rosters per week), mfl_players.json, mfl_futureDraftPicks.json, mfl_league.json (franchise
    names), optional clinch.json. mfl_leagueStandings.json and mfl_transactions.json may be present; no check reads them yet."""
    wr = _load(d, "mfl_weeklyResults_YTD.json")
    weeks = _aslist(((wr.get("allWeeklyResults") or {}).get("weeklyResults")) or wr.get("weeklyResults"))
    roster = {}
    for w in weeks:
        for m in _aslist(w.get("matchup")):
            for f in _aslist(m.get("franchise")):
                ids = {p for p in ("%s,%s" % (f.get("starters") or "", f.get("nonstarters") or "")).split(",") if p}
                ids |= {str(p.get("id")) for p in _aslist(f.get("player")) if p.get("id")}
                roster.setdefault(int(w["week"]), {}).setdefault(f["id"], set()).update(ids)
    players = _aslist((_load(d, "mfl_players.json").get("players") or {}).get("player"))
    fd = _load(d, "mfl_futureDraftPicks.json")
    holder = {}
    for fr in _aslist((fd.get("futureDraftPicks") or {}).get("franchise")):
        for p in _aslist(fr.get("futureDraftPick")):
            holder[(int(p["year"]), int(p["round"]), p["originalPickFor"])] = fr["id"]
    lg = _load(d, "mfl_league.json", required=False) or {}
    fnames = {f["id"]: H.unescape(f.get("name") or "") for f in _aslist(((lg.get("league") or {}).get("franchises") or {}).get("franchise"))}
    src, owners = owner_names(season, d)
    return {"roster": roster, "players": players, "holder": holder, "fnames": fnames, "owners": owners, "ownerSource": src,
            "clinch": clinch_flags(_load(d, "clinch.json", required=False))}


def player_index(players):
    """{display name: set(player ids)}. MFL names are "Last, First" (suffix after the first name: "Harrison, Marvin Jr.").
    The article writes "First Last [Jr.]". Each display form maps to every id that prints that way, so a shared name is
    visibly ambiguous rather than guessed."""
    idx = {}
    for p in players:
        if str(p.get("position", "")).startswith("TM") or ", " not in p.get("name", ""):
            continue
        last, first = p["name"].split(", ", 1)
        first = _norm(H.unescape(first))
        last = _norm(H.unescape(last))
        forms = {"%s %s" % (first, last)}
        m = re.match(r"^(.*?)\s+(Jr\.?|Sr\.?|II|III|IV|V)$", first)
        if m:
            forms |= {"%s %s %s" % (m.group(1), last, m.group(2)), "%s %s" % (m.group(1), last)}
        for f in forms:
            if len(f.split()) >= 2:
                idx.setdefault(f, set()).add(str(p["id"]))
    return idx


def _alt(names):
    return "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True))


def _sentences(text):
    return [s for s in re.split(r"(?<=[.!?])\s+(?=[A-Z\"'(])", text) if s.strip()]


def _other_week(sentence, week):
    """The sentence names a week other than the article's (then its attributions are about another week: skipped)."""
    for m in re.finditer(r"\b(?:Weeks?|Wks?\.?)\s+(\d{1,2})(?:\s*(?:[–-]|to|through|and)\s*(\d{1,2}))?", sentence):
        ws = {int(m.group(1))} | ({int(m.group(2))} if m.group(2) else set())
        if ws != {week}:
            return True
    return False


# ------------------------------------------------------------------ Tier B
SKIP_SECTIONS = {"qbbet", "hall"}    # season-long trackers whose points follow players through trades


def tier_b(doc, data, R, report):
    week = int(meta_field(doc, "week") or 0)
    season = int(meta_field(doc, "season") or 0)
    owners = data["owners"]
    if not owners:
        R.warn("attribution", "no owner names (site/rookies/franchise_assets_%s.json or owners.json): attribution, pick and history checks skipped" % season)
        return
    by_name = {}
    for f, n in owners.items():
        by_name.setdefault(_norm(n), set()).add(f)
    full = {n: next(iter(fs)) for n, fs in by_name.items() if len(fs) == 1}
    # unique first or last names ("Keith", "Gerardi"); a shared one ("Martel", "Brian", "Eric") is never resolved
    short = {}
    for n in full:
        for tok in n.split():
            short.setdefault(tok, set()).add(full[n])
    short = {t: next(iter(fs)) for t, fs in short.items() if len(fs) == 1 and t not in full}
    team_names = {_norm(n): f for f, n in data["fnames"].items() if n and list(data["fnames"].values()).count(n) == 1}
    secs = [s for s in sections(doc) if s["id"] not in SKIP_SECTIONS]
    texts = [(s["id"], _norm(vis(s["html"]))) for s in secs]
    tier_b_attribution(texts, data, week, full, R, report)
    tier_b_picks(texts, data, season, full, short, R, report)
    tier_b_history(texts, data, full, short, team_names, R, report)


def tier_b_attribution(texts, data, week, full, R, report):
    pidx = player_index(data["players"])
    roster = data["roster"].get(week)
    if not roster:
        R.warn("attribution", "no Week %d rosters in mfl_weeklyResults_YTD.json: attribution check skipped" % week)
        return
    O = r"(?P<o>%s)" % _alt(full)
    rec = {"verified": [], "skipped": [], "errors": []}
    seen = set()
    for sid, text in texts:
        present = [n for n in pidx if n in text]
        if not present:
            continue
        P = _alt(present)
        PB = r"(?<![\w'])(?P<p>%s)(?![\w'])" % P
        pats = [
            PB + r" for " + O + r"\b",                                                       # Cam Ward for Brian Cross
            PB + r" (?:was projected for [-\d.]+ and )?scored [-\d.]+ for " + O + r"\b",     # ... scored 49.7 for Brian Cutting
            PB + r", " + O + r"'s [a-z]",                                                    # Brock Purdy, Shawn Blake's quarterback
            PB + r" \([A-Z]{1,3}, " + O + r"\)",                                             # Jaxon Smith-Njigba (WR, Bear Dunn)
            PB + r" gave " + O + r"\b",                                                      # Quentin Lake gave Eric Martel 22.4
            O + r"'s " + PB,                                                                 # Shawn Blake's Chris Olave
            O + r" scored [-\d.]+, with [-\d.]+ from " + PB,                                 # Brian Cutting scored 213.9, with 49.7 from Justin Jefferson
        ]
        for sent in _sentences(text):
            hits = []
            for pat in pats:
                hits += [(m.group("p"), m.group("o")) for m in re.finditer(pat, sent)]
            # Bear Dunn started Jaxon Smith-Njigba and Jayden Daniels
            for m in re.finditer(O + r" started (?P<list>(?:%s)(?:(?:, | and |, and )(?:%s))*)" % (PB.replace("?P<p>", ""), PB.replace("?P<p>", "")), sent):
                for p in re.findall(r"(?<![\w'])(%s)(?![\w'])" % P, m.group("list")):
                    hits.append((p, m.group("o")))
            # Tommy DeVito went ... on Keith Creelman's bench: only when the sentence names exactly one player
            for m in re.finditer(r"\bon " + O + r"'s bench\b", sent):
                ps = set(re.findall(r"(?<![\w'])(%s)(?![\w'])" % P, sent[:m.start()]))
                if len(ps) == 1:
                    hits.append((ps.pop(), m.group("o")))
                elif ps:
                    rec["skipped"].append({"sentence": sent[:160], "why": "several players before 'on %s's bench'" % m.group("o")})
            for p, o in hits:
                key = (p, o, sent)
                if key in seen:
                    continue
                seen.add(key)
                item = {"player": p, "owner": o, "section": sid, "sentence": sent[:200]}
                if _other_week(sent, week):
                    rec["skipped"].append(dict(item, why="the sentence is about another week"))
                    continue
                ids = pidx.get(p, set())
                if len(ids) != 1:
                    rec["skipped"].append(dict(item, why="%d MFL players print as %s" % (len(ids), p)))
                    continue
                pid = next(iter(ids))
                fid = full[o]
                if pid in roster.get(fid, set()):
                    rec["verified"].append(dict(item, pid=pid, fid=fid))
                else:
                    on = [f for f, ids_ in roster.items() if pid in ids_]
                    who = ", ".join("%s (%s)" % (next((n for n, f2 in full.items() if f2 == f), f), f) for f in on) or "no franchise"
                    rec["errors"].append(dict(item, pid=pid, fid=fid))
                    R.err("attribution", "%s is attributed to %s, but MFL's Week %d rosters have him on %s: %r"
                          % (p, o, week, who, sent[:160]))
    report["attribution"] = rec
    if not rec["errors"]:
        R.ok("attribution", "%d player-franchise attribution(s) match MFL's Week %d rosters; %d skipped"
             % (len(rec["verified"]), week, len(rec["skipped"])))
    if not rec["verified"] and not rec["errors"]:
        R.warn("attribution", "no attribution matched the covered phrasings; nothing was verified")


def tier_b_picks(texts, data, season, full, short, R, report):
    names = dict(full)
    names.update(short)
    N = _alt(names)
    year0 = season + 1
    rec = {"verified": [], "skipped": [], "errors": []}
    pats = [   # (regex, holder group, original groups)
        (r"(?<![\w'])(?P<h>%s) (?:holds|owns|has) (?P<a>%s)'s(?: and (?P<b>%s)'s)?(?: (?P<y>20\d\d))? (?:first-round picks?|first round picks?|firsts?|1sts?)\b" % (N, N, N), "h", ("a", "b")),
        (r"(?<![\w'])(?P<a>%s)'s (?:(?P<y>20\d\d) )?(?:first-round pick|first round pick|first|1st) (?:belongs to|is held by|is owned by|held by|owned by) (?P<h>%s)\b" % (N, N), "h", ("a",)),
        (r"(?<![\w'])(?P<a>%s) owned by (?P<h>%s)\b" % (_alt(full), _alt(full)), "h", ("a",)),      # the pick table: "Matt Gerardi owned by Keith Creelman"
        (r"(?<![\w'])(?P<a>%s) own pick\b" % _alt(full), "a", ("a",)),                              # the pick table: "Derrick Whitman own pick"
    ]
    for sid, text in texts:
        for sent in _sentences(text):
            covered = []
            for pat, hg, ogs in pats:
                for m in re.finditer(pat, sent):
                    covered.append((m.start(), m.end()))
                    y = int(m.groupdict().get("y") or (re.search(r"\b(20\d\d) first", text) or [None, year0])[1])
                    hf = names[m.group(hg)]
                    for og in ogs:
                        if not m.group(og):
                            continue
                        of = names[m.group(og)]
                        item = {"holder": m.group(hg), "original": m.group(og), "year": y, "section": sid, "text": m.group(0)}
                        got = data["holder"].get((y, 1, of))
                        if got is None:
                            rec["skipped"].append(dict(item, why="no %d round-1 pick originally %s's in futureDraftPicks" % (y, m.group(og))))
                        elif got == hf:
                            rec["verified"].append(item)
                        else:
                            rec["errors"].append(item)
                            R.err("picks", "%r: MFL futureDraftPicks has %s's %d first held by %s, not %s"
                                  % (m.group(0), m.group(og), y, next((n for n, f in full.items() if f == got), got), m.group(hg)))
            for m in re.finditer(r"(?<![\w'])([A-Z][\w']+(?: [A-Z][\w']+)?) (?:holds|owns) ([A-Z][\w']+(?: [A-Z][\w']+)?)'s", sent):
                if not any(a <= m.start() < b for a, b in covered):
                    rec["skipped"].append({"text": m.group(0), "section": sid, "why": "a name is ambiguous or the pick is not named"})
    report["picks"] = rec
    if not rec["errors"]:
        R.ok("picks", "%d pick-holder statement(s) match MFL futureDraftPicks; %d skipped" % (len(rec["verified"]), len(rec["skipped"])))


HIST_RE = re.compile(r"(?i)\bmade the playoffs\b|\bSurvival Line\b|\bof (?:\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) "
                     r"(?:\w+ ){0,3}made it\b|\b(?:\d+|two|three|four|five|six|seven|eight|nine|ten)\b[^.]{0,40}\bmissed the playoffs\b")


def tier_b_history(texts, data, full, short, team_names, R, report):
    flags = data["clinch"]
    hits = []
    names = dict(full)
    names.update(short)
    names.update(team_names)
    for sid, text in texts:
        for sent in _sentences(text):
            if HIST_RE.search(sent):
                teams = {names[n] for n in re.findall(r"(?<![\w'])(%s)(?![\w'])" % _alt(names), sent)}
                hits.append((sid, sent, teams))
    report["history"] = [{"section": s, "sentence": t[:200], "teams": sorted(f)} for s, t, f in hits]
    if not flags:
        R.warn("history", "no clinch flags (clinch.json): qualification-history sentences were not checked against team status (%d found)" % len(hits))
        return
    bad = 0
    for sid, sent, teams in hits:
        for f in sorted(teams):
            c, e = flags.get(f, (False, False))
            if c or e:
                bad += 1
                who = next((n for n, g in full.items() if g == f), f)
                R.err("history", "playoff-qualification history for %s, who is %s: history only for undecided teams: %r"
                      % (who, "clinched" if c else "eliminated", sent[:160]))
    if not bad:
        R.ok("history", "%d qualification-history sentence(s); none about a clinched or eliminated team" % len(hits))


# ------------------------------------------------------------------ Tier C
def publish_norm(h):
    """The reviewed copy and the publish copy with the publish edits undone: wire-meta status/publishedAt, the title's
    "(draft)" and the dek's draft notice."""
    h = re.sub(r"(<!--wire-meta[\s\S]*?)^([ \t]*)status:[^\n]*\n(?:[ \t]*publishedAt:[^\n]*\n)?", r"\1\2status: X\n", h, count=1, flags=re.M)
    h = re.sub(r"(<title>[^<]*?) \(draft\)(</title>)", r"\1\2", h, count=1)
    return h.replace(" <b>Draft for review: not published.</b>", "")


def _vis_all(h):
    return re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"(?s)<(style|script)[^>]*>.*?</\1>|<!--.*?-->", "", h))))


def tier_c(doc, reviewed, R):
    a, b = publish_norm(reviewed), publish_norm(doc)
    if a == b:
        R.ok("publish", "the publish copy equals the reviewed copy apart from the publish edits")
    else:
        ta, tb = _vis_all(a), _vis_all(b)
        if ta == tb:
            i = next((k for k in range(min(len(a), len(b))) if a[k] != b[k]), min(len(a), len(b)))
            R.err("publish", "the publish copy differs from the reviewed copy in markup (visible text equal); first difference near: "
                             "reviewed %r / publish %r" % (a[max(0, i - 60):i + 60], b[max(0, i - 60):i + 60]))
        else:
            i = next((k for k in range(min(len(ta), len(tb))) if ta[k] != tb[k]), min(len(ta), len(tb)))
            R.err("publish", "the publish copy's text differs from the reviewed copy; first difference: reviewed ...%s... / publish ...%s..."
                  % (ta[max(0, i - 80):i + 80], tb[max(0, i - 80):i + 80]))
    st = meta_field(doc, "status")
    marks = [m for m in ("(draft)", "Draft for review") if m in doc]
    if st != "live" or not meta_field(doc, "publishedAt") or marks:
        R.err("publish", "the publish copy must be status: live with a publishedAt and no draft marker (status %s, publishedAt %r, markers %s)"
              % (st, meta_field(doc, "publishedAt"), marks))
    else:
        R.ok("publish", "status: live, publishedAt %s, no draft marker" % meta_field(doc, "publishedAt"))


# ------------------------------------------------------------------ driver
def check(doc, data_dir=None, reviewed=None, tiers="ABC"):
    """{results: [{level, check, msg}], attribution, picks, history, errors, warnings} for one article's HTML."""
    R = Results()
    report = {}
    if "A" in tiers:
        tier_a(doc, R)
    if data_dir and "B" in tiers:
        data = load_data(data_dir, meta_field(doc, "season"))
        report["ownerSource"] = data["ownerSource"]
        tier_b(doc, data, R, report)
    if reviewed is not None and "C" in tiers:
        tier_c(doc, reviewed, R)
    report["results"] = R.items
    report["errors"] = [r for r in R.items if r["level"] == "ERROR"]
    report["warnings"] = [r for r in R.items if r["level"] == "WARN"]
    return report


def render(path, rep, tiers_run):
    out = ["UPS Center edition check: %s" % path, "Tiers run: %s" % ", ".join(tiers_run)]
    if rep.get("ownerSource"):
        out.append("Owner names from: %s" % rep["ownerSource"])
    for lvl in ("ERROR", "WARN", "PASS"):
        rs = [r for r in rep["results"] if r["level"] == lvl]
        out.append("")
        out.append("%s (%d)" % (lvl, len(rs)))
        out += ["  [%s] %s" % (r["check"], r["msg"]) for r in rs]
    for k in ("attribution", "picks"):
        rec = rep.get(k)
        if rec:
            out.append("")
            out.append("%s: %d verified, %d skipped, %d wrong" % (k, len(rec["verified"]), len(rec["skipped"]), len(rec["errors"])))
            for v in rec["verified"]:
                out.append("  ok   %s" % (("%s -> %s [%s]" % (v["player"], v["owner"], v["section"])) if k == "attribution"
                                         else ("%s holds %s's %d first [%s]" % (v["holder"], v["original"], v["year"], v["section"]))))
            for v in rec["skipped"]:
                out.append("  skip %s (%s)" % (v.get("player") and "%s -> %s" % (v["player"], v["owner"]) or v.get("text") or v.get("sentence"), v["why"]))
    out.append("")
    out.append("Editorial judgment, not checked here (docs/wire/ups_center_reporting_standard.md):")
    out += ["  - " + e for e in EDITORIAL]
    return "\n".join(out)


STANDARD_FROM = "2026-12-11"   # the standard's first edition; live articles published earlier are grandfathered in CI


def ci_policy(doc):
    """(gate, why) for CI: whether Tier A errors fail the job for this article. A publish copy (status: live) is gated; a
    draft is reported only (the editor finishes Boomer and the copy before publication, which is gated); a live article
    published before the standard existed is grandfathered, so a restyle that touches it never turns CI red."""
    st, pub = meta_field(doc, "status"), meta_field(doc, "publishedAt") or ""
    if st != "live":
        return False, "status %s: reported, not gated (the publish copy is gated)" % st
    if pub and pub < STANDARD_FROM:
        return False, "published %s, before the standard (%s): grandfathered, reported only" % (pub, STANDARD_FROM)
    return True, "status live, published %s: gated" % (pub or "(no publishedAt)")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("article")
    ap.add_argument("--data", help="directory of the week's MFL exports (+ optional clinch.json, owners.json): runs Tier B")
    ap.add_argument("--reviewed", help="the reviewed copy: checks the article is it plus only the publish edits (Tier C)")
    ap.add_argument("--json", help="write the report as JSON here")
    ap.add_argument("--ci", action="store_true", help="CI mode: Tier A only, GitHub annotations, exit 1 only when ci_policy gates the article")
    a = ap.parse_args(argv)
    with open(a.article, encoding="utf-8") as fh:
        doc = fh.read()
    reviewed = None
    if a.reviewed and not a.ci:
        with open(a.reviewed, encoding="utf-8") as fh:
            reviewed = fh.read()
    data = None if a.ci else a.data
    rep = check(doc, data, reviewed)
    tiers_run = ["A"] + (["B"] if data else []) + (["C"] if reviewed is not None else [])
    print(render(a.article, rep, tiers_run))
    if a.json:
        with open(a.json, "w", encoding="utf-8") as fh:
            json.dump(rep, fh, indent=1, default=sorted)
    if a.ci:
        gate, why = ci_policy(doc)
        print("\nCI policy: %s" % why)
        for r in rep["errors"]:
            print("::%s file=%s::%s: %s" % ("error" if gate else "warning", a.article, r["check"], r["msg"].replace("\n", " ")))
        return 1 if gate and rep["errors"] else 0
    return 1 if rep["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
