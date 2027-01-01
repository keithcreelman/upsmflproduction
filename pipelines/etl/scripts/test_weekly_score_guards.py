#!/usr/bin/env python3
"""Offline: the loader and the playoff backfill refuse the bad data behind issue #1796. Each case breaks one thing in a clean league."""
import importlib.util, os, sqlite3, sys

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))


def load(path):
    spec = importlib.util.spec_from_file_location(os.path.basename(path)[:-3], path)
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod


L = load(os.path.join(ROOT, "scripts", "load_local_to_d1.py")); B = load(os.path.join(HERE, "backfill_playoff_weeks_allteams.py"))


def league():
    c = sqlite3.connect(":memory:")
    c.execute("CREATE TABLE weeklyresults (season, week, franchise_id, team_score, team_opt_pts, player_id, player_score, status, "
              "PRIMARY KEY (season, week, franchise_id, player_id, status))")
    c.execute("CREATE TABLE weeklyresults_summary (season, week, franchise_id, h2h_team_score)")
    for w in (1, 2, 3):
        for f in ("0001", "0002"):
            played = w < 3  # Week 3 hasn't been played: the same lineup as Week 2, every score 0
            a, b = (10.0 * w + int(f), 5.0) if played else (0, 0)
            c.executemany("INSERT INTO weeklyresults VALUES (2010,?,?,?,?,?,?,?)",
                          [(w, f, a + b, a + b, "101", a, "starter"), (w, f, a + b, a + b, "102", b, "starter")])
            c.execute("INSERT INTO weeklyresults_summary VALUES (2010,?,?,?)", (w, f, a + b))
    return c


def refuses(fn, *a):
    try:
        fn(*a)
    except SystemExit as e:
        return str(e)
    return ""


def case(name, ok):
    print(("ok   " if ok else "FAIL ") + name); return bool(ok)


def broken(*sql):
    c = league(); [c.execute(q) for q in sql]; return refuses(L.assert_weekly_scores, c)


two = broken("INSERT INTO weeklyresults VALUES (2010,1,'0001',99,99,'103',1,'starter')")
opt = broken("UPDATE weeklyresults SET team_opt_pts = 77 WHERE week=1 AND franchise_id='0001' AND player_id='102'")
same = broken("DELETE FROM weeklyresults WHERE week=1 AND franchise_id='0002'",
              "INSERT INTO weeklyresults SELECT season,1,franchise_id,team_score,team_opt_pts,player_id,player_score,status FROM weeklyresults WHERE week=2 AND franchise_id='0002'",
              "UPDATE weeklyresults_summary SET h2h_team_score=(SELECT team_score FROM weeklyresults WHERE week=2 AND franchise_id='0002' LIMIT 1) WHERE week=1 AND franchise_id='0002'")
summ = broken("UPDATE weeklyresults_summary SET h2h_team_score = 500 WHERE week=2 AND franchise_id='0001'")
ids = {2010: ("www45", "60671"), 2017: ("www48", "74598")}
src = open(os.path.join(ROOT, "scripts", "load_local_to_d1.py"), encoding="utf-8").read()
ok = [
    case("a clean league loads, unplayed week included", refuses(L.assert_weekly_scores, league()) == ""),
    case("a team-week with two scores is refused", "(2010, 1, '0001')" in two),
    case("two best-possible scores are refused", "(2010, 1, '0001')" in opt),
    case("one week saved as another is refused, and only that is reported", "(2010, '0002', 1, 2)" in same and same.count("none") == 2),
    case("a summary score that isn't the team's score is refused, and only that", "(2010, 2, '0001')" in summ and summ.count("none") == 2),
    case("the loader runs the check before it loads or counts", 0 < src.find("        assert_weekly_scores(conn)\n") < src.find("if args.dry_run:")),
    case("the right league ids pass", refuses(B.assert_league_ids, ids) == ""),
    case("league 74598 before 2017 is refused", "2010" in refuses(B.assert_league_ids, {**ids, 2010: ("www48", "74598")})),
]
print("%d of %d" % (sum(ok), len(ok))); sys.exit(0 if all(ok) else 1)
