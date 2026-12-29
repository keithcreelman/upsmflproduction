#!/usr/bin/env python3
"""Collects what every salary source label can be checked against. Private in, private out: nothing it reads or writes goes into the public repository but this code.

  python3 scripts/salary_evidence_private.py <history package folder> <historical evidence folder> <contract history engine folder> <site repository> <private output folder>

salary_evidence.json: for every step of every contract with salaries, the complete words of each filing and reply about it (never an excerpt), every amount a form or a log states, his winning bid,
what the season paid just before the step, what MFL's own record and contract text show, and the rulings that name the contract.
scripts/contract_history_private.py uses the words and amounts to give the credit; scripts/lib/salary_sources.mjs checks the credit on its own, from this same evidence. It decides nothing and changes no value.
"""
import collections as C, datetime as dt, glob, json, os, pathlib, re, sqlite3, sys, warnings
warnings.filterwarnings('ignore')
PACKAGE, EVIDENCE, ENGINE, REPO, OUT = (pathlib.Path(a).expanduser() for a in sys.argv[1:6])
FORMS = EVIDENCE.parent / 'ups_history_sources_2026-11-21/20_google_drive_packet/sources'
SITE = 'site/rosters/contract_submissions/contract_activity_2026.json'
def open_(p): d = sqlite3.connect(f'file:{p}?mode=ro', uri=True); d.row_factory = sqlite3.Row; return d
db, ev = open_(next(PACKAGE.glob('ups_contract_history_v*_desktop.db'))), open_(ENGINE / 'build/evidence.db')
LAST = 2025      # the last season the history reviews
def K(v):
    if v in (None, ''): return None
    v = float(v) / 1000; return int(v) if v == int(v) else round(v, 3)
def by(rows, key):
    d = C.defaultdict(list); [d[r[key]].append(dict(r)) for r in rows]; return d
steps = by(db.execute('select * from contract_step order by contract_id, step'), 'contract_id'); filed = by(db.execute('select * from submitted_terms where contract_id is not null'), 'contract_id')
terms = {(r['contract_id'], r['season']): dict(r) for r in db.execute('select * from contract_terms')}; life = {r['contract_id']: dict(r) for r in db.execute('select * from contract_lifecycle')}
texts = C.defaultdict(set)
for t in ('stamp', 'snap'):
    for r in ev.execute(f"select distinct pid, cinfo from {t} where cinfo<>''"): texts[r['pid']].add(r['cinfo'])
for r in ev.execute("select distinct pid, info from cut where info<>''"): texts[r['pid']].add(r['info'])
for r in ev.execute("select distinct pid, info from ext where info<>''"): texts[r['pid']].add(r['info'])

# ---- the forum, whole posts
posts = {(p['tid'], str(p['post_id'])): p for p in json.load(open(EVIDENCE / 'E_forum/work/posts.json'))}
def post_of(f):
    m = re.match(r'(?:Forum )?(t\d+) post (\d+)(?::[ ]?(.*))?$', f['source_ref'] or '', re.S) or re.match(r'Forum (t\d+) post (\d+)()$', f['source'] or '')
    return ((m[1], m[2]), (m[3] or '').strip()) if m and (m[1], m[2]) in posts else (None, None)
close = lambda a, b: bool(a and b) and abs((dt.date.fromisoformat(a[:10]) - dt.date.fromisoformat(b[:10])).days) <= 1      # one filing is stamped in two time zones
heads = C.defaultdict(lambda: C.defaultdict(set))      # the lines of a post that begin a player's filing, and whose
for cid, fs in filed.items():
    for f in fs:
        k, head = post_of(f)
        if k and head and f['outcome'] == 'Successfully interpreted': heads[k][cid].add(head[:38])
def words_of(cid, f):
    """The filing's whole line, and the lines under it up to the next player's; a post about one player is given whole."""
    k, head = post_of(f)
    if not k: return None
    p = posts[k]; lines = [x.strip() for x in (p['own_text'] or '').split('\n') if x.strip()]; mine = [i for i, x in enumerate(lines) if head and x.startswith(head[:38])]
    if set(heads[k]) <= {cid} or not mine: body = lines
    else:
        i = mine[0]; body = [lines[i]]
        for x in lines[i + 1:]:
            if any(x.startswith(h) for other, hs in heads[k].items() if other != cid for h in hs): break
            body.append(x)
    title = re.sub(r'\s+', ' ', p['subject'] or ''); return {'who': p['author'], 'ref': f'{k[0]} post {k[1]}', 'at': p['post_datetime_iso'][:16], 'words': ' / '.join(body) + (f' [{title}]' if title and not title.startswith('Re:') else '')}

# ---- Discord and Slack, whole messages
sys.path.insert(0, str(ENGINE / 'engine')); import messages  # noqa: E402
_, D = messages.discord(str(REPO), os.environ.get('UPS_REF', 'origin/main')); said = {m[0]: m for m in D} | {m[0]: m for m in messages.slack()}

# ---- the 2022 and 2023 contract form: the owner picked "Name|price with one year added|price with two", or "Name|his price" for a new contract
import openpyxl  # noqa: E402
norm = lambda n: re.sub(r'[^a-z]', '', re.sub(r' (jr|sr|ii|iii|iv)\.?$', '', n.lower())); forms = C.defaultdict(list)
def number(x):
    try: return float(x)
    except (TypeError, ValueError): return None
for sheet in openpyxl.load_workbook(glob.glob(str(FORMS / 'S146_*.xlsx'))[0], read_only=True, data_only=True).worksheets:
    if 'Form Responses' not in sheet.title: continue
    rows = list(sheet.iter_rows(values_only=True)); H = [str(h or '') for h in rows[0]]
    for i, r in enumerate(rows[1:], 2):
        if not str(r[0] or '').startswith('20'): continue
        pick = next((str(x) for j, x in enumerate(r[:100]) if x and '|' in str(x)), None)
        if not pick: continue
        kind = next((k for x in r[1:5] for w, k in (('Extension', 'E'), ('Restructure', 'R'), ('Mid', 'Y'), ('Auction', 'A'), ('Waiver', 'A')) if x and w in str(x)), None); name, *prices = pick.split('|')
        get = lambda rx: next((str(r[j]) for j in range(min(len(r), len(H), 100)) if r[j] not in (None, '') and re.match(rx, H[j])), None)
        years = number(get(r'(Number of Seasons|How Many Years)')); typed = [float(r[j]) for j in range(min(len(r), len(H), 100)) if re.match(r'Year \d Value', H[j]) and number(r[j])]
        forms[norm(name)].append({'ref': f'S146 {sheet.title} row {i}', 'at': str(r[0])[:16], 'kind': kind, 'years': int(years) if years else None, 'prices': [number(p) for p in prices if number(p)], 'typed': typed, 'shape': get('How would you like')})
def form_amounts(q, s, pay):
    """Which seasons of this step the form's own numbers are for. The price an extension was picked at pays the seasons it adds; typed amounts pay the seasons from this one on."""
    ys, n = sorted(pay), q['years']
    if q['typed'] and s['kind'] in ('Restructure', 'Contract loaded') and len(q['typed']) == len(ys): return dict(zip(ys, q['typed']))
    if q['typed'] and s['kind'] == 'Contract agreement' and len(q['typed']) == len(ys): return dict(zip(ys, q['typed']))
    if s['kind'] == 'Extension' and q['kind'] == 'E' and n and len(q['prices']) >= n: return {y: q['prices'][n - 1] for y in ys[-n:]}
    if s['kind'] in ('Contract agreement', 'Mid-Year Multi', 'Preseason Pickup Multi') and q['kind'] in 'AY' and not q['typed'] and n == len(ys) and q['prices'] and (q['shape'] or 'Evenly') == 'Evenly': return {y: q['prices'][0] for y in ys}
    return {}

# ---- what owners sent through this site in 2026: the contract text says every year
site = C.defaultdict(list)
for q in next(v for v in json.load(open(REPO / SITE)).values() if isinstance(v, list)):
    y0 = int(q['season']); pay = {y0 + int(n) - 1: float(v) * 1000 for n, v in re.findall(r'Y(\d)-([\d.]+)K', q.get('contract_info') or '')}
    if pay: site[str(q['player_id'])].append({'ref': 'site ' + q['submission_id'], 'at': q['submitted_at_utc'][:16], 'amounts': pay})

READ = json.loads((OUT / 'salary_readings.json').read_text()) if (OUT / 'salary_readings.json').exists() else {'read': {}, 'not_said': {}}      # each read by eye: which seasons a post states, and whether the team or the commissioner wrote it
def reading(q, own):
    row = next((o for o in own if o['ref'] == q['ref'] and 'amounts' in o), None)      # a log row whose years are off by one
    if row: return {'ref': q['ref'], 'at': row['at'], 'words': 'The log has ' + ', '.join(f'{y}: {v}' for y, v in sorted(row['amounts'].items())), 'by': q['by'], 'read': {int(y): v for y, v in q['states'].items()}}
    m = re.fullmatch(r'(t\d+) post (\d+)', q['ref'])
    if m: p = posts[m[1], m[2]]; who, at, words = p['author'], p['post_datetime_iso'][:16], re.sub(r'\s*\n\s*', ' / ', p['own_text'] or '') + (f" [{p['subject']}]" if not (p['subject'] or '').startswith('Re:') else '')
    else: x = said[q['ref']]; who, at, words = x[3], x[1][:16], re.sub(r'\s+', ' ', x[5])[:1500]
    return {'who': who, 'ref': q['ref'], 'at': at, 'words': words, 'by': q['by'], 'read': {int(y): v for y, v in q['states'].items()}}
ELSEWHERE = json.loads((OUT / 'mfl_amounts_elsewhere.json').read_text())      # MFL has these few outside its season record; each checked by hand
out = {}
for cid, S in steps.items():
    who = cid.split('-')[0]; before = {}
    for s in S:
        pay = {int(y): v for y, v in json.loads(s['salaries'] or '{}').items()}
        if not pay: continue
        day, own, seen = (s['filed_et'] or s['at_et'] or '')[:10], [], set()
        for f in filed[cid]:
            at = f['filed_et'] or ''; undated = at.endswith('00:00:00') and f['source'].startswith('contract log') and at[:4] in (day[:4], str(min(pay)))
            if f['outcome'] in ('Rejected', 'Not a contractual declaration') or not (day and at[:10] == day or (undated or close(at, day) or f['source'] == s['source'] and at[:4] == day[:4]) and (f['request'] or '') in {'Contract agreement': ('length',), 'Extension': ('extension',), 'Restructure': ('restructure',), 'Mid-Year Multi': ('mym',), 'Preseason Pickup Multi': ('length', 'mym'), 'Contract loaded': ('extension', 'length', 'restructure')}.get(s['kind'], ())): continue
            am = {int(y): K(v) for y, v in json.loads(f['salaries_asked'] or '{}').items() if v is not None}
            if am: own.append({'ref': f"{f['source']} {f['source_ref']}", 'at': at[:16], 'amounts': am})
            w = words_of(cid, f) or ({'ref': f['source_ref'], 'at': at[:16], 'who': said[f['source_ref']][3], 'words': re.sub(r'\s+', ' ', said[f['source_ref']][5])[:1500]} if f['source_ref'] in said else None)
            if w and w['ref'] not in seen: seen.add(w['ref']); own.append(w)
        for q in forms.get(norm(' '.join(reversed([x.strip() for x in (life[cid]['player_name'] or '').split(',')]))), []):
            if close(q['at'], day):
                am = {y: K(v) for y, v in form_amounts(q, s, pay).items()}
                if am: own.append({'ref': q['ref'], 'at': q['at'], 'amounts': am})
        for q in site.get(who, []):
            if day == (dt.datetime.fromisoformat(q['at']) - dt.timedelta(hours=4)).strftime('%Y-%m-%d'): own.append({'ref': q['ref'], 'at': q['at'], 'amounts': {y: K(v) for y, v in q['amounts'].items() if y in pay}})
        read = [reading(q, own) for q in READ['read'].get(f"{cid} {s['step']}", [])]; own = [o for o in own if o['ref'] not in {q['ref'] for q in read}] + read
        price = life[cid]['price_paid']
        out[f"{cid} {s['step']}"] = {'kind': s['kind'], 'pay': {y: K(v) for y, v in pay.items()}, 'own': own, 'due': {y: before[y] for y in pay if y in before}, 'bid': K(price) if life[cid]['entry_type'] in ('Auction', 'Blind-Bid Pickup', 'Tag/Expired Rookie Auction') else None,
            'mfl': {y: K(terms[cid, y]['mfl_salary']) for y in pay if (cid, y) in terms and terms[cid, y]['mfl_salary'] is not None} | {y: ELSEWHERE[f'{cid} {y}']['salary'] for y in pay if f'{cid} {y}' in ELSEWHERE and not ((cid, y) in terms and terms[cid, y]['mfl_salary'] is not None)}, 'now': {y: K(terms[cid, y]['contract_salary']) for y in pay if (cid, y) in terms and y > LAST}, 'agreed': {y: [K(t['agreed_salary']), t['agreed_salary_status'], t['agreed_salary_source']] for y in pay for t in [terms.get((cid, y)) or {}] if t.get('agreed_salary') is not None},
            'text': sorted({v for y, v in ((y, K(v)) for y, v in pay.items()) if v is not None and any(re.search(r'(?<![\d.])' + re.escape(str(v)) + r'(?![\d.])', t) or f'{int(v * 1000):,}' in t for t in texts[who])}), 'from': json.loads(s['salaries_from'] or '{}'), 'day': day, 'first': int(life[cid]['first_season']), 'team': s['by_franchise'], 'filing': any((f['filed_et'] or '')[:10] == day and f['outcome'] == 'Successfully interpreted' for f in filed[cid]) if day else False} | ({'not_said': READ['not_said'][f"{cid} {s['step']}"]} if f"{cid} {s['step']}" in READ['not_said'] else {})
        before |= {y: K(v) for y, v in pay.items() if v is not None}
(OUT / 'salary_evidence.json').write_text(json.dumps(out, ensure_ascii=False, sort_keys=True, separators=(',', ':')))
n = C.Counter('amounts' if any('amounts' in o for o in e['own']) else 'words' if e['own'] else 'none' for e in out.values()); print(len(out), 'steps with salaries;', 'what is on file for them:', dict(n))
