#!/usr/bin/env python3
"""Builds tests/fixtures/hindsight_history.txt: every UPS team week MFL's saved results hold, 2010 to 2026, for tests/hindsight_history.check.mjs.

    python3 apps/desktop2027/scripts/build_hindsight_history.py <2026 snapshot folder>

Reads files already public in this repository, and nothing else. No request leaves this script:
  data/db-archives/mfl_database_2026-06-05.db.gz    2010 to 2025: weekly results, positions, NFL teams, player scores
  data/mfl-snapshots/<day>/weeklyResults.json       2026 (the folder given; the committed file uses 2026-12-23)
  docs/wire/2026-wk07/build/players.json            2026 positions and NFL teams
  src/data/player_index.js                          2026 bye weeks
Writes player ids, positions, points and franchise ids. No names, no owners, no contracts.

The archive wrote 0 where MFL had no score. A player has a score only when MFL's own player scores list him that week; otherwise the points stay blank.
A team's bye is the week in which almost none of the players MFL lists with it have a score. MFL lists the team a player ended the season with, not the one he had that week.
"""
import collections
import gzip
import json
import os
import re
import sqlite3
import sys
import tempfile

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(APP))
CANCELED = {(2022, 17)}  # one game was called off that week, which looks like a bye for its two teams


def arr(x):
    return [] if x is None else x if isinstance(x, list) else [x]


def num(x):
    return '' if x is None else ('%.1f' % x).removesuffix('.0').replace('-0', '0' if x == 0 else '-0')


def archive():
    with tempfile.TemporaryDirectory() as folder:
        path = os.path.join(folder, 'archive.db')
        with gzip.open(ROOT + '/data/db-archives/mfl_database_2026-06-05.db.gz') as src, open(path, 'wb') as out:
            while chunk := src.read(1 << 22):
                out.write(chunk)
        con = sqlite3.connect('file:' + path + '?mode=ro&immutable=1', uri=True)
        info = {(s, str(i)): (p, t) for s, i, p, t in con.execute('select season, player_id, position, nfl_team from players')}
        scored = {(s, w, str(i)) for s, w, i in con.execute('select season, week, player_id from playerscores_weekly where score is not null')}
        rows = con.execute('select season, week, franchise_id, player_id, player_score, status, team_opt_pts, team_score, should_start from weeklyresults '
                           'order by season, week, franchise_id, player_id').fetchall()
        con.close()
    count = collections.Counter()
    for s, w, i in scored:
        team = info.get((s, i), (None, None))[1]
        if team and not team.startswith('FA') and (s, w) not in CANCELED:
            count[(s, team, w)] += 1
    byes = {}
    for s, team in {(s, t) for s, t, _ in count}:
        weeks = sorted((count[(s, team, w)], w) for w in range(1, 17 if s == 2010 else 18 if s < 2021 else 19) if (s, w) not in CANCELED)
        weeks = [x for x in weeks if x[1] <= 14]  # no NFL bye has been later
        assert weeks[0][0] * 2.5 < weeks[1][0], (s, team, weeks[:3])
        byes[(s, team)] = weeks[0][1]
    for s in range(2010, 2026):
        assert sum(k[0] == s for k in byes) == 32, s
    weeks = {}
    for s, w, f, i, pts, status, opt, total, pick in rows:
        pos, team = info[(s, i)]
        # a team defense has no row in the player scores, so its points stand as they are, except on its bye
        known = (s, w, i) in scored or pts != 0 or (pos == 'Def' and byes.get((s, team)) != w)
        weeks.setdefault((s, w, f), (total, opt, []))[2].append((i, pos, byes.get((s, team)), pts if known else None, status == 'starter', pick == 1))
    return weeks


def current(folder):
    source = open(APP + '/src/data/player_index.js', encoding='utf-8').read()
    byes = {t: int(w) for t, w in re.findall(r'([A-Z]{2,3}):(\d+)', re.search(r'NFL_BYES=.*', source).group(0).split('2026:', 1)[1])}
    short = {'JAC': 'JAX', 'KCC': 'KC', 'LVR': 'LV', 'GBP': 'GB', 'NEP': 'NE', 'NOS': 'NO', 'SFO': 'SF', 'TBB': 'TB'}
    info = {}

    def scan(x):
        if isinstance(x, dict):
            if x.get('id') and x.get('position'):
                info[str(x['id'])] = (x['position'], x.get('team'))
            for v in x.values():
                scan(v)
        elif isinstance(x, list):
            for v in x:
                scan(v)
    scan(json.load(open(ROOT + '/docs/wire/2026-wk07/build/players.json', encoding='utf-8')))
    weeks = {}
    for week in arr(json.load(open(folder + '/weeklyResults.json', encoding='utf-8'))['allWeeklyResults']['weeklyResults']):
        for f in [f for m in arr(week.get('matchup')) for f in arr(m['franchise'])] + arr(week.get('franchise')):
            if 'opt_pts' not in f:
                continue  # not played yet
            players = sorted(((p['id'], info[p['id']][0], byes.get(short.get(info[p['id']][1], info[p['id']][1])), float(p['score']) if p.get('score') not in (None, '') else None,
                               p['status'] == 'starter', p.get('shouldStart') == '1') for p in arr(f['player'])))
            weeks[(2026, int(week['week']), f['id'])] = (float(f['score']), float(f['opt_pts']), players)
    return weeks


weeks = {**archive(), **current(sys.argv[1])}
lines = ['# Built by scripts/build_hindsight_history.py. Do not edit by hand.',
         '# season|YEAR   then   position|id:bye week id:bye week ...   then one line a team week:',
         "# week|franchise|team score|MFL's best-lineup points|id:points ...   * started   ^ in MFL's best lineup   blank points: MFL has no score for him"]
for s in sorted({k[0] for k in weeks}):
    lines.append(f'season|{s}')
    table = collections.defaultdict(dict)
    for k, (_, _, ps) in weeks.items():
        if k[0] == s:
            for i, pos, bye, *_ in ps:
                table[pos][i] = bye
    for pos in sorted(table):
        lines.append(pos + '|' + ' '.join(f"{i}:{'' if b is None else b}" for i, b in sorted(table[pos].items())))
    for k in sorted(k for k in weeks if k[0] == s):
        total, opt, ps = weeks[k]
        lines.append(f'{k[1]}|{k[2]}|{num(total)}|{num(opt)}|' + ' '.join(f"{i}:{num(pts)}{'*' if st else ''}{'^' if pick else ''}" for i, _, _, pts, st, pick in ps))
os.makedirs(APP + '/tests/fixtures', exist_ok=True)
with open(APP + '/tests/fixtures/hindsight_history.txt', 'w', encoding='utf-8') as out:
    out.write('\n'.join(lines) + '\n')
print(len(weeks), 'team weeks')
