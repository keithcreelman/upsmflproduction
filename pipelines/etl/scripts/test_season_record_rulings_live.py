"""Draft check: the 2012/0003 and 2018/0002 season-record rulings reach every live data path
(Keith 2026-12-06, #1329 decisions 6 and 7b). Offline: committed files only; touches no database.

  node scripts/safe_tests/run.mjs --only test_season_record_rulings_live
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from owner_attribution import OwnerAttribution  # noqa: E402
import rebuild_franchise_career_stats as rb  # noqa: E402

KB, JT, KL, AJ = "Kevin Bousquet", "AJ & Rico Balderelli", "Kris Lake", "AJ Balderelli"
n = 0


def check(cond, msg):
    global n
    assert cond, msg
    n += 1


def load(p):
    return json.loads((ROOT / p).read_text())


SEASONS = load("tests/fixtures/owner_attribution_2026_12_05.json")["rows"]
season_owners = {(r["season"], r["fid"]): r["franchises_owner"] for r in SEASONS}
oa = OwnerAttribution(season_owners)
RULED = {(2012, "0003"): KB, (2018, "0002"): JT}
for k, v in RULED.items():
    check(oa.season_record_owner(*k) == v, f"config rules {k} -> {v}")


def expected(season, fid):
    """Source-table owner, except where a Keith ruling moves the season record."""
    return RULED.get((season, fid)) or season_owners.get((season, fid))


# ---- static data files ----------------------------------------------------------------
ap = load("site/standings/allplay_history.json")["seasons"]
for s, body in ap.items():
    for fid, t in body["franchises"].items():
        if (int(s), fid) in season_owners:
            check(t["owner"] == expected(int(s), fid), f"allplay_history {s}/{fid}: {t['owner']!r}")
for name, p in (("h2h_history", "site/standings/h2h_history.json"),):
    for s, m in load(p)["owners"].items():
        for fid, o in m.items():
            if (int(s), fid) in season_owners:
                check(o == expected(int(s), fid), f"{name} {s}/{fid}: {o!r}")
check(ap["2012"]["franchises"]["0003"]["owner"] == KB and ap["2018"]["franchises"]["0002"]["owner"] == JT, "allplay_history carries both rulings")
check(load("site/standings/h2h_history.json")["owners"]["2013"]["0003"] == KL, "2013 stays Kris Lake")
FH = load("pipelines/etl/inputs/valuation/franchise_history_2010_2025.json")["owners"]
check(FH["2012"]["0003"] == KL and FH["2018"]["0002"] == AJ, "sealed valuation input franchise_history is deliberately NOT edited here (resealing it is a valuation-workstream step)")
check(load("site/standings/h2h_history.json")["owners"]["2019"]["0002"] == AJ, "2019 stays AJ Balderelli")

cp = load("site/champions_panels.json")["title_leaders"]
check(not [t for t in cp if t["franchise"] == KL and "2012" in t["years"]], "Kris Lake holds no 2012 title")
check([t["years"] for t in cp if t["franchise"] == KB] == ["2012"] and [t["titles"] for t in cp if t["franchise"] == KB] == [1], "Kevin Bousquet holds the 2012 title")
check(sum(t["titles"] for t in cp) == 15, f"title total unchanged by the move, got {sum(t['titles'] for t in cp)}")

# ---- the hand-applied SQL (never applied by this test) ------------------------------------
sql = (ROOT / "worker/migrations/manual/2026-12-06_season_record_rulings_2012_2018.sql").read_text()
body = "\n".join(ln for ln in sql.splitlines() if not ln.lstrip().startswith("--"))
stmts = [s.strip() for s in body.split(";") if s.strip()]
check(len(stmts) == 16, f"16 guarded UPDATEs, got {len(stmts)}")
TABLES = {"src_franchises", "src_standings", "src_schedule", "src_weekly_franchise_summary"}
for st in stmts:
    m = re.match(r"UPDATE (\w+)\s+SET (\w+)\s*=\s*'([^']+)' WHERE (.+)$", st, re.S)
    check(m is not None, f"only UPDATE ... SET col = 'name' WHERE ...: {st[:60]}")
    table, col, new, where = m.groups()
    check(table in TABLES, f"{table} is an expected table")
    check(not re.search(r"\b(DELETE|DROP|INSERT|ALTER|REPLACE)\b", st, re.I), "no destructive verbs")
    season = int(re.search(r"season = (\d{4})", where).group(1))
    fid = "0003" if season == 2012 else "0002"
    check(RULED[(season, fid)] == new, f"{table}.{col} -> {new} matches the ruling for {season}/{fid}")
    old = KL if season == 2012 else AJ
    check(f"{col} = '{old}'" in where and f"'{fid}'" in where, f"guarded by the old name and the franchise: {st[:80]}")
check("NOT APPLIED" in sql and "NEVER" in sql and "hand-apply" in sql.lower(), "file says it is not applied, hand-apply only, and never via the numbered tracker")

# ---- the career-stats rebuilder applies the rulings ---------------------------------------
mfl = {2011: {"0003": "Jon Jacques", "0002": "Jeff LaChapelle"}, 2012: {"0003": KL, "0002": "Derrick Whitman"},
       2013: {"0003": KL}, 2018: {"0002": AJ}, 2019: {"0002": AJ}}
eff, _ = rb.build_effective_ownership(mfl, {}, season_rulings=rb.load_season_record_rulings())
check(eff[("0003", 2012)] == KB and eff[("0002", 2018)] == JT, "rebuilder: the rulings win over MFL's end-of-season owner")
check(eff[("0003", 2013)] == KL and eff[("0002", 2019)] == AJ and eff[("0003", 2011)] == "Jon Jacques", "rebuilder: neighbouring seasons unchanged")
eff0, _ = rb.build_effective_ownership(mfl, {}, season_rulings={})
check(eff0[("0003", 2012)] == KL and eff0[("0002", 2018)] == AJ, "rebuilder: with no rulings MFL's owner stands (control)")
eff2, _ = rb.build_effective_ownership({2012: {"0004": "X"}}, {}, season_rulings=rb.load_season_record_rulings())
check(("0003", 2012) not in eff2, "rebuilder: a ruling never invents a franchise MFL did not have that season")

# ---- canon records the rulings --------------------------------------------------------------
canon = (ROOT / "docs/league_context_v1.md").read_text()
check("**2012 F0003 (Keith 2026-12-06" in canon and "**Kevin Bousquet**" in canon, "canon §D.2 records the 2012 season record")
check("**2018 F0002 (Keith 2026-12-06" in canon and JT in canon, "canon §D.2 records the 2018 joint season record")
print(f"test_season_record_rulings_live: {n} checks passed")
