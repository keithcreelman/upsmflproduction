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
SHEET = re.compile(r'(?:contract log: (?!discord_contract_activity)|Slack: |D3b?: (?!.*Form_Responses))')      # the commissioner's log sheets, and the Slack bot that repeated them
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
near = lambda a, b, n: bool(a and b) and abs((dt.date.fromisoformat(a[:10]) - dt.date.fromisoformat(b[:10])).days) <= n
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
def refuse(m): raise SystemExit('REFUSED: ' + m)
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
        years = number(get(r'(Number of Seasons|How Many Years)')); typed = [float(r[j]) for j in range(min(len(r), len(H), 100)) if re.match(r'Year \d Value', H[j]) and number(r[j])]; half = len(typed) // 2
        if half and typed[:half] == typed[half:] and len(set(typed)) and len(typed) == 4: typed = typed[:half]      # typed in two places
        forms['joshhinesallen' if (sheet.title, i) == ('Form Responses 5', 74) else norm(name)].append({'ref': f'S146 {sheet.title} row {i}', 'at': str(r[0])[:16], 'kind': kind, 'years': int(years) if years else None, 'prices': [number(p) for p in prices if number(p)], 'typed': typed, 'shape': get('How would you like')})
def form_amounts(q, s, pay):
    """Which seasons of this step the form's own numbers are for. The price an extension was picked at pays the seasons it adds; typed amounts pay the seasons from this one on."""
    ys, n = sorted(pay), q['years']
    if q['typed'] and s['kind'] in ('Restructure', 'Contract loaded') and len(q['typed']) == len(ys): return dict(zip(ys, q['typed']))
    if q['typed'] and s['kind'] == 'Contract agreement' and len(q['typed']) == len(ys): return dict(zip(ys, q['typed']))
    if s['kind'] == 'Extension' and q['kind'] == 'E' and n and len(q['prices']) >= n: return {y: q['prices'][n - 1] for y in ys[-n:]}
    if s['kind'] in ('Contract agreement', 'Mid-Year Multi', 'Preseason Pickup Multi') and q['kind'] in 'AY' and not q['typed'] and n == len(ys) and q['prices'] and (q['shape'] or 'Evenly') == 'Evenly': return {y: q['prices'][0] for y in ys}
    return {}

# ---- the 2018 to 2022 contract forms, one row for each answer. The commissioner's log sheets worked the raises and splits out from these rows, so a sheet's amount is a calculation and never the team's word
def cell(x):
    """A form's number. A few salaries were saved as dates: 1941-01-24 is day 15,000."""
    m = re.match(r'(\d{4}-\d\d-\d\d)', str(x or '')); return float((dt.date.fromisoformat(m[1]) - dt.date(1899, 12, 30)).days) if m else number(x)
def when(x):
    n = number(x); return (dt.datetime(1899, 12, 30) + dt.timedelta(days=n)).isoformat(' ')[:16] if n and 42000 < n < 47000 else str(x or '')[:16]
WHAT = (('Extension', 'E'), ('Restructure', 'R'), ('Mid-Season', 'Y'), ('Free Agent Auction', 'A'), ('Pre-Season WW', 'A'), ('Expired Rookie', 'A'), ('Tag', 'T')); asked = C.defaultdict(list); shaped = lambda t: 'load' if re.search('Loaded|Restructure', str(t or '')) else 'even'
TYPED = {'sdiggs': 'stefondiggs', 'philliprivers': 'philiprivers', 'bentley': 'jawhaunbentley', 'raekwonmcmillian': 'raekwonmcmillan', 'jaylenramsey': 'jalenramsey', 'jakeelliot': 'jakeelliott', 'zackertz': 'zachertz', 'hassonreddick': 'haasonreddick', 'brady': 'tombrady', 'godwin': 'chrisgodwin', 'dariusleonard': 'shaquilleleonard', 'scottmiller': 'scottymiller', 'robbyanderson': 'robbiechosen'}      # as the forms have them
def ask(name, row): n = norm(re.sub(r'^(.*?), (.*)$', r'\2 \1', name.replace('_', '-'))); asked[TYPED.get(n, n)].append(row)
def sheet_rows(f, title): return enumerate((list(r) + [None] * 50 for r in openpyxl.load_workbook(glob.glob(str(FORMS / (f + '_*.xlsx')))[0], read_only=True, data_only=True)[title].iter_rows(values_only=True)), 1)
for i, r in sheet_rows('S220', 'Form Responses 1'):      # 2018 and the summer of 2019: the team typed the price or the current salary itself
    kind = next((k for w, k in WHAT if w in str(r[2] or '')), None)
    if i > 1 and kind and r[0]:
        name, years, shape = {'A': (r[3], r[4], r[5]), 'Y': (r[6], r[7], r[8]), 'E': (r[10], r[11], r[12]), 'R': (None, None, None)}[kind]
        if name: ask(re.sub(r'^(\S+) (.*)$', r'\1 \2', str(name)), {'ref': f'S220 row {i}', 'at': when(r[0]), 'kind': kind, 'years': int(number(years) or 0), 'shape': shaped(shape), 'salary': next((v for v in ((number(r[22]), number(r[23])) if kind != 'E' else (number(r[24]), number(r[23]))) if v), None), 'typed': []})
for f in ('S049', 'S048', 'S055', 'S056'):      # 2019 to 2022: the team picked "Name TEAM POS - salary"
    for i, r in sheet_rows(f, 'Form Responses 1'):
        j = next((j for j in range(5, 28, 2) if len(r) > j and re.search(r' - [\d,.]+$', str(r[j] or ''))), None)
        kind = next((k for w, k in WHAT if j and w in str(r[j + 1] or '')), None)
        if i == 1 or not (j or r[0]): continue
        if not kind: refuse(f'{f} row {i}: a kind of contract this doesn\'t know')
        m = re.match(r'(.*?) [A-Z]{2,3}\*? [A-Za-z]{1,3}(?: \(R\))? - ([\d,.]+)$', str(r[j])) or refuse(f'{f} row {i}: a player this can\'t read')
        ask(m[1], {'ref': f'{f} row {i}', 'at': when(r[0]), 'kind': kind, 'years': int(number(r[31] if kind in 'ER' else r[29]) or 0), 'shape': shaped(r[32] if kind in 'ER' else r[30]), 'salary': number(m[2].replace(',', '')), 'typed': [v for g in ((35, 36, 37), (38, 39, 40), (41, 42)) for c in g if (v := cell(r[c]))]})
in_term = lambda c, t: (c['start_et'] or '')[:10] <= t[:10] <= (c['end_et'] or '9999')[:10]
FITS = {'Contract agreement': 'A', 'Mid-Year Multi': 'YA', 'Preseason Pickup Multi': 'AYE', 'Extension': 'ER', 'Restructure': 'ER', 'Contract loaded': 'AER', 'Tag': 'G'}
def asked_amounts(q, s, pay, loaded_after):
    """What the row itself states: a flat contract's price in every year, each amount typed for a loaded one, and the salary he had when he was extended. Never the raise, which the row doesn't give."""
    ys, T = sorted(pay), q['typed']; typed = {} if not T else dict(zip(ys, T)) if len(T) == len(ys) else dict(zip(ys[-len(T):], T)) if q['kind'] == 'E' and len(T) == q['years'] < len(ys) else {}
    if s['kind'] in ('Restructure', 'Contract loaded'): return typed
    if s['kind'] == 'Extension': return ({ys[0]: q['salary']} if q['kind'] == 'E' and q['salary'] and ys[0] == int(q['at'][:4]) else {}) | ({} if loaded_after else typed)
    if q['kind'] in 'AY' and not T and q['shape'] == 'even' and q['years']: return {y: q['salary'] for y in ys[:q['years']]}
    return typed

# ---- the commissioner's log sheets themselves, one row for each player: what the workbook worked out from the form
LOGS = [('S049', 2019), ('S048', 2020), ('S055', 2021), ('S056', 2022), ('CA', 2020), ('CA', 2021), ('CA', 2022)]; logged = C.defaultdict(list)
for code, year in LOGS:
    f = glob.glob(str(FORMS / (code + '_*.xlsx')))[0] if code != 'CA' else sorted(glob.glob(str(FORMS.parents[1] / f'04_contracts/contract_activity/{year}_Contract_Activity.xls*')))[0]      # .xlsm, the fuller copy, sorts first
    for sheet in openpyxl.load_workbook(f, read_only=True, data_only=True).worksheets:
        t = sheet.title; kind = 'G' if re.search('(?i)tagged', t) else 'E' if re.search('Extension', t) else 'R' if re.search('(?i)restructure', t) else 'Y' if re.search('MYM|Mid_Year', t) else 'A' if re.search('Auction[ _](Contracts|Expired)', t) else None
        if not kind: continue
        H = None
        for i, r in enumerate(sheet.iter_rows(values_only=True), 1):
            r = list(r)[:14]
            if H is None:
                if 'Player' in r: H = [re.sub(r'\.0$', '', str(h or '')) for h in r]
                continue
            name = re.match(r"([^,]+, [^-]+?) (?:[A-Z]{2,3}\*?)(?: [A-Za-z]{1,3})?(?: \(R\))?(?: - [\d,.]+)?$", str(r[H.index('Player')] or '').strip())
            if not name: continue
            pays = [v for j, h in enumerate(H) if (re.fullmatch(r'20\d\d|Year\d', h) or kind == 'G' and 'opening bid' in h.lower() or code == 'CA' and year == 2020 and re.match(r'Year \d Contract', h)) and (v := number(r[j]))]
            at = next((when(r[j]) for j, h in enumerate(H) if h.lower() == 'timestamp' and r[j]), '')
            if pays: n = norm(re.sub(r'^(.*?), (.*)$', r'\2 \1', name[1])); logged[TYPED.get(n, n)].append({'ref': f'{code}{year if code == "CA" else ""} {t} row {i}', 'at': at, 'kind': kind, 'year': year, 'pays': pays})
def logged_amounts(q, ys):
    """The row's amounts, set against the step's seasons from the last one back. A row gives the salary he was on, the years added and the raised salary for each; for a contract that had just run out, the first of those belongs to the season before."""
    n = min(len(ys), len(q['pays'])); return dict(zip(ys[-n:], q['pays'][-n:]))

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
REFILED = {'S146 Form Responses 2 row 7': '14836-202006011952-DRF 2'}      # the same extension, sent again three weeks later on the new form
out = {}
for cid, S in steps.items():
    who = cid.split('-')[0]; before = {}
    for s in S:
        pay = {int(y): v for y, v in json.loads(s['salaries'] or '{}').items()}
        if not pay: continue
        day, own, seen, sheet = (s['filed_et'] or s['at_et'] or '')[:10], [], set(), []
        for f in filed[cid]:
            at = f['filed_et'] or ''; undated = at.endswith('00:00:00') and f['source'].startswith('contract log') and at[:4] in (day[:4], str(min(pay)))
            if f['outcome'] in ('Rejected', 'Not a contractual declaration') or not (day and at[:10] == day or (undated or close(at, day) or f['source'] == s['source'] and at[:4] == day[:4]) and (f['request'] or '') in {'Contract agreement': ('length',), 'Extension': ('extension',), 'Restructure': ('restructure',), 'Mid-Year Multi': ('mym',), 'Preseason Pickup Multi': ('length', 'mym'), 'Contract loaded': ('extension', 'length', 'restructure')}.get(s['kind'], ())): continue
            am = {int(y): K(v) for y, v in json.loads(f['salaries_asked'] or '{}').items() if v is not None}
            if am: (sheet if SHEET.match(f['source']) else own).append({'ref': f"{f['source']} {f['source_ref']}", 'at': at[:16], 'amounts': am})
            w = words_of(cid, f) or ({'ref': f['source_ref'], 'at': at[:16], 'who': said[f['source_ref']][3], 'words': re.sub(r'\s+', ' ', said[f['source_ref']][5])[:1500]} if f['source_ref'] in said else None)
            if w and w['ref'] not in seen: seen.add(w['ref']); own.append(w)
        for q in forms.get(norm(' '.join(reversed([x.strip() for x in (life[cid]['player_name'] or '').split(',')]))), []):
            if near(q['at'], day, 3) or REFILED.get(q['ref']) == f"{cid} {s['step']}":
                am = {y: K(v) for y, v in form_amounts(q, s, pay).items()}
                if am: own.append({'ref': q['ref'], 'at': q['at'], 'amounts': am})
        full = norm(' '.join(reversed([x.strip() for x in (life[cid]['player_name'] or '').split(',')]))); vague = any(o['at'].endswith('00:00') for o in sheet)      # a sheet that gives no time holds the season's first day
        after = any(x['step'] > s['step'] and x['kind'] in ('Restructure', 'Contract loaded') and (x['filed_et'] or x['at_et'] or '')[:10] == day for x in S)
        for q in asked.get(full, []):
            if q['kind'] in FITS.get(s['kind'], '') and (near(q['at'], day, 3) or vague and near(q['at'], day, 330) and q['at'][:4] == str(min(pay)) and in_term(life[cid], q['at'])):
                own.append({'ref': q['ref'], 'at': q['at'], 'amounts': {y: K(v) for y, v in asked_amounts(q, s, pay, after).items() if v}})
        for q in logged.get(full, []):
            if q['kind'] in FITS.get(s['kind'], '') and (near(q['at'], day, 3) if q['at'] else day[:4] == str(q['year'])): sheet.append({'ref': q['ref'], 'at': q['at'], 'amounts': {y: K(v) for y, v in logged_amounts(q, sorted(pay)).items()}})
        sheet += [{'ref': q['ref'], 'at': '', 'amounts': {y: v for y, v in q['states'].items()}} for q in READ.get('logged', {}).get(f"{cid} {s['step']}", [])]      # found by eye
        for q in site.get(who, []):
            if day == (dt.datetime.fromisoformat(q['at']) - dt.timedelta(hours=4)).strftime('%Y-%m-%d'): own.append({'ref': q['ref'], 'at': q['at'], 'amounts': {y: K(v) for y, v in q['amounts'].items() if y in pay}})
        read = [reading(q, own) for q in READ['read'].get(f"{cid} {s['step']}", [])]; own = [o for o in own if o['ref'] not in {q['ref'] for q in read}] + read
        price = life[cid]['price_paid']
        out[f"{cid} {s['step']}"] = {'kind': s['kind'], 'pay': {y: K(v) for y, v in pay.items()}, 'own': own, 'sheet': sheet, 'due': {y: before[y] for y in pay if y in before}, 'bid': K(price) if life[cid]['entry_type'] in ('Auction', 'Blind-Bid Pickup', 'Tag/Expired Rookie Auction') else None,
            'mfl': {y: K(terms[cid, y]['mfl_salary']) for y in pay if (cid, y) in terms and terms[cid, y]['mfl_salary'] is not None} | {y: ELSEWHERE[f'{cid} {y}']['salary'] for y in pay if f'{cid} {y}' in ELSEWHERE and not ((cid, y) in terms and terms[cid, y]['mfl_salary'] is not None)}, 'now': {y: K(terms[cid, y]['contract_salary']) for y in pay if (cid, y) in terms and y > LAST}, 'agreed': {y: [K(t['agreed_salary']), t['agreed_salary_status'], t['agreed_salary_source']] for y in pay for t in [terms.get((cid, y)) or {}] if t.get('agreed_salary') is not None},
            'text': sorted({v for y, v in ((y, K(v)) for y, v in pay.items()) if v is not None and any(re.search(r'(?<![\d.])' + re.escape(str(v)) + r'(?![\d.])', t) or f'{int(v * 1000):,}' in t for t in texts[who])}), 'from': json.loads(s['salaries_from'] or '{}'), 'day': day, 'first': int(life[cid]['first_season']), 'team': s['by_franchise'], 'filing': any((f['filed_et'] or '')[:10] == day and f['outcome'] == 'Successfully interpreted' for f in filed[cid]) if day else False} | ({'not_said': READ['not_said'][f"{cid} {s['step']}"]} if f"{cid} {s['step']}" in READ['not_said'] else {})
        before |= {y: K(v) for y, v in pay.items() if v is not None}
(OUT / 'salary_evidence.json').write_text(json.dumps(out, ensure_ascii=False, sort_keys=True, separators=(',', ':')))
n = C.Counter('amounts' if any('amounts' in o for o in e['own']) else 'words' if e['own'] else 'none' for e in out.values()); print(len(out), 'steps with salaries;', 'what is on file for them:', dict(n))
used = {o['ref'] for e in out.values() for o in e['own']}; left = [(name, q) for name, qs in list(asked.items()) + list(forms.items()) for q in qs if q['ref'] not in used]
print(sum(map(len, asked.values())) + sum(map(len, forms.values())), 'form rows;', len(left), 'on no step with salaries')
if os.environ.get('UPS_SHOW'): [print('  ', name, q) for name, q in sorted(left, key=lambda x: x[1]['at'])]
