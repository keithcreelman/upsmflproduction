"""Build the UPS 3.0 Gate 1 (revised) prototype fixture.

Real (read-only, test league 25625, MFL export 2026-12-15): franchises, divisions, H2H schedule
(weeks 1-14), rosters, salaries, contract status/info, player names/positions/NFL teams, transactions.
Real (public, site/champions_panels.json): champions and title leaders.
SAMPLE (generated, deterministic): weekly fantasy points, projections, injuries, taxi/IR placements.
"""
import json, random, re, collections, datetime

rnd = random.Random(1739)
L = json.load(open('league.json'))['league']
R = json.load(open('rosters.json'))['rosters']['franchise']
P = {p['id']: p for p in json.load(open('players.json'))['players']['player']}
S = json.load(open('schedule.json'))['schedule']['weeklySchedule']
TX = json.load(open('transactions.json'))['transactions']['transaction']
ADP = {p['id']: int(p['rank']) for p in json.load(open('adp.json'))['adp']['player']}
CH = json.load(open('champions_panels.json'))

ME = '0008'
divs = {d['id']: d['name'].title().replace("'S", "'s") for d in L['divisions']['division']}
POSMAP = {'DE': 'DL', 'DT': 'DL', 'CB': 'DB', 'S': 'DB'}
OK = {'QB', 'RB', 'WR', 'TE', 'PK', 'PN', 'DE', 'DT', 'LB', 'CB', 'S'}

def nm(p):
    n = p['name']
    if ', ' in n:
        last, first = n.split(', ', 1)
        return f"{first} {last}"
    return n

def kv(info):
    out = {}
    for part in (info or '').split('|'):
        part = part.strip()
        m = re.match(r'(CL|TCV|AAV|GTD|Ext)\s*:?\s*(.*)', part)
        if m:
            out[m.group(1)] = m.group(2).strip()
        elif re.match(r'Y\d', part):
            out['sched'] = part
        elif part:
            out.setdefault('notes', []).append(part)
    return out

def k2n(s):
    m = re.match(r'([\d.]+)K', s or '')
    return int(float(m.group(1)) * 1000) if m else None

players = {}
def addp(pid):
    p = P.get(pid)
    if not p or p['position'] not in OK:
        return False
    players[pid] = [nm(p), p['position'], p.get('team', 'FA')]
    return True

BASE = {'QB': 21, 'RB': 13.5, 'WR': 13.5, 'TE': 9.5, 'PK': 9, 'PN': 7.5, 'DL': 8, 'LB': 10, 'DB': 8.5}
quality = {}
teams = []
for f in R:
    fid = f['id']
    plist = f['player'] if isinstance(f['player'], list) else [f['player']]
    ros = []
    for p in plist:
        if not addp(p['id']):
            continue
        c = kv(p.get('contractInfo'))
        sal = int(float(p.get('salary') or 0))
        yrs = int(p.get('contractYear') or 1)
        sched = []
        if 'sched' in c:
            for m in re.finditer(r'Y(\d)-([\d.]+)K', c['sched']):
                sched.append(int(float(m.group(2)) * 1000))
        if len(sched) >= yrs:
            fut = sched[-yrs:]
        else:
            fut = [sal] * yrs
        fut[0] = sal
        ros.append({'id': p['id'], 'st': p['status'], 'sal': sal, 'yrs': yrs, 'type': p.get('contractStatus', ''),
                    'tcv': k2n(c.get('TCV')), 'aav': c.get('AAV', ''), 'cl': int(c['CL']) if c.get('CL', '').isdigit() else None,
                    'gtd': k2n(c.get('GTD')), 'ext': c.get('Ext', ''), 'notes': c.get('notes', []), 'fut': fut})
    teams.append({'id': fid, 'ros': ros})

# Test-league rosters are partial copies: top every team up to a legal, startable 28-man active roster
# with SAMPLE players (flagged sx=1) so the prototype shows real UPS slot structure.
NEED = [('QB', ['QB'], 3), ('RB', ['RB'], 5), ('WR', ['WR'], 6), ('TE', ['TE'], 2), ('PK', ['PK'], 1), ('PN', ['PN'], 1),
        ('DL', ['DE', 'DT'], 3), ('LB', ['LB'], 3), ('DB', ['CB', 'S'], 4)]
taken = {r['id'] for t in teams for r in t['ros']}
spare = [p for p in P.values() if p['position'] in OK and p['id'] not in taken and p.get('team') not in (None, 'FA', 'FA*')]
spare.sort(key=lambda p: (ADP.get(p['id'], 999), p['id']))
def take(posset):
    for i, p in enumerate(spare):
        if p['position'] in posset and (i < 40 or rnd.random() < 0.35):
            spare.pop(i); return p
    for i, p in enumerate(spare):
        if p['position'] in posset:
            spare.pop(i); return p
for t in teams:
    act = [r for r in t['ros'] if r['st'] == 'ROSTER']
    adds = []
    for g, el, n in NEED:
        have = sum(1 for r in act + adds if P[r['id']]['position'] in el)
        for _ in range(max(0, n - have)):
            adds.append({'id': take(el)['id']})
    while len(act) + len(adds) < 28:
        adds.append({'id': take(['RB', 'WR', 'WR', 'LB', 'TE', 'CB', 'S', 'DE'])['id']})
    target = rnd.randint(262000, 297000)
    room = max(0, target - sum(r['sal'] for r in act))
    w = [rnd.uniform(0.4, 3.0) for _ in adds]
    for a, wi in zip(adds, w):
        addp(a['id'])
        sal = max(1000, int(room * wi / sum(w) / 1000) * 1000)
        yrs = rnd.choice([1, 1, 2, 2, 3])
        a.update({'st': 'ROSTER', 'sal': sal, 'yrs': yrs, 'type': rnd.choice(['Veteran', 'Veteran', 'WW', 'Rookie']), 'tcv': sal * yrs,
                  'aav': f"{sal // 1000}K", 'cl': yrs, 'gtd': None, 'ext': '', 'notes': [], 'fut': [sal] * yrs, 'sx': 1})
    t['ros'] += adds

def trim(t):
    # post-deadline active max is 30: park extra rookies on taxi first, then extra depth on IR
    act = [r for r in t['ros'] if r['st'] == 'ROSTER']
    def needed(r):
        el = next(el for g, el, n in NEED if P[r['id']]['position'] in el)
        n = next(n for g, e2, n in NEED if e2 == el)
        return sum(1 for x in act if P[x['id']]['position'] in el) <= n
    for r in sorted(act, key=lambda r: r['sal']):
        if len([x for x in t['ros'] if x['st'] == 'ROSTER']) <= 30: break
        if needed(r): continue
        taxi = sum(1 for x in t['ros'] if x['st'] == 'TAXI_SQUAD')
        r['st'] = 'TAXI_SQUAD' if r['type'].startswith('Rookie') and taxi < 10 else 'INJURED_RESERVE'
        act = [x for x in t['ros'] if x['st'] == 'ROSTER']

# quality by salary rank within position across league (sample basis)
bypos = collections.defaultdict(list)
for t in teams:
    for r in t['ros']:
        bypos[POSMAP.get(players[r['id']][1], players[r['id']][1])].append((r['sal'], r['id']))
for pos, arr in bypos.items():
    arr.sort(reverse=True)
    n = len(arr)
    for i, (s, pid) in enumerate(arr):
        quality[pid] = 1.35 - 0.95 * (i / max(1, n - 1)) + rnd.uniform(-0.12, 0.12)

# free-agent pool: ADP-ranked offense + some IDP/specialists
rostered = {r['id'] for t in teams for r in t['ros']}
fa = []
for pid in sorted(ADP, key=ADP.get):
    if pid not in rostered and addp(pid):
        fa.append(pid)
pool = [p for p in P.values() if p['position'] in OK and p['id'] not in rostered and p['id'] not in fa and p.get('team') not in (None, 'FA', 'FA*')]
rnd.shuffle(pool)
cnt = collections.Counter()
cap = {'QB': 14, 'RB': 26, 'WR': 30, 'TE': 16, 'PK': 8, 'PN': 6, 'DE': 10, 'DT': 8, 'LB': 18, 'CB': 12, 'S': 12}
for p in pool:
    if cnt[p['position']] < cap[p['position']] and addp(p['id']):
        fa.append(p['id']); cnt[p['position']] += 1
for i, pid in enumerate(fa):
    quality[pid] = (0.85 - 0.5 * (i / len(fa))) + rnd.uniform(-0.15, 0.1)

BYE = {}
for pid in players:
    BYE.setdefault(players[pid][2], rnd.choice([5, 6, 7, 8, 9, 10, 11, 12, 13, 14]))

pts = {}
for pid in players:
    pos = POSMAP.get(players[pid][1], players[pid][1])
    q = max(0.15, quality.get(pid, 0.4))
    wk = []
    for w in range(1, 15):
        if BYE[players[pid][2]] == w:
            wk.append(None); continue
        v = BASE[pos] * q * rnd.uniform(0.35, 1.65)
        if rnd.random() < 0.05: v = 0.0
        wk.append(round(v * 20) / 20)
    pts[pid] = wk
proj = {pid: round(BASE[POSMAP.get(players[pid][1], players[pid][1])] * max(0.15, quality.get(pid, .4)) * rnd.uniform(0.85, 1.1), 1) for pid in players}

# sample injuries + taxi/IR placements (team 0008 shows every roster state)
inj = {}
for pid in rnd.sample(sorted(players), 34):
    inj[pid] = rnd.choice(['Q', 'Q', 'Q', 'D', 'O', 'IR'])
for t in teams:
    cheap_rook = [r for r in t['ros'] if r['type'].startswith('Rookie') and r['sal'] <= 3000]
    for r in cheap_rook[:3 if t['id'] == ME else rnd.randint(1, 4)]:
        r['st'] = 'TAXI_SQUAD'
    act = [r for r in t['ros'] if r['st'] == 'ROSTER']
    for r in rnd.sample(act, max(0, min(len(act) - 28, 2 if t['id'] == ME else rnd.randint(0, 3)))):
        r['st'] = 'INJURED_RESERVE'; inj[r['id']] = 'IR'
    trim(t)
    for r in t['ros']:
        if r['st'] == 'INJURED_RESERVE': inj[r['id']] = 'IR'

SLOTS = [('QB', ['QB']), ('RB', ['RB']), ('RB', ['RB']), ('WR', ['WR']), ('WR', ['WR']), ('TE', ['TE']),
         ('FL', ['RB', 'WR', 'TE']), ('FL', ['RB', 'WR', 'TE']), ('SF', ['QB', 'RB', 'WR', 'TE']), ('PK', ['PK']), ('PN', ['PN']),
         ('DL', ['DE', 'DT']), ('DL', ['DE', 'DT']), ('LB', ['LB']), ('LB', ['LB']), ('DB', ['CB', 'S']), ('DB', ['CB', 'S']),
         ('DF', ['DE', 'DT', 'LB', 'CB', 'S'])]

def lineup(t, w=None):
    pool = [r for r in t['ros'] if r['st'] == 'ROSTER' and inj.get(r['id']) not in ('O', 'IR')]
    def val(r):
        if w is None: return proj[r['id']]
        v = pts[r['id']][w - 1]
        return -1 if v is None else sum(x or 0 for x in pts[r['id']][:w - 1]) / max(1, w - 1)
    pool.sort(key=val, reverse=True)
    used, out = set(), []
    for s, el in SLOTS:
        pick = next((r for r in pool if r['id'] not in used and players[r['id']][1] in el), None)
        out.append(pick['id'] if pick else None)
        if pick: used.add(pick['id'])
    return out

week = {}
for w in range(1, 15):
    week[w] = {}
    for t in teams:
        lu = lineup(t, w)
        week[w][t['id']] = round(sum((pts[p][w - 1] or 0) for p in lu if p), 2)
for t in teams:
    t['lu'] = lineup(t)

games = {}
for ws in S:
    w = int(ws['week'])
    if w > 14: continue
    ms = ws['matchup'] if isinstance(ws['matchup'], list) else [ws['matchup']]
    games[w] = [[m['franchise'][0]['id'], m['franchise'][1]['id']] for m in ms]

rec = {t['id']: {'w': 0, 'l': 0, 't': 0, 'dw': 0, 'dl': 0, 'aw': 0, 'al': 0, 'pf': 0.0, 'pa': 0.0, 'g': 0, 'hist': []} for t in teams}
fdiv = {f['id']: f.get('division') for f in L['franchises']['franchise']}
for w, gl in games.items():
    for a, b in gl:
        sa, sb = week[w][a], week[w][b]
        for x, y, sx, sy in ((a, b, sa, sb), (b, a, sb, sa)):
            r = rec[x]; r['pa'] += sy; r['g'] += 1
            res = 'W' if sx > sy else 'L' if sx < sy else 'T'
            r[{'W': 'w', 'L': 'l', 'T': 't'}[res]] += 1
            if fdiv[x] == fdiv[y]:
                r['dw' if res == 'W' else 'dl'] += res != 'T'
            r['hist'].append(res)
    for x in week[w]:
        rec[x]['pf'] += week[w][x]
        for y in week[w]:
            if x != y:
                rec[x]['aw' if week[w][x] > week[w][y] else 'al'] += 1

fr = []
for f in L['franchises']['franchise']:
    fid = f['id']
    fr.append({'id': fid, 'name': f['name'], 'div': divs[f['division']], 'abbr': re.sub(r'[^A-Za-z0-9]', '', f['name'])[:4].upper()})

tx = []
for t in TX:
    if t['type'] not in ('TRADE', 'BBID_WAIVER', 'IR', 'TAXI', 'FREE_AGENT'): continue
    e = {'ts': int(t['timestamp']), 'type': t['type'], 'f': t.get('franchise')}
    if t['type'] == 'TRADE':
        e['f2'] = t['franchise2']
        e['g1'] = [x for x in t['franchise1_gave_up'].split(',') if x and x in players]
        e['g2'] = [x for x in t['franchise2_gave_up'].split(',') if x and x in players]
        if not (e['g1'] or e['g2']): continue
    elif t['type'] == 'BBID_WAIVER':
        parts = t['transaction'].split('|')
        e['add'] = [x for x in parts[0].split(',') if x in players]
        e['bid'] = int(float(parts[1] or 0))
        e['drop'] = [x for x in (parts[2] if len(parts) > 2 else '').split(',') if x in players]
        if not e['add']: continue
    elif t['type'] == 'TAXI':
        e['up'] = [x for x in t.get('promoted', '').split(',') if x in players]
        e['down'] = [x for x in t.get('demoted', '').split(',') if x in players]
        if not (e['up'] or e['down']): continue
    elif t['type'] == 'IR':
        e['on'] = [x for x in t.get('deactivated', '').split(',') if x in players]
        e['off'] = [x for x in t.get('activated', '').split(',') if x in players]
        if not (e['on'] or e['off']): continue
    else:
        tr = t.get('transaction', '').split('|')
        e['add'] = [x for x in tr[0].split(',') if x in players]
        e['drop'] = [x for x in (tr[1] if len(tr) > 1 else '').split(',') if x in players]
    tx.append(e)
tx.sort(key=lambda e: -e['ts'])

out = {
    'meta': {'built': datetime.date.today().isoformat(), 'me': ME, 'season': 2026, 'week': 15, 'lastReg': 14,
             'cap': 300000, 'rosterMax': 30, 'taxiMax': 10, 'irMax': 15,
             'real': 'Test league 25625 (MFL export, read-only, 2026-12-15): franchises, divisions, schedule weeks 1-14, rosters, salaries, contracts, players, transactions. Champions: public UPS site data.',
             'sample': 'Points, projections, injuries, taxi/IR placements and standings derived from them are SAMPLE values for this prototype, not real 2026 results.'},
    'fr': fr, 'players': players, 'teams': [{'id': t['id'], 'ros': t['ros'], 'lu': t['lu']} for t in teams],
    'pts': pts, 'proj': proj, 'inj': inj, 'bye': {k: v for k, v in BYE.items()}, 'fa': fa,
    'week': {w: week[w] for w in week}, 'games': games, 'rec': rec, 'slots': [s for s, _ in SLOTS],
    'slotElig': {s: el for s, el in SLOTS},
    'picks': {f['id']: [[int(p['year']), int(p['round']), p['originalPickFor']] for p in (f.get('futureDraftPick') or [])] for f in json.load(open('picks.json'))['futureDraftPicks']['franchise']}, 'tx': tx[:60], 'champs': CH,
}
s = json.dumps(out, separators=(',', ':'), ensure_ascii=False)
open('data.js', 'w').write('window.UPS=' + s + ';\n')
print(len(s), len(players), len(fa), len(tx), {t['id']: sum(1 for r in t['ros'] if r['st'] == 'ROSTER') for t in teams})
me = next(t for t in teams if t['id'] == ME)
print(sum(r['sal'] for r in me['ros'] if r['st'] == 'ROSTER'), [players[p][0] if p else None for p in me['lu']])
print(sorted(((round(rec[k]['aw'] / (rec[k]['aw'] + rec[k]['al']), 3), k, rec[k]['w'], rec[k]['l']) for k in rec), reverse=True))
