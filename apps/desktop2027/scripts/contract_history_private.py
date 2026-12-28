#!/usr/bin/env python3
"""Makes the two private contract-history files the private build reads. Nothing here goes into the public repository but this code.

  python3 scripts/contract_history_private.py <approved package folder> <approval records folder> <private output folder> <decision register csv>

owner_book.txt          one line a player, by MFL player id: every UPS contract through the last reviewed season (src/data/contract_history.js reads it)
commissioner_review.json  what is still open, what was settled, and the calculation errors (served only by the site's server, to the commissioner)

It only reads the locked package. The package decides every value; this file only chooses what a page needs and refuses anything it can't place.
corrections.json in the output folder holds what an independent check against the original records changed. Each one names the value it replaces, and a
correction whose old value isn't there any more stops the run.
How sure a value is follows the package's own display rule, with one extra guard: a value that MFL's own field for that season contradicts is never "confirmed".
"""
import collections as C, csv, hashlib, json, pathlib, re, sqlite3, sys

PACKAGE, RECORDS, OUT, REGISTER = (pathlib.Path(a).expanduser() for a in sys.argv[1:5])
VERSION, FIRST, LAST, NEXT_YEAR = '3.2-rc9.1', 2011, 2025, '2026-03-01'
db = sqlite3.connect(f"file:{PACKAGE / 'ups_contract_history_v3.2_desktop.db'}?mode=ro", uri=True); db.row_factory = sqlite3.Row
MFL_AGREES = ('MFL record only', 'Agreement and MFL match')
NOTES, RULED = json.loads((OUT / 'ruling_notes.json').read_text()), json.loads((OUT / 'ruled_disputes.json').read_text())


def refuse(why): raise SystemExit('Contract history refused: ' + why)
def rows(q, *a): return db.execute(q, a).fetchall()
def by(table, key='contract_id', order=''):
    d = C.defaultdict(list)
    for r in rows(f'select * from {table} {order}'): d[r[key]].append(r)
    return d
def team(f): return int(f) if f not in (None, '') else None
def day(t): return int(t[:10].replace('-', ''))
def K(v):
    if v in (None, ''): return None
    v = float(v) / 1000; return int(v) if v == int(v) else round(v, 3)
def whole(v): return None if v in (None, '') else int(float(v))


terms = {(r['contract_id'], r['season']): r for r in rows('select * from contract_terms')}
weeks, events, filed, agreed = by('contract_week', order='order by season, week'), by('contract_event', order='order by earliest_et, latest_et'), by('submitted_terms'), by('agreed_terms')
final_state = {(r['contract_id'], r['season']): r for r in rows('select * from contract_season')}
clash = C.defaultdict(list)
for r in rows("select * from evidence_conflict where still_open='yes' and other_value is not null"): clash[r['contract_id'], int(r['season'])].append(r)


def sure(r, t, field, value, last=True):
    """C confirmed, R reconstructed, D disputed, U unknown."""
    if value is None: return 'U'
    word, score = ('salary', r['salary_score']) if field == 'salary' else ('years', r['years_score'])
    if word in (t['open_conflict'] or ''): return 'R' if RULED.get(t['contract_id'], {}).get(str(t['season']), {}).get(word) else 'D'
    said = K(t['mfl_salary']) if field == 'salary' else whole(t['mfl_final_season'])
    if said is not None and said != value and (last or field == 'years'): return 'R'   # before a length changed mid-season, MFL's season field shows only the later one
    whole_season = final_state[t['contract_id'], t['season']]                   # the last weeks are never surer than the package says the season is
    if last and (whole_season[word + '_terms'] not in MFL_AGREES or (whole_season[word + '_score'] or 0) < 90): return 'R'
    return 'C' if r[word + '_terms'] in MFL_AGREES and (score or 0) >= 90 else 'R'


ENTRY = {'Auction': 'a', 'Blind-Bid Pickup': 'b', 'First-Come Pickup': 'f', 'Rookie Draft': 'd', 'Tag/Expired Rookie Auction': 'x', 'Waiver Claim': 'w', 'Commissioner Load': 'c'}
EVENT = {'Trade': 'T', 'Dispersal Draft': 'D', '2019 ownership split': 'S', 'Ownership change, method not logged': 'U', 'Commissioner Move': 'M', 'Extension': 'E', 'Restructure': 'R', 'Mid-Year Multi': 'Y',
         'Preseason Pickup Multi': 'P', 'Tag': 'G', 'Tag, won by another team': 'W', 'Current-year salary change': 'C', 'Season paused (suspension)': 'X', 'Cut, later undone': 'Z'}
MOVES, CHANGES = set('TDSUM'), set('ERYPGWCX')
END = {'Cut': 'c', 'Expired, taken off the roster in spring': 'e', 'Expired or unlogged release': 'u', 'Commissioner Removal': 'm', 'Free offseason removal, date unknown': 'f', 'Released as expired with years left': 'l',
       "New owner's free cut": 'n', 'Tagged, then dropped free before the auction': 't', 'Superseded (no logged end)': 's', 'Termination with years left': 'c'}
OFF_PAGE = re.compile(r'^(?:Filing |Placed on|Activated|Promoted|Sent |Moved |Eligibility violation|Cut undone)|taxi|injured|\bIR\b', re.I)
REQUEST = {'E': 'extension', 'R': 'restructure', 'Y': 'mym', 'P': 'mym', 'G': 'tag', 'W': 'tag', 'C': None, 'X': None}
STATUS = {'Submitted': 's', 'Disputed': 'd', 'Inferred': 'i'}
seen_events = C.Counter()


def segments(cid, season):
    """The weeks he was held in one season, cut where the team, the salary or the final season changed."""
    out, t = [], terms[cid, season]; mine = [w for w in weeks[cid] if w['season'] == season]
    for w in mine:
        key = (team(w['franchise_id']), K(w['salary']), whole(w['final_season']))
        range_ = None if key[1] is not None and key[2] is not None else [K(w['salary_possible_low']), K(w['salary_possible_high']), whole(w['final_season_possible_low']), whole(w['final_season_possible_high'])]
        if out and out[-1]['key'] == key and out[-1]['r'] == range_: out[-1]['w'] = w
        else: out.append({'key': key, 'from': w['week'], 'w': w, 'r': range_})
    for i, s in enumerate(out): s['l'] = sure(s['w'], t, 'salary', s['key'][1], i == len(out) - 1) + sure(s['w'], t, 'years', s['key'][2], i == len(out) - 1 and whole(t['contract_final_season']) == s['key'][2])
    return out


def when(e):
    lo, hi = e['earliest_et'], e['latest_et']
    if (e['date_basis'] or '') == 'Season only': return int(lo[:4])
    return day(lo) if not hi or day(lo) == day(hi) else [day(lo), day(hi)]


def used(cid, kinds): return [r for r in filed[cid] if r['request'] in kinds and r['outcome'] == 'Successfully interpreted']
def asked(r): return {int(y): K(v) for y, v in json.loads(r['salaries_asked'] or '{}').items() if v is not None}


def original(l, first, final, changes):
    """The salary of each season first agreed. A season the records don't give, because it was changed before it came, is None: never the later figure."""
    cid, S = l['contract_id'], range(first, final + 1); start = next((K(w['salary']) for w in weeks[cid] if w['season'] == first), None)
    if start is None and not weeks[cid] and (cid, first) in terms: start = K(terms[cid, first]['contract_salary'])
    for r in used(cid, ('length', 'mym')):
        a = asked(r)
        if a and all(y in a for y in S) and a[first] == start: return [a[y] for y in S]
    money = [e for e in changes if e['event'] in ('Restructure', 'Current-year salary change', 'Tag', 'Tag, won by another team', 'Season paused (suspension)')]
    if any(e['earliest_et'][:4] == str(first) and e['event'] == 'Current-year salary change' for e in money) and not any(w['season'] == first for w in weeks[cid]): start = None
    out = [start]
    for y in S[1:]:
        t = terms.get((cid, y)); touched = any(e['latest_et'][:10] < f'{y + 1}-02-01' for e in money)
        out.append(K(t['contract_salary']) if t and not touched else start if l['entry_type'] == 'Rookie Draft' or changes and changes[0]['event'] == 'Mid-Year Multi' else None)
    return out


def contract(l):
    cid, first = l['contract_id'], int(l['first_season']); final = whole(l['first_final_season']); evs = events[cid]
    for e in evs: seen_events[e['event']] += 1
    changes = [e for e in evs if EVENT.get(e['event']) in CHANGES]
    if changes and changes[0]['event'] in ('Mid-Year Multi', 'Preseason Pickup Multi') and final is not None: final = min(final, whole(changes[0]['from_final_season']) or final)   # he was picked up for one year first
    c = {'k': cid.split('-', 1)[1], 'h': ENTRY[l['entry_type']], 't': team(l['first_franchise_id']), 'y': [first, final]}
    if l['price_paid'] not in (None, ''): c['p'] = K(l['price_paid'])
    if final is not None: c['o'] = original(l, first, final, changes)
    if l['length_basis'] in ('Assumed', 'Inferred'): c['b'] = 1
    if l['continues_contract_id']: c['c'] = l['continues_contract_id'].split('-', 1)[1]
    c['s'] = []
    for season in sorted({w['season'] for w in weeks[cid]}):
        t, parts = terms[cid, season], segments(cid, season); row = [season, [[p['from'], p['w']['week'], *p['key'], p['l'], *([p['r']] if p['r'] else [])] for p in parts]]
        end = final_state[cid, season]; lastp = parts[-1]
        if not lastp['r'] and (K(end['salary']), whole(end['final_season'])) != lastp['key'][1:]: refuse(f'{cid} {season}: the last week and the season disagree')
        after = whole(t['contract_final_season'])
        if after is not None and after != lastp['key'][2]: row[1].append([0, 0, lastp['key'][0], K(t['contract_salary']), after, sure(end, t, 'salary', K(t['contract_salary'])) + ('C' if whole(t['mfl_final_season']) == after else 'R')])
        other = [K(t['mfl_salary']) if t['mfl_salary'] is not None and K(t['mfl_salary']) != row[1][-1][3] else None, whole(t['mfl_final_season']) if t['mfl_final_season'] is not None and whole(t['mfl_final_season']) != row[1][-1][4] else None]
        more = []
        for x in clash[cid, season]:
            f = 's' if x['field'] == 'salary' else 'y' if x['field'] in ('years', 'final season') else None
            if f and re.fullmatch(r'\d+(\.0)?', x['other_value']): v = K(x['other_value']) if f == 's' else whole(x['other_value']); more.append([f, v]) if v not in (row[1][-1][3], row[1][-1][4], *other) and [f, v] not in more else None
        if any(v is not None for v in other) or more: row.append(other)
        if more: row.append(more)
        c['s'].append(row)
    ev = []
    for e in evs:
        code = EVENT.get(e['event'])
        if code is None:
            if e['event'] in END or e['event'] in ENTRY or OFF_PAGE.search(e['event']): continue
            refuse(f"an event this file doesn't know: {e['event']}")
        a, b = team(e['franchise_id']), team(e['other_franchise_id'])
        if code == 'M' and (a == b or b is None): continue
        if code in CHANGES and e['earliest_et'] >= NEXT_YEAR and l['end_type'] == 'Active': continue   # a running contract's changes this season come from the live record
        row = {'e': code, 'd': when(e)}
        if code in MOVES | {'W'}: row |= {'t': a, 'u': b}
        if code in CHANGES:
            row |= {'f': K(e['from_final_season']) if code == 'C' else whole(e['from_final_season']), 'y': K(e['to_final_season']) if code == 'C' else whole(e['to_final_season'])}
            who = [r for r in used(cid, (REQUEST[code],)) if (r['filed_et'] or '')[:10] == e['earliest_et'][:10]] if REQUEST[code] else []
            if code != 'W' and who and who[-1]['franchise_id']: row['t'] = team(who[-1]['franchise_id'])
            if code in 'RG' and e['amount'] is not None: row['m'] = K(e['amount'])
            if code == 'W': row['m'] = K(e['amount'])
            if code in 'ER' and who and asked(who[-1]): a_ = asked(who[-1]); row['s'] = [[y, a_[y]] for y in sorted(a_)]
            s = STATUS.get(e['execution_status']) or ('i' if e['event_status'] == 'Inferred' else None)
            if s: row['q'] = s
        ev.append({k: v for k, v in row.items() if v is not None})
    if ev: c['e'] = ev
    if l['end_type'] == 'Active':
        held = [team(f) for f in l['franchises'].split('>')]; c['n'] = [held[-1], whole(l['last_known_final_season'])]
    else:
        if l['end_type'] not in END: refuse(f"an ending this file doesn't know: {l['end_type']}")
        w = l['end_window'].split('/') if l['end_window'] else None; left = whole(l['end_years_left'])
        c['x'] = [END[l['end_type']], [day(w[0]), day(w[1])] if w else day(l['end_et']), left or 0]
    ids = sorted({i.strip() for r in agreed[cid] for i in (r['ruling_ids'] or '').split(',') if i.strip()} | {i for i in re.findall(r'DR-[A-Z0-9]+-\d+', l['settled_by'] or '') if i in NOTES} | {i for y in RULED.get(cid, {}).values() for i in y.values()})
    if ids: c['r'] = ids
    return c


FIXES = C.defaultdict(list)
for f in json.loads((OUT / 'corrections.json').read_text()): FIXES[f['id']].append(f)
def corrected(cid, c):
    for f in FIXES.pop(cid, []):
        kind, was, now = f['kind'], f['was'], f['now']; gone = lambda: refuse(f"the {kind} correction for {cid} doesn't fit the history any more")
        season = lambda y: next((s for s in c['s'] if s[0] == y), None) or gone()
        if kind == 'tag':
            if c['h'] != 'x' or 'g' in c: gone()
            c['g'] = now
        elif kind == 'step':
            e = next((e for e in c.get('e', []) if e['e'] == 'E' and e['d'] == was[0] and e.get('s') == was[1]), None) or gone(); e['s'] = now
        elif kind == 'pay':
            e = next((e for e in c.get('e', []) if [e['e'], e['d']] == was and 's' not in e), None) or gone(); e['s'] = now
        elif kind == 'early':
            e = next((e for e in c.get('e', []) if [e['e'], e['d']] == was), None) or gone(); e['e'] = now
        elif kind == 'moves':
            ev = c.get('e', [])
            for e in was: ev.remove(e) if e in ev else gone()
            c['e'] = sorted(ev + now, key=lambda e: e['d'][0] if isinstance(e['d'], list) else e['d'] * 10000 if e['d'] < 9999 else e['d'])
            if not c['e']: del c['e']
        elif kind == 'end': c['x'] = now if c.get('x') == was else gone()
        elif kind == 'start': c['z'] = now if 'z' not in c else gone()
        elif kind == 'terms': c['y'], c['o'] = now if [c['y'], c.get('o')] == was else gone()
        elif kind == 'settled':
            s = season(was[0]); q = s[1][-1]; at = 0 if was[1] == 's' else 1
            if q[5][at] != was[2] or s[3:] != [was[3]]: gone()
            q[5] = now + q[5][1] if at == 0 else q[5][0] + now; del s[2:]
        elif kind == 'first': c['o'] = now if c.get('o') == was else gone()
        elif kind == 'weeks': c['s'] = [now] if c['s'] == was else gone()
        elif kind == 'from':
            q = season(was[0])[1][0]; q[0] = now if q[0] == was[1] else gone()
        elif kind == 'sure':
            y, field, letter = was; s, at = season(y), 0 if field == 's' else 1
            for q in s[1]:
                if q[5][at] != letter: gone()
                q[5] = now[0] + q[5][1] if at == 0 else q[5][0] + now[0]
            if now[1] is not None: s.extend([[None, None], [[field, now[1]]]]) if len(s) == 2 else gone()
        else: refuse(f'a kind of correction this file doesn’t know: {kind}')
        count['corrected: ' + kind] += 1
    return c


info = dict(rows('select key, value from package_info')) if 'key' in [c[1] for c in db.execute('pragma table_info(package_info)')] else dict(zip(rows('select * from package_info')[0].keys(), rows('select * from package_info')[0]))
players, count = C.defaultdict(list), C.Counter()
for l in rows('select * from contract_lifecycle order by player_id, start_et'):
    late = int(l['first_season']) > LAST
    # put on a roster by the commissioner while the new contract system was tried out, and taken off again by the commissioner: never a player's contract
    if late and l['entry_type'] == 'Commissioner Load' and l['end_type'] == 'Commissioner Removal': count['live-season loads undone, left out'] += 1; continue
    c = corrected(l['contract_id'].lstrip('0'), contract(l))
    if late:   # his team, how he came, his moves and his end are the league's log. The terms aren't reviewed yet, so none are given
        if c['s']: refuse(f"weeks in a season that isn't reviewed: {l['contract_id']}")
        c = {k: v for k, v in c.items() if k not in ('o', 'b')} | {'y': [int(l['first_season'])]}; count['began after the reviewed seasons, ' + ('running' if 'n' in c else 'ended')] += 1
    players[l['player_id'].lstrip('0')].append(c); count['contracts'] += 1
    for s in c['s']:
        count['contract-seasons'] += 1
        for f, i in (('salary', 0), ('final season', 1)): count[f'{f} {s[1][-1][5][i]}'] += 1
rulings = sorted({i for cs in players.values() for c in cs for i in c.get('r', [])})
if set(rulings) - set(NOTES): refuse('a ruling with no owner note: ' + ', '.join(set(rulings) - set(NOTES)))
# owners get the note, never the register's own ID for it: a plain number stands in
plainly = {i: 'n' + str(n) for n, i in enumerate(rulings, 1)}
for cs in players.values():
    for c in cs:
        if 'r' in c: c['r'] = [plainly[i] for i in c['r']]
asof = '2026-12-26'
head = json.dumps({'version': VERSION, 'first': FIRST, 'last': LAST, 'asOf': asof, 'rulings': {plainly[i]: NOTES[i] for i in rulings}}, ensure_ascii=False, separators=(',', ':'))
if FIXES: refuse('corrections for contracts that are not here: ' + ', '.join(FIXES))
WHO = {l['player_id'].lstrip('0'): (l['player_name'], l['position'] or '') for l in rows('select player_id, player_name, position from contract_lifecycle')}
GIVEN = json.loads((OUT / 'names_2026.json').read_text())['names']   # the package has this year's rookies by number alone; these are MFL's own names
WHO = {i: tuple(GIVEN.pop(i)) if n == f'MFL player {i}' and i in GIVEN and i in players else (n, q) for i, (n, q) in WHO.items()}
if GIVEN or any(WHO[i][0].startswith('MFL player') for i in players): refuse('a player with no name, or a name with no player')
if any('|' in n + q or not n for n, q in WHO.values()): refuse('a player name the file can’t hold')
text = '\n'.join([head] + [f"{p}|{WHO[p][0]}|{WHO[p][1]}|{json.dumps(cs, ensure_ascii=False, separators=(',', ':'))}" for p, cs in sorted(players.items(), key=lambda z: int(z[0]))])
if len({f"{p}-{c['k']}" for p, cs in players.items() for c in cs}) != count['contracts']: refuse('a contract appears twice')
(OUT / 'owner_book.txt').write_text(text)
print('owner_book.txt', len(text.encode()), 'bytes', hashlib.sha256(text.encode()).hexdigest()); print(len(players), 'players', dict(count)); print('events not shown to owners:', {k: v for k, v in seen_events.items() if k not in EVENT and k not in END and k not in ENTRY})


# ---------- the commissioner's review file ----------
register = {r['decision_id']: r for r in csv.DictReader(REGISTER.open())}
lives = {l['contract_id']: l for l in rows('select * from contract_lifecycle')}
dollars = lambda v: 'not recorded' if v is None else f"${float(v):,.0f}"
WORDS = {'length': 'contract length', 'mym': 'Mid-Year Multi'}
SAID = {'Successfully interpreted': 'Read in full', 'Partially interpreted': 'Read in part'}
GROUPS = {'1': 'Commissioner load', '2': 'Commissioner load', '3': 'Low-confidence contract', '4': 'Records disagree', '5': 'Calculated overage', '6': 'Penalties', '7': 'Penalties', '8': 'Other', '9': 'Penalties', '10': 'Penalties', '11': 'Penalties', '12': 'Timing of a change', '13': 'Timing of a change'}
QUESTION = {'1': 'What were the length and salary while he was on the roster?', '2': 'Is there any record of his terms while he was loaded?', '5': 'What caused the difference?', '6': 'Was a penalty ever charged, or was it waived?', '7': 'Which cuts make up the MFL total?', '9': 'Was this ever charged in MFL?',
            '10': 'Was the second charge ever reversed?', '11': 'Which cuts does the team total cover?', '12': 'What day did the raise reach MFL?', '13': 'What day did the added years begin?'}


def place(s):
    """A source's own short name, without our file codes."""
    return re.sub(r'^(?:D3b?: ?)+', 'Saved workbook ', s) if s else s


def evidence(cid, seasons):
    """What the records say about these seasons, each with where it comes from. Nothing is judged here."""
    out, near = [], set(seasons)
    for r in agreed[cid]:
        if r['season'] in near:
            bits = [f"through {r['agreed_final_season']}" if r['agreed_final_season'] else None, dollars(r['agreed_salary']) if r['agreed_salary'] is not None else None]
            if any(bits): out.append(['Agreed terms', str(r['season']), ', '.join(b for b in bits if b), place(r['length_source'] or r['salary_source']), (r['length_at'] or '')[:10] or None])
    for y in sorted(near):
        t = terms.get((cid, y))
        if t and (t['mfl_salary'] is not None or t['mfl_final_season']): out.append(['MFL record', str(y), f"{dollars(t['mfl_salary'])}, through {t['mfl_final_season'] or 'not recorded'}", t['mfl_record_type'], None])
        elif t: out.append(['MFL record', str(y), 'No MFL record of the terms that season', None, None])
        if t: out.append(['Used in the history', str(y), f"{dollars(t['contract_salary'])}, through {t['contract_final_season'] or 'Unknown'}", None, None])
    for r in filed[cid]:
        if r['outcome'] == 'Duplicate' or not any(abs(int(r['season'] or 0) - y) <= 1 for y in near): continue
        a = json.loads(r['salaries_asked'] or '{}'); ask = ', '.join([f"{r['years_asked']} year{'' if str(r['years_asked']) == '1' else 's'}"] * bool(r['years_asked']) + [f"{y} {dollars(v)}" for y, v in a.items()])
        out.append(['Filing', str(r['season']), f"{WORDS.get(r['request'], r['request'])[:1].upper() + WORDS.get(r['request'], r['request'])[1:]}{': ' + ask if ask else ''}. {SAID.get(r['outcome'], r['outcome'])}{': ' + r['reason'] if r['reason'] and r['reason'] != 'Used' else ''}", place(r['source']), (r['filed_et'] or '')[:10] or None])
    for e in events[cid]:
        if OFF_PAGE.search(e['event']) and not e['event'].startswith(('Filing', 'Eligibility')): continue
        if any(f'{y}-02-15' <= e['earliest_et'][:10] <= f'{y + 1}-03-31' for y in near):
            span = e['earliest_et'][:10] + ('' if e['latest_et'][:10] == e['earliest_et'][:10] else ' to ' + e['latest_et'][:10])
            out.append(['Event', None, e['event'] + (f", through {e['to_final_season']}" if EVENT.get(e['event']) in ('E', 'Y', 'R', 'P') else ''), e['execution_evidence'] or e['date_basis'], span])
    return out[:24]


def conflicts(cid, seasons):
    return [[r['season'], r['field'], r['value_used'], r['other_value'], place(r['other_source']), r['cause'], r['note'], r['still_open'] == 'yes'] for r in rows('select * from evidence_conflict where contract_id=?', cid) if int(r['season'] or 0) in seasons]


DAY = lambda m: f"{['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][int(m[2]) - 1]} {int(m[3])}, {m[1]}"


def plain(t):
    """The register's shorthand as a sentence. The facts are the same: dates without the hour, and what 'through' and a bare grade mean."""
    t = re.sub(r'(20\d\d)-(\d\d)-(\d\d)(?: \d\d:\d\d)?', DAY, t)
    t = re.sub(r'^on (00\d\d) from (.+) to \2$', r'On the roster of \1 on \2', t); t = re.sub(r'^on (00\d\d) from ', r'On the roster of \1 from ', t)
    t = re.sub(r'^(\w{3} \d+, \d{4}) to \1\b', r'\1', t); t = re.sub(r'^through (\d{4}), (High|Medium|Low)$', r'Final season \1. \2 confidence', t)
    t = re.sub(r'^through (\d{4}); (.+)$', lambda m: f'Final season {m[1]}. Salary: ' + re.sub(r'(\d{4}) (\$[\d,]+)', r'\2 in \1', m[2]).replace(';', ','), t); t = re.sub(r'^(.*\d{4}); (\d{4}) (\$[\d,]+)$', r'\1. \3 in \2', t)
    return t[:1].upper() + t[1:]


# what only a person can say about one case (its question, its teams, the settled case beside it) is kept with the private files, never here
LINKS = json.loads((OUT / 'case_links.json').read_text())


def asked(r, n):
    if 'ask' in LINKS['cases'].get(r['item_id'], {}): return LINKS['cases'][r['item_id']]['ask']
    missing = r['what_is_missing']; field = re.search(r'which record is right: (\d{4}) (years|salary)$', missing); length = re.match(r'a later spreadsheet lists (\d) years', missing)
    if n == '3': return f"Which record is right about the {'final season' if field[2] == 'years' else 'salary'} in {field[1]}?" if field else f'Was the contract {length[1]} years? A later spreadsheet says so. No original filing or MFL record was found.' if length else refuse('an open question with no words: ' + r['item_id'])
    if n == '4': return 'Which record is right about ' + ' and '.join(re.sub(r'(\d{4}) (years|salary)', lambda m: ('the final season' if m[2] == 'years' else 'the salary') + ' in ' + m[1], x) for x in r['season_and_field_in_dispute'].split('; ')) + '?'
    return QUESTION[n]


def held_by(cid, seasons):
    f = {w['franchise_id'] for w in weeks[cid] if w['season'] in seasons}
    return sorted(team(x) for x in (f or set(lives[cid]['franchises'].split('>'))) if x)


# evidence found after the package was approved, by open item: the item stays open until the commissioner closes it
LATER = json.loads((OUT / 'later_evidence.json').read_text())
settled, by_player, items = json.loads((OUT / 'settled_cases.json').read_text()), C.defaultdict(list), []
for s in settled:
    if len(s) < 9 or s[8] != 'f':
        for name in s[4]: by_player[name].append(s)
for r in csv.DictReader((RECORDS / 'open_items_register.csv').open()):
    n = r['group'].split(' ')[0]; cid = r['contract_id'] or None; said = r['season_and_field_in_dispute'] or r['what_is_missing']
    seasons = sorted({int(y) for y in re.findall(r'\b(20[12]\d)\b(?= (?:years|salary))', said)}) or ([int(r['contract_first_season'])] if r['contract_first_season'] else [])
    if n == '13': seasons = seasons or [int(r['contract_first_season'])]
    if r['what_is_missing'] == 'modifications': seasons = sorted(y for c, y in terms if c == cid)
    t = terms.get((cid, seasons[0])) if cid and seasons and n != '3' else None      # a low-confidence contract carries its own grade, not one season's
    found = {team(x) for x in re.findall(r'\b(00(?:0[1-9]|1[0-2]))\b', r['item'] + ' ' + r['what_is_known'] + ' ' + r['what_is_missing'])}
    own = {**next((v for k, v in LINKS['items'].items() if r['item'].startswith(k)), {}), **LINKS['groups'].get(n, {}), **LINKS['cases'].get(r['item_id'], {})}
    found, seasons = set(own.get('teams', found)), own.get('seasons', seasons)
    ruled = {i for a in agreed[cid] for i in (a['ruling_ids'] or '').split(',') if i} if cid else set()
    ruled |= {i for y, f in RULED.get(cid or '', {}).items() if int(y) in seasons for i in f.values()}
    related = [s for s in by_player.get(r['item'], []) if not s[3] or not seasons or set(s[3]) & set(seasons)]
    if 'related' in own: related = [s for s in settled if s[0] in own['related']]
    for s in related: ruled |= {i for i in s[7] if not cid or i in LINKS['carry'] or len(s[4]) == 1 or i in NOTES and (i in {x for a in agreed[cid] for x in (a['ruling_ids'] or '').split(',')})}
    calc = []
    if n == '5':
        week = int(re.search(r'week (\d+)', r['item'])[1]); w = rows('select * from weekly_salary_calculation where season=? and week=? and franchise_id=?', seasons[0], week, r['item'][:4])
        calc = [['Calculation', f"{seasons[0]}, Week {week}", f"Salaries of {dollars(w[0]['salaries_high'])}", w[0]['label'], None]] if w else []
    items.append({'id': r['item_id'], 'status': 'Open', 'kind': 'contract' if r['workstream'] == 'Contract history' else 'financial', 'category': GROUPS[n], 'seasons': seasons, 'player': r['item'] if cid or by_player.get(r['item']) else None, 'title': r['item'],
                  'playerId': cid.split('-')[0].lstrip('0') if cid else None, 'contractId': cid, 'teams': held_by(cid, seasons) if cid else sorted(found), 'confidence': (t['grade'] if t and t['grade'] else lives[cid]['grade']) if cid and r['workstream'] == 'Contract history' else 'Not graded',
                  'known': plain(r['what_is_known']), 'shown': r['how_it_is_shown'], 'question': asked(r, n), 'missing': r['what_is_missing'],
                  'evidence': (evidence(cid, seasons) if cid else calc) + LATER.get(r['item_id'], []), 'conflicts': conflicts(cid, seasons) if cid else [], 'rulings': sorted(ruled), 'related': [s[0] for s in related]})
name_ids = {r['player_name']: r['player_id'].lstrip('0') for r in rows('select distinct player_name, player_id from contract_lifecycle')}
for s in settled:
    items.append({'id': s[0], 'status': 'Settled by ruling' if s[6] == 'ruling' else 'Settled from the records', 'kind': 'financial' if len(s) > 8 else 'contract', 'category': s[2], 'seasons': s[3], 'player': '; '.join(s[4]) or None, 'title': s[1], 'playerId': name_ids.get(s[4][0]) if len(s[4]) == 1 else None, 'contractId': None,
                  'teams': [], 'confidence': 'See the outcome', 'known': None, 'shown': None, 'question': None, 'missing': None, 'outcome': s[5], 'evidence': [], 'conflicts': [], 'rulings': s[7], 'related': []})
for i, r in enumerate(csv.DictReader((PACKAGE / 'settled_items.csv').open()), 1):
    cid = r['contract_id'] or None; found = re.findall(r'\b(00\d\d)\b', r['item'])
    items.append({'id': f'SI-{i:02d}', 'status': 'Settled from the records', 'kind': 'contract' if cid else 'financial', 'category': GROUPS[r['group'].split(' ')[0]], 'seasons': [int(r['season'])], 'player': r['item'] if cid else None, 'title': r['item'], 'playerId': cid.split('-')[0].lstrip('0') if cid else None, 'contractId': cid,
                  'teams': held_by(cid, [int(r['season'])]) if cid else [team(f) for f in found], 'confidence': 'See the outcome', 'known': plain(r['what_is_known']), 'shown': None, 'question': None, 'missing': r['what_is_missing'], 'outcome': r['now_settled'][:1].upper() + r['now_settled'][1:] + '.', 'evidence': [], 'conflicts': [], 'rulings': [], 'related': []})
wording = lambda t: re.sub(r'\b(\d{4,6})/(Active|Injured Reserve|Taxi)', lambda m: f"${int(m[1]):,} ({'injured reserve' if m[2].startswith('I') else m[2].lower()})", t).replace(' -> not there', ' to not on the roster').replace('not there -> ', 'not on the roster to ').replace(' -> ', ' to ')
errors = [{'id': r['error_id'], 'season': int(r['season']), 'week': int(r['week']), 'team': team(r['franchise_id']), 'wronglyOver': int(float(r['v311_wrongly_calculated_over'])), 'now': r['v32_result'], 'changed': wording(r['what_changed']), 'why': r['why'], 'fixedIn': r['fixed_in'], 'firstSix': r['among_the_six_named_dec_27'] == 'yes'}
          for r in csv.DictReader((RECORDS / 'engine_errors_overages.csv').open())]
cited = sorted({i for x in items for i in x['rulings']})
if set(cited) - set(register): refuse('a ruling that is not in the register: ' + ', '.join(set(cited) - set(register)))
open_items = [x for x in items if x['status'] == 'Open']
if (len(open_items), len(errors), len({x['id'] for x in items})) != (144, 39, len(items)): refuse(f'expected 144 open items and 39 errors, got {len(open_items)} and {len(errors)}')
review = {'version': VERSION, 'asOf': asof, 'items': items, 'errors': errors, 'errorsAre': f'Earlier versions of our own calculation put a team over the cap in {len(errors)} team-weeks by mistake. All {len(errors)} are corrected. They were never league violations.', 'rulings': {i: {'date': register[i]['ruling_date'][:10], 'about': register[i]['player_or_subject'], 'text': register[i]['ruling_text']} for i in cited}}
body = json.dumps(review, ensure_ascii=False, separators=(',', ':'))
for why, bad in (('an email address', r'[\w.+-]+@[\w-]+\.\w'), ('a phone number', r'\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b'), ('a web address', r'https?://'), ('a long code', r'\b(?=\w*\d)(?=\w*[A-Za-z])[A-Za-z0-9_]{28,}\b')):
    if m := re.search(bad, body + text): refuse(f'{why} near …{(body + text)[max(0, m.start() - 40):m.start()]}')
(OUT / 'commissioner_review.json').write_text(body)
print('commissioner_review.json', len(body.encode()), 'bytes', hashlib.sha256(body.encode()).hexdigest()); print(C.Counter((x['status'], x['kind']) for x in items), C.Counter(x['category'] for x in open_items), C.Counter(x['confidence'] for x in open_items)); print('no season', [x['id'] for x in open_items if not x['seasons']], 'no team', [x['id'] for x in open_items if not x['teams']])
