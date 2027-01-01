#!/usr/bin/env python3
"""Writes scripts/lib/season_scores.json: every team's regular-season score in every finished season, 2010-2025, by franchise id. Numbers only.

  python3 scripts/build_season_scores.py <league archive .db> <MFL weeklyResults 2010 .json> <MFL leagueStandings 2010 .json>

Where each season comes from:
  2010        MFL's own weekly results (public export, read 2026-12-24). The archive and the league's saved All-Play file are wrong for Weeks 1 to 6 of
              2010: some teams carry a playoff score there. MFL's weekly scores add up to MFL's own season average for all 12 teams; the others don't.
  2012        site/standings/standings_37227_2012.json, because the archive has no Week 13
  the others  the archive's weekly results
Nothing is written unless every team has a score in every week and, from 2011, the scores add up to MFL's points in site/standings (2010: MFL's average).
"""
import json, sqlite3, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(__file__).resolve().parent / 'lib' / 'season_scores.json'
IDS = [f'{i:04d}' for i in range(1, 13)]
LEAGUE = {2010: 60671, 2011: 40832, 2012: 37227, 2013: 42721, 2014: 30590, 2015: 29015, 2016: 27191}
standings = lambda y: json.loads((ROOT / f'site/standings/standings_{LEAGUE.get(y, 74598)}_{y}.json').read_text())
listed = lambda x: x if isinstance(x, list) else [x] if x else []


def main(db_path, weekly_2010, standings_2010):
    db = sqlite3.connect(f'file:{db_path}?mode=ro', uri=True)
    first = {}
    for w in json.loads(Path(weekly_2010).read_text())['allWeeklyResults']['weeklyResults']:
        teams = listed(w.get('franchise')) + [f for m in listed(w.get('matchup')) for f in m['franchise']]
        first[int(w['week'])] = {f['id']: float(f['score']) for f in teams if f.get('score')}
    average = {f['id']: float(f['avgpf']) for f in json.loads(Path(standings_2010).read_text())['leagueStandings']['franchise']}
    out = {}
    for year in range(2010, 2026):
        weeks = 13 if year < 2021 else 14
        saved = standings(year)
        if year == 2010:
            by_week = first
        elif year == 2012:
            by_week = {int(w): v for w, v in saved['weeklyScores'].items()}
        else:
            by_week = {}
            for f, w, s in db.execute('SELECT franchise_id, week, h2h_team_score FROM weeklyresults_summary WHERE season = ?', (year,)):
                by_week.setdefault(w, {})[f] = s
        scores = {f: [round(by_week[w][f], 1) for w in range(1, weeks + 1)] for f in IDS}
        if any(not s or s <= 0 for v in scores.values() for s in v):
            sys.exit(f'{year}: a score is missing')
        points = {r['franchise_id']: r['points_for'] for r in saved['rows']}
        for f in IDS:
            total = sum(scores[f])
            if year == 2010 and abs(round(total / weeks + 1e-9, 1) - average[f]) > .051 or year > 2010 and abs(total - points[f]) > .051:
                sys.exit(f'{year} {f}: weekly scores do not add up to MFL\'s points')
        out[str(year)] = scores
    lines = ',\n'.join(f' "{y}":{{' + ',\n  '.join(f'"{f}":{json.dumps(v, separators=(",", ":"))}' for f, v in s.items()) + '}' for y, s in out.items())
    OUT.write_text('{\n' + lines + '\n}\n')
    print(f'wrote {OUT}: {len(out)} seasons')


if __name__ == '__main__':
    main(*sys.argv[1:4])
