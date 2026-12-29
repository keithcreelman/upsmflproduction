#!/usr/bin/env python3
"""Makes the two private contract-history files the private build reads. Nothing here goes into the public repository but this code.

  python3 scripts/contract_history_private.py <history package folder> <approval records folder> <private output folder> <decision register csv>

owner_book.txt          one line a player, by MFL player id: every UPS contract through the last reviewed season (src/data/contract_history.js reads it)
commissioner_review.json  what is still open, what was settled, and the calculation errors (served only by the site's server, to the commissioner)

It only reads the locked package. The package decides every value; this file only chooses what a page needs and refuses anything it can't place.
Every corrected value is in the package itself, with its entry in the package's own correction register. This file changes no value.
Its one list of its own, mfl_amounts_elsewhere.json in the private folder, only says where MFL shows an amount outside its season record; it can't change one.
How sure a value is follows the package's own display rule, with one extra guard: a value that MFL's own field for that season contradicts is never "confirmed".
"""
import collections as C, csv, hashlib, json, pathlib, re, sqlite3, sys

PACKAGE, RECORDS, OUT, REGISTER = (pathlib.Path(a).expanduser() for a in sys.argv[1:5])
FIRST, LAST, NEXT_YEAR = 2011, 2025, '2026-03-01'
db = sqlite3.connect(f"file:{next(PACKAGE.glob('ups_contract_history_v*_desktop.db'))}?mode=ro", uri=True); db.row_factory = sqlite3.Row
MFL_AGREES = ('MFL record only', 'Agreement and MFL match')
NOTES = json.loads((OUT / 'ruling_notes.json').read_text())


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
LIFE = {r['contract_id']: r for r in rows('select contract_id, entry_type, price_paid from contract_lifecycle')}
weeks, events, filed, agreed, steps = by('contract_week', order='order by season, week'), by('contract_event', order='order by earliest_et, latest_et'), by('submitted_terms'), by('agreed_terms'), by('contract_step', order='order by step')
ask = by('tag_history', order='order by season, tag_id'); NOW = dict(rows('select v32_contract_id, v33_contract_id from contract_id_map_v33')); standing = {(r['contract_id'], r['season']): r for r in rows('select * from season_standing')}
STATE = {'Confirmed against MFL’s record': 'C', 'Commissioner resolved': 'S', 'Reconstructed from other records': 'R', 'Disputed': 'D', 'Unknown': 'U'}
final_state = {(r['contract_id'], r['season']): r for r in rows('select * from contract_season')}
clash = C.defaultdict(list)
INFO = dict(rows('select key, value from package_info')); VERSION, BASELINE = INFO['version'].lstrip('v'), INFO['baseline'].lstrip('v')
first_pay, tags = by('first_agreed_salary', order='order by season'), {r['contract_id']: r for r in rows('select * from contract_tag')}
fixes = [r for r in rows('select * from correction_register order by correction_id')]
changes = rows('select * from change_register_v34 order by change_id')      # what this version changes in the approved one
# The package is locked before it is approved, so its approval is in the decision register, never in the package.
APPROVED = next((r['ruling_date'][:10] for r in csv.DictReader(REGISTER.open()) if re.match(r'DR-BASELINE\d', r['decision_id']) and (r['row_status'], r['ruling_status']) == ('CURRENT', 'SETTLED') and json.loads(r['confirmed_values'] or '{}').get('version') == 'v' + VERSION), None)
if APPROVED: BASELINE = VERSION
proposed = C.Counter() if APPROVED else C.Counter(r['contract_id_now'] for r in fixes if r['approval'] == 'Proposed' and r['class'] == 'material') + C.Counter(r['contract_id'] for r in changes if r['contract_id'])   # not approved yet, and it changes or adds a fact
for r in rows("select * from evidence_conflict where still_open='yes' and other_value is not null"): clash[r['contract_id'], int(r['season'])].append(r)


def sure(r, t, field, value, last=True):
    """C confirmed against MFL, S set by a commissioner ruling, R reconstructed, D disputed, U unknown. The season's own value has the standing the package gives it."""
    if value is None: return 'U'
    word, score = ('salary', r['salary_score']) if field == 'salary' else ('years', r['years_score'])
    if word in (t['open_conflict'] or ''): return 'D'
    whole_ = standing[t['contract_id'], t['season']]; now, state = (K(t['contract_salary']), whole_['salary_standing']) if field == 'salary' else (whole(t['contract_final_season']), whole_['final_standing'])
    if value == now and (last or STATE[state] == 'S'): return STATE[state]      # a ruling isn't MFL's record: what MFL shows stays beside it
    said = K(t['mfl_salary']) if field == 'salary' else whole(t['mfl_final_season'])
    if said is not None and said != value and (last or field == 'years'): return 'R'   # before a length changed mid-season, MFL's season field shows only the later one
    whole_season = final_state[t['contract_id'], t['season']]                   # the last weeks are never surer than the package says the season is
    if last and (whole_season[word + '_terms'] not in MFL_AGREES or (whole_season[word + '_score'] or 0) < 90): return 'R'
    return 'C' if r[word + '_terms'] in MFL_AGREES and (score or 0) >= 90 else 'R'


ENTRY = {'Auction': 'a', 'Blind-Bid Pickup': 'b', 'First-Come Pickup': 'f', 'Rookie Draft': 'd', 'Tag/Expired Rookie Auction': 'x', 'Waiver Claim': 'w', 'Commissioner Load': 'c'}
STEP = {'Trade': 'T', 'Dispersal Draft': 'D', '2019 ownership split': 'S', 'Ownership change, method not logged': 'U', 'Commissioner Move': 'M', 'Contract agreement': 'A', 'Extension': 'E', 'Restructure': 'R', 'Mid-Year Multi': 'Y', 'Contract loaded': 'L',
        'Preseason Pickup Multi': 'P', 'Tag': 'G', 'Tag matched': 'V', 'Current-year salary change': 'C', 'Season paused (suspension)': 'X', 'Cut, later undone': 'Z'}
EVENT = STEP; WON_AWAY, LOST = 'Tag won by another franchise', 'Won by another franchise'      # that is how the contract ends, so it isn't a step of its own
TAG_KIND = {'Franchise tag': 'f', 'Transition tag': 't', 'Offense tag': 'o', 'Defense or kicker tag': 'd'}; WITH_TRADE = {'The trade offer’s own message asks for it': 'o', 'The team that traded him away made it, so it was agreed by the trade': 'f', 'The team that got him made it, so it counts from the trade': 'n', 'Inferred: the team that traded him filed it just before the trade': 'b'}
RESULT = {'Kept, expired after the season': 'e', 'Kept, still running': 's', 'Kept, tagged again the next season': 'a', 'Kept, then cut after the auction': 'c', 'Kept, then extended': 'x', 'Won by another franchise': 'w', 'Relinquished before the auction': 'd', 'Request withdrawn': 'q', 'Request rejected': 'j', 'Unknown': 'u'}
SHAPE = {'Flat': 'f', 'Front-loaded': 'h', 'Back-loaded': 'b', 'Uneven': 'v'}
OUTCOME = {'Kept': 'k', 'Won by another franchise': 'w', 'Dropped before the auction': 'd', 'Withdrawn before the deadline': 'q', 'Never valid': 'n', 'Unknown': 'u'}
MOVES, LIVE = set('TDSUM'), set('ERYPCL')
RESHAPED = {'flipped': 'f', 'spread evenly': 'e', 'front-loaded': 'h', 'back-loaded': 'b', 'reshaped': 'r'}
FROM = {'MFL text': 'x', 'filed': 'f', 'worked out': 'w', 'draft slot': 'd', 'rule': 'r'}      # what a season's pay rests on; 'record' only says the season's own row has it, so rests() asks what that row rests on
AGREED = {'Ruling': 'c', 'Rule': 'r'}      # what a team declared or filed is credited in rests(), and only when its own words or amounts are on hand
WORDS = json.loads((OUT / 'salary_evidence.json').read_text())      # the complete words and amounts of every filing and reply, by step (scripts/salary_evidence_private.py)
MFL_ELSEWHERE = json.loads((OUT / 'mfl_amounts_elsewhere.json').read_text())      # the few amounts MFL has for this contract outside its season record: a cut's charge, or the 2011 salary list; each checked by hand
END = {'Cut': 'c', 'Expired, taken off the roster in spring': 'e', 'Expired or unlogged release': 'u', 'Commissioner Removal': 'm', 'Free offseason removal, date unknown': 'f', 'Released as expired with years left': 'l',
       "New owner's free cut": 'n', 'Tagged, then dropped free before the auction': 't', 'Superseded (no logged end)': 's', 'Termination with years left': 'c', 'Won by another team in the tag auction': 'g'}
OFF_PAGE = re.compile(r'^(?:Filing |Placed on|Activated|Promoted|Sent |Moved |Eligibility violation|Cut undone)|taxi|injured|\bIR\b', re.I)
STATUS = {'Requested': 's', 'Disputed': 'd', 'Reconstructed': 'i', 'Unknown': 'u'}
seen_events = C.Counter()
# The records a step rests on, in words an owner knows. Our own file names stay here.
RECORD = [(r'^(?:league )?forum\b|2011 Contract Thread|^owner post', 'the league’s forum'), (r'discord', 'the league’s Discord'), (r'slack', 'the league’s Slack'), (r'contract_activity_\d+_json|mym_submissions', 'this site’s contract log'), (r'\b(?:D3b?: ?)?S\d{3}\b|form[ _]responses|form answers|\d{4}_Responses|Contract[ _]Activity(?: - Forum)?\.xls|D3b: Extensions', 'the league’s contract forms'),
          (r'contract log:|xlsx_contract_log|restructures|Auction_Results', 'the commissioner’s contract log'), (r'^mfl\b|MFL shows|transactions_base|contract text|^snap:|^seen on|^ran past|and the terms before it', 'MFL’s record'), (r'verified terms', 'a commissioner ruling'), (r'logged extension', 'the commissioner’s contract log')]
def same_on_mfl(r, y, v):
    """MFL's own record of that season, on this contract, has this very amount, and not because a later change brought it back to that. A match on his other contracts, or on another season, is no match."""
    t = terms.get((r['contract_id'], y)); listed = MFL_ELSEWHERE.get(f"{r['contract_id']} {y}")
    if K(v) != (K(t['mfl_salary']) if t and t['mfl_salary'] is not None else listed and listed['salary']): return False
    after = [w for x in steps[r['contract_id']] if x['step'] > r['step'] for w in [json.loads(x['salaries'] or '{}').get(str(y))] if w is not None]
    away = next((n for n, w in enumerate(after) if w != v), None); return away is None or v not in after[away:]
def filings_of(r):
    day_ = (r['filed_et'] or r['at_et'] or '')[:10]
    return [f for f in filed[r['contract_id']] if day_ and (f['filed_et'] or '')[:10] == day_ and f['outcome'] == 'Successfully interpreted']
def evidence_of(r): return WORDS[f"{r['contract_id']} {r['step']}"]
def said_in_filing(r):
    """The seasons whose pay this step's own filing states: as an amount on a form or in a log, or in the team's own complete words. A pattern counts only when every amount fits; words no pattern fits are read by eye."""
    pay = {int(y): K(v) for y, v in json.loads(r['salaries'] or '{}').items() if v is not None}; years, out = sorted(pay), set(); new = years if r['kind'] == 'Contract agreement' or len(years) == 1 else years[1:]      # a later step's filing may give only the seasons it adds
    for f in evidence_of(r)['own']:
        for y, v in (f.get('amounts') or (f['read'] if f.get('by') == 'team' else {}) or {}).items():
            if pay.get(int(y)) == v: out.add(int(y))
            elif 'read' in f: refuse(f"{r['contract_id']} step {r['step']}: a filing read by eye doesn't match the step")
        words = f['words'] if 'words' in f and 'read' not in f else ''
        for run in re.findall(r'\$?\d+(?:\.\d+)?k?(?:\s*[/,\-]\s*\$?\d+(?:\.\d+)?k?)+|\d+k(?: +\d+k)+', words, re.I):
            said = [float(x) for x in re.findall(r'\d+(?:\.\d+)?', run)]
            for span in (years, new):
                if len(span) > 1 and said == [pay[y] for y in span]: out |= set(span)
        # "3 X $1K", "$1 X 3", "3 years at 1k": every season has to be at that one amount
        counted = re.findall(r'(?<!\d)(\d)\s*(?:yrs?|years?)\W*(?:deal|extension|ext)?\s*(?:at|@|for)\s*\$?(\d+)k?\s*(?:each|per|/ ?yr|a year|flat)', words, re.I) + re.findall(r'(?<!\d)(\d)\s*(?:yrs?|years?)?\s*x\s*(?:\$(?=\d)|(?=\d+k))(\d+)k?(?!\d)', words, re.I)
        counted += re.findall(r'(?<!\d)(\d)\s*(?:yrs?|years?)\W*(?:deal|extension|ext)?\s*(?:(?:at|@|for)\s*)?\$?(\d+)k\b(?!\s*(?:total|tcv|,|-|/ ?\d))', words, re.I) + [(b, a) for a, b in re.findall(r'(?:\$(?=\d)|(?<!\d)(?=\d+k))(\d+)k?\s*x\s*(\d)(?!\d|k)', words, re.I)]
        for n, each in counted:
            for span in (years, new):
                if len(span) == int(n) and all(pay[y] == float(each) for y in span): out |= set(span)
        if len(new) == 1 and (r['kind'] == 'Extension' or len(years) == 1):      # one season has one amount, so "1 yr @ 15k" says it
            for each in re.findall(r'\b(?:1|one)[ -]*(?:yrs?|years?)\b\W*(?:deal|contract|extension|ext)?\W*(?:at|@|for)\s*\$?(\d+(?:\.\d+)?)k\b', words, re.I): out |= set(new) if pay[new[0]] == float(each) else set()
    return out
def in_reply(r, y, v): return any(f.get('by') == 'reply' and f['read'].get(str(y)) == v for f in evidence_of(r)['own'])      # the commissioner's own post at the time states that season's pay
def set_before(r, y):
    """What the last step before this one left that season at; None when none of them says."""
    earlier = [w for x in sorted(steps[r['contract_id']], key=lambda x: x['step']) if x['step'] < r['step'] for w in [json.loads(x['salaries'] or '{}').get(str(y))] if w is not None]
    return earlier[-1] if earlier else None
def rests(r, y, v, how):
    """Where one season's pay on one step comes from: m MFL's record; g MFL's record, not yet matched to the filing on hand; b his winning bid; f a team's own filing or post; k the commissioner's reply at the time; c a ruling; r a rule; x MFL's contract text;
    d his draft slot; n this season's MFL record, not reviewed yet; p what he was already due; w worked out. A capital says MFL's record shows the same amount: it backs the figure up, and isn't where it comes from.
    The first record to state the amount gets the credit, in this order: the step's own filing, the commissioner's reply, a ruling, what the step before left it at, his winning bid, the commissioner's log (l). Only then what MFL shows, and last what had to be worked out."""
    if v is None: return origin(r, y, v, how)
    k, code, won = K(v), origin(r, y, v, how), evidence_of(r)
    if y in said_in_filing(r): code = 'f'
    elif in_reply(r, y, k): code = 'k'
    elif won['agreed'].get(str(y), [None])[:2] == [k, 'Ruling']: code = 'c'
    elif r['kind'] == 'Tag' and won['agreed'].get(str(y), [None])[0] == k: code = 'k'      # the commissioner posted the winning tag bid. The page tells a tag's story itself and shows no credit: this only keeps the reconstructed mark off
    elif won['due'].get(str(y)) == k: code = 'p'      # told on the step that set it
    elif code not in 'cd' and r['kind'] in ('Contract agreement', 'Mid-Year Multi', 'Preseason Pickup Multi', 'Extension') and won['bid'] == k and y == won['first'] == min(map(int, won['pay'])): code = 'b'      # the bid is on record, whether or not MFL kept a season row
    elif code not in 'cb' and any(o['amounts'].get(str(y)) == k for o in won['sheet']): code = 'l'      # the commissioner's log worked it out from the filing
    elif code in 'fk' and r['kind'] != 'Tag': code = 'g' if won['mfl'].get(str(y)) == k else 'w'      # a filing gets the credit only for what it says
    if code == 'w' and same_on_mfl(r, y, v): code = 'g' if won['own'] or won['filing'] else 'm'      # MFL shows it, so nothing had to be worked out
    if code == 'w' and r['kind'] == 'Mid-Year Multi' and any(h == 'rule' and won['pay'][z] == k for z, h in won['from'].items()): code = 'r'      # the rule pays every year of it the same
    return code.upper() if code in 'fckrdpwbl' and same_on_mfl(r, y, v) else code
def origin(r, y, v, how):
    if how in ('register', 'approved package'): return 'x' if K(v) in evidence_of(r)['text'] else 'w'      # a correction we made isn't a ruling: what it was made from gets the credit
    if how != 'record': return FROM[how]
    t = terms.get((r['contract_id'], y)) or refuse(f"{r['contract_id']}: a {y} salary with no season row")
    if K(t['agreed_salary']) == K(v) and t['agreed_salary_status'] in AGREED: return AGREED[t['agreed_salary_status']]
    if t['mfl_salary'] is not None and K(t['mfl_salary']) == K(v):
        pays, won = list(json.loads(r['salaries']).values()), LIFE[r['contract_id']]
        if won['entry_type'] in ('Auction', 'Blind-Bid Pickup', 'Tag/Expired Rookie Auction') and won['price_paid'] not in (None, '') and float(won['price_paid']) == v and (all(x == v for x in pays) or str(y) == min(json.loads(r['salaries']))): return 'b'
        return 'g' if r['kind'] != 'Tag' and (evidence_of(r)['own'] or filings_of(r)) else 'm'
    if t['mfl_salary'] is None and same_on_mfl(r, y, v): return 'g' if filings_of(r) else 'm'      # MFL's own charge for the cut has it
    if K(t['contract_salary']) != K(v): return 'p' if set_before(r, y) == v else 'w'      # a later step changed that season's pay
    return 'n' if y > LAST else 'w'
SAID_AT = {}      # the reasons, each kept once: many contracts share one


def record_names(source):
    out = [name for pattern, name in RECORD if re.search(pattern, source or '', re.I)]
    if source and not out: refuse('a source with no plain name: ' + source)
    return [SAID_NO(n) for n in out]
def SAID_NO(t): return SAID_AT.setdefault(t, len(SAID_AT))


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


def when(r):
    """a day, two days it lies between, or the season alone when no day is on record"""
    at, until = r['at_et'], r['until_et']
    if at[5:] == '03-01 00:00:00' or r['kind'] == 'Contract agreement' and not r['time_known'] and not r['with_trade_et']: return int(at[:4])
    return day(at) if not until or day(until) == day(at) else [day(at), day(until)]


def one_tag(g):
    """One tag for the league's own tag history: how it came out and where he went next. A player's contract never says what came after it."""
    d8 = lambda v: day(v) if v else None
    r = {'y': g['season'], 'p': g['player_id'].lstrip('0'), 't': team(g['franchise_id']), 'r': RESULT[g['result']], 'k': TAG_KIND.get(g['tag_type']), 'o': K(g['opening_price']), 'm': K(g['final_price']), 'q': d8(g['requested_et']), 'd': d8(g['outcome_et']), 'w': team(g['won_by']), 'b': d8(g['back_in_pool_et']),
         'x': [d8(g['next_et']), ENTRY[g['next_how']], team(g['next_franchise_id']), K(g['next_price'])] if g['next_et'] and g['result'] != 'Won by another franchise' else None, 'a': whole(g['in_a_row']) if (whole(g['in_a_row']) or 1) > 1 else None, 'c': {'yes': 1, 'no': 0}.get(g['same_contract_as_previous']), 'i': g['note'], 's': STATUS.get(g['confidence']), 'l': 1 if not g['requested_et'] else None}
    return {k: v for k, v in r.items() if v is not None}


def contract(l):
    cid, first = l['contract_id'], int(l['first_season']); final = whole(l['first_final_season']); evs = events[cid]
    for e in evs: seen_events[e['event']] += 1
    agreed_first = first_pay[cid]; final = agreed_first[-1]['season'] if agreed_first else final
    c = {'k': cid.split('-', 1)[1], 'h': ENTRY[l['entry_type']], 't': team(l['first_franchise_id']), 'y': [first, final]}
    if l['price_paid'] not in (None, ''): c['p'] = K(l['price_paid'])
    if final is not None: c['o'] = [K(r['salary']) for r in agreed_first]
    if cid in tags: g = tags[cid]; c['g'] = [team(g['franchise_id'])] + ([] if g['standing'] == 'Confirmed' else ['i'])
    if l['start_et'][:10].replace('-', '') != cid.split('-')[1][:8]: c['z'] = day(l['start_et'])
    if proposed[cid]: c['v'] = proposed[cid]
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
    for e in evs:
        if e['event'] not in EVENT and e['event'] not in END and e['event'] not in ENTRY and not OFF_PAGE.search(e['event']): refuse(f"an event this file doesn't know: {e['event']}")
    linked = {r['with_trade_et'] for r in steps[cid] if r['with_trade_et']}; ev, days, tags_of = [], C.Counter(r['at_et'][:10] for r in steps[cid] if r['time_known']), {g['season']: g for g in ask[cid]}
    for r in steps[cid]:
        if r['step'] == 1:
            if r['kind'] not in ENTRY: refuse(f'{cid} does not begin with how he came')
            if r['structure']: c['a'] = SHAPE[r['structure']]
            continue
        if r['kind'] == WON_AWAY:
            if l['end_type'] != 'Won by another team in the tag auction': refuse(f'{cid}: another team won him, and the contract goes on')
            continue
        code, a, b = STEP[r['kind']], team(r['from_franchise']), team(r['to_franchise'])
        if code == 'M' and (a == b or a is None): continue
        if code in LIVE and r['at_et'] >= NEXT_YEAR and l['end_type'] == 'Active': continue   # a running contract's changes this season come from the live record
        if r['package_id'] and r['package_role'] != 'extension' and (not ev or ev[-1].get('j') != 1): refuse(f'{cid}: the final terms of a filing don’t follow its extension')
        row = {'e': code, 'd': when(r), 'h': r['at_et'][11:16] if r['time_known'] and (days[r['at_et'][:10]] > 1 or r['at_et'] in linked) and r['at_et'][11:] != '00:00:00' else None}
        if r['with_trade_et']: row['w'] = [WITH_TRADE[r['with_trade_basis']]] + ([day(r['filed_et'])] + ([r['filed_et'][11:16]] if r['filed_et'][11:] != '00:00:00' else []) if r['filed_et'] else [])
        if r['part_of_trade_et']: row['w'] = [WITH_TRADE[r['part_of_trade_basis']], None, None, day(r['part_of_trade_et'])]      # its own time is on record, a little before the trade's
        if code in MOVES: row |= {'t': b, 'u': a}
        else:
            row['t'] = team(r['by_franchise'])
            if row['t'] and r['by_basis'] != 'filed' and code not in 'XZ': row['b'] = 1
        if code not in MOVES: row |= {'y': whole(r['final_season']), 'm': K(r['amount']), 'l': SHAPE.get(r['structure'])}
        if r['salaries'] and json.loads(r['salaries']): how = json.loads(r['salaries_from'] or '{}'); row['s'] = [[int(y), K(v)] + [1] * (y in how and v is not None and rests(r, int(y), v, how[y]) in 'wW') for y, v in json.loads(r['salaries']).items()]
        if r['note'] and r['note'] not in TAG_KIND: row['i'] = r['note']
        # an extension and the restructure or load asked for with it: 1 the extension by itself, 2 the terms it ended with
        if r['package_id']: row['j'] = 1 if r['package_role'] == 'extension' else 2
        if r['reshaped']: row['rs'] = RESHAPED[r['reshaped']]
        if r['package_role'] == 'extension': row['jp'] = 1 if 'post' in r['package_basis'] else None
        if code not in MOVES and code != 'G':
            # behind the page's own fold: which records say so, when the paperwork came in, what each season's pay rests on, why, and what MFL charged
            g = {'r': record_names(r['source']), 'f': None if r['with_trade_et'] or not r['filed_et'] else [day(r['filed_et'])] + ([r['filed_et'][11:16]] if r['filed_et'][11:] != '00:00:00' else []), 'h': ''.join(rests(r, int(y), json.loads(r['salaries'])[y], v) for y, v in sorted(json.loads(r['salaries_from'] or '{}').items())) if r['salaries'] and 'null' not in r['salaries'] else None, 'y': SAID_NO(r['proof']) if r['proof'] else None, 'm': [[int(y), K(v)] for y, v in json.loads(r['mfl_paid']).items()] if r['mfl_paid'] and r['mfl_paid_agrees'] == 'no' else None, }
            if g['h'] is None and r['mfl_paid_agrees'] == 'yes': g['k'] = 1
            row['g'] = {k: v for k, v in g.items() if v not in (None, [], '')} or None
        if code == 'G':
            g = tags_of[int(r['at_et'][:4])]; row |= {'z': OUTCOME[g['outcome']], 'k': TAG_KIND.get(g['tag_type']), 'm': K(g['final_price']) if g['outcome'] != LOST else None, 'o': K(g['opening_price']) if g['opening_price'] != g['final_price'] or g['outcome'] == LOST else None, 'i': g['note'] if g['outcome'] != LOST else None}
            if not g['requested_et']: row['n'] = 1     # nobody's request is on file
        s = STATUS.get(r['standing'])
        if s: row['q'] = s
        ev.append({k: v for k, v in row.items() if v is not None})
    if ev: c['e'] = ev
    if l['end_type'] == 'Active':
        held = [team(f) for f in l['franchises'].split('>')]; c['n'] = [held[-1], whole(l['last_known_final_season'])]
    else:
        if l['end_type'] not in END: refuse(f"an ending this file doesn't know: {l['end_type']}")
        w = l['end_window'].split('/') if l['end_window'] else None; left = whole(l['end_years_left'])
        c['x'] = [END[l['end_type']], [day(w[0]), day(w[1])] if w else day(l['end_et']), left or 0]
    ids = sorted({i.strip() for r in agreed[cid] for i in (r['ruling_ids'] or '').split(',') if i.strip()} | {i for i in re.findall(r'DR-[A-Z0-9]+-\d+', l['settled_by'] or '') if i in NOTES})
    if ids: c['r'] = ids
    t = terms.get((cid, LAST + 1))      # the season being played: what the contract called for, never reviewed. Today's contract is told by MFL alone
    if t and l['end_type'] != 'Active' and (first > LAST or l['end_et'] and day(l['end_et']) >= (LAST + 1) * 10000 + 909): c['l'] = [K(t['contract_salary']), whole(t['contract_final_season'])]
    return c


players, count = C.defaultdict(list), C.Counter()
for l in rows('select * from contract_lifecycle order by player_id, start_et'):
    late = int(l['first_season']) > LAST
    # put on a roster by the commissioner while the new contract system was tried out, and taken off again by the commissioner: never a player's contract
    if late and l['entry_type'] == 'Commissioner Load' and l['end_type'] == 'Commissioner Removal': count['live-season loads undone, left out'] += 1; continue
    c = contract(l)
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
head = json.dumps({'version': VERSION, 'baseline': BASELINE, 'proposed': sum(proposed.values()), 'first': FIRST, 'last': LAST, 'asOf': asof, 'said': list(SAID_AT), 'rulings': {plainly[i]: NOTES[i] for i in rulings}, 'tags': [one_tag(g) for g in rows('select * from tag_history where applied=1 order by season desc, player_name')]}, ensure_ascii=False, separators=(',', ':'))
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
    if not s: return s
    for file, name in ((r'(\d{4})_L\d+_salaryAdjustments_raw\.json(?:#\d+)?', r'MFL’s \1 salary adjustments'), (r'(\d{4})_(?:rosters|transactions)\.json(?:#[\d-]+)?', r'MFL’s \1 log'), (r'transactions_base:(\d{4})_\d+(?: and \d{4}_\d+)?', r'MFL’s \1 transaction log'), (r'rosters_weekly:? ?(\d{4})', r'MFL’s weekly rosters, \1')): s = re.sub(file, name, s)
    return re.sub(r'^(?:D3b?: ?)+', 'Saved workbook ', s)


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


# Who has to act next. A disagreement is the commissioner's only when both sides are records someone wrote at the time. When one side is our own arithmetic or a value
# carried from another year, we have to explain it first. When nothing on file could answer it, a record is missing.
OURS = ('carried back', 'written loading split', 'contract ran out', 'engine without the 2011 trace', 'earlier contract kept', 'price paid', 'rookie slot', 'log schedule', 'later-logged extension')
def need(r, n, clashes):
    if 'need' in LINKS['cases'].get(r['item_id'], {}): return LINKS['cases'][r['item_id']]['need']
    if r['workstream'] != 'Contract history': return 'financial'
    if n in ('1', '2', '12', '13') or n == '3' and r['what_is_missing'].startswith('a later spreadsheet lists'): return 'missing'
    if n == '8': return 'decide'
    return 'decide' if any(x[7] and x[4] and not x[4].startswith(OURS) for x in clashes) else 'research'
UNDONE = {r[0]: r[1] for r in rows('select old_contract_id, why from undone_load')}
settled, by_player, items = json.loads((OUT / 'settled_cases.json').read_text()), C.defaultdict(list), []
for s in settled:
    if len(s) < 9 or s[8] != 'f':
        for name in s[4]: by_player[name].append(s)
listed = list(csv.DictReader((RECORDS / 'open_items_register.csv').open())); there = {(r['item'], r['contract_id']) for r in listed}      # and the open questions this version adds, numbered on from the last
for r in rows("select * from unresolved_item where status='Open' order by season, item"):
    if r['group'].startswith('8 ') and (r['item'], r['contract_id'] or '') not in there: listed.append(dict(r) | {'item_id': f'OI-{len(listed) + 1:03d}', 'workstream': 'Contract history', 'contract_first_season': r['season'], 'season_and_field_in_dispute': ''})
FOUND = {(r['item'], r['contract_id']): r['status'] for r in rows("select * from unresolved_item where status like 'Settled: the filing%'")}      # dated by a filing found after the list was made
for r in listed: r['status'] = FOUND.get((r['item'], r['contract_id']), r['status'])
for r in listed:
    n = r['group'].split(' ')[0]; cid = NOW.get(r['contract_id']) or None; said = r['season_and_field_in_dispute'] or r['what_is_missing']
    seasons = sorted({int(y) for y in re.findall(r'\b(20[12]\d)\b(?= (?:years|salary))', said)}) or ([int(r['contract_first_season'])] if r['contract_first_season'] else [])
    if n == '13': seasons = seasons or [int(r['contract_first_season'])]
    if r['what_is_missing'] == 'modifications': seasons = sorted(y for c, y in terms if c == cid)
    t = terms.get((cid, seasons[0])) if cid and seasons and n != '3' else None      # a low-confidence contract carries its own grade, not one season's
    found = {team(x) for x in re.findall(r'\b(00(?:0[1-9]|1[0-2]))\b', r['item'] + ' ' + r['what_is_known'] + ' ' + r['what_is_missing'])}
    own = {**next((v for k, v in LINKS['items'].items() if r['item'].startswith(k)), {}), **LINKS['groups'].get(n, {}), **LINKS['cases'].get(r['item_id'], {})}
    found, seasons = set(own.get('teams', found)), own.get('seasons', seasons)
    ruled = {i for a in agreed[cid] for i in (a['ruling_ids'] or '').split(',') if i} if cid else set()
    related = [s for s in by_player.get(r['item'], []) if not s[3] or not seasons or set(s[3]) & set(seasons)]
    if 'related' in own: related = [s for s in settled if s[0] in own['related']]
    for s in related: ruled |= {i for i in s[7] if not cid or i in LINKS['carry'] or len(s[4]) == 1 or i in NOTES and (i in {x for a in agreed[cid] for x in (a['ruling_ids'] or '').split(',')})}
    calc = []
    if n == '5':
        week = int(re.search(r'week (\d+)', r['item'])[1]); w = rows('select * from weekly_salary_calculation where season=? and week=? and franchise_id=?', seasons[0], week, r['item'][:4])
        calc = [['Calculation', f"{seasons[0]}, Week {week}", f"Salaries of {dollars(w[0]['salaries_high'])}", w[0]['label'], None]] if w else []
    undone, closed, said_so = r['contract_id'] in UNDONE, r['status'] != 'Open' or r['contract_id'] in UNDONE, conflicts(cid, seasons) if cid else []; dated = r['status'].startswith('Settled: the filing'); more = LINKS['cases'].get(r['item_id'], {})
    if closed: ruled |= {i for i in re.findall(r'DR-[A-Z0-9]+-\d+', r['resolution'])}
    items.append({'id': r['item_id'], 'status': 'Settled from the records' if undone or dated else 'Settled by ruling' if closed else 'Open', 'need': 'resolved' if closed else need(r, n, said_so), 'found': more.get('found'), 'kind': 'contract' if r['workstream'] == 'Contract history' else 'financial', 'category': GROUPS[n], 'seasons': seasons, 'player': r['item'] if cid or by_player.get(r['item']) else None, 'title': r['item'],
                  'playerId': cid.split('-')[0].lstrip('0') if cid else None, 'contractId': cid, 'teams': held_by(cid, seasons) if cid else sorted(found), 'confidence': (t['grade'] if t and t['grade'] else lives[cid]['grade']) if cid and r['workstream'] == 'Contract history' else 'Not graded',
                  'known': plain(r['what_is_known']), 'shown': r['how_it_is_shown'], 'question': asked(r, n), 'missing': r['what_is_missing'],
                  'evidence': evidence(cid, seasons) if cid else calc, 'conflicts': said_so, 'outcome': UNDONE[r['contract_id']] + '.' if undone else 'The filing that dates it was found. It had been put on another player with the same last name.' if dated else re.sub(r' ?\(?DR-[A-Z0-9]+-\d+\)?\.?', '', r['resolution']).strip() + (f" Closed {plain(r['resolved_on'])}." if closed else '') if closed else None, 'rulings': sorted(ruled), 'related': [s[0] for s in related]})
name_ids = {r['player_name']: r['player_id'].lstrip('0') for r in rows('select distinct player_name, player_id from contract_lifecycle')}
for s in settled:
    items.append({'id': s[0], 'status': 'Settled by ruling' if s[6] == 'ruling' else 'Settled from the records', 'need': 'resolved', 'kind': 'financial' if len(s) > 8 else 'contract', 'category': s[2], 'seasons': s[3], 'player': '; '.join(s[4]) or None, 'title': s[1], 'playerId': name_ids.get(s[4][0]) if len(s[4]) == 1 else None, 'contractId': None,
                  'teams': [], 'confidence': 'See the outcome', 'known': None, 'shown': None, 'question': None, 'missing': None, 'outcome': s[5], 'evidence': [], 'conflicts': [], 'rulings': s[7], 'related': []})
for i, r in enumerate(csv.DictReader((PACKAGE / 'settled_items.csv').open()), 1):
    cid = NOW.get(r['contract_id']) or None; found = re.findall(r'\b(00\d\d)\b', r['item'])
    items.append({'id': f'SI-{i:02d}', 'status': 'Settled from the records', 'need': 'resolved', 'kind': 'contract' if cid else 'financial', 'category': GROUPS[r['group'].split(' ')[0]], 'seasons': [int(r['season'])], 'player': r['item'] if cid else None, 'title': r['item'], 'playerId': cid.split('-')[0].lstrip('0') if cid else None, 'contractId': cid,
                  'teams': held_by(cid, [int(r['season'])]) if cid else [team(f) for f in found], 'confidence': 'See the outcome', 'known': plain(r['what_is_known']), 'shown': None, 'question': None, 'missing': r['what_is_missing'], 'outcome': r['now_settled'][:1].upper() + r['now_settled'][1:] + '.', 'evidence': [], 'conflicts': [], 'rulings': [], 'related': []})
wording = lambda t: re.sub(r'\b(\d{4,6})/(Active|Injured Reserve|Taxi)', lambda m: f"${int(m[1]):,} ({'injured reserve' if m[2].startswith('I') else m[2].lower()})", t).replace(' -> not there', ' to not on the roster').replace('not there -> ', 'not on the roster to ').replace(' -> ', ' to ')
errors = [{'id': r['error_id'], 'season': int(r['season']), 'week': int(r['week']), 'team': team(r['franchise_id']), 'wronglyOver': int(float(r['v311_wrongly_calculated_over'])), 'now': r['v32_result'], 'changed': wording(r['what_changed']), 'why': r['why'], 'fixedIn': r['fixed_in'], 'firstSix': r['among_the_six_named_dec_27'] == 'yes'}
          for r in csv.DictReader((RECORDS / 'engine_errors_overages.csv').open())]
# the package's own correction register: what each one replaces, what each record says and doesn't, and whether it is approved
WHOSE = {'owner post': 'The team’s post', 'owner filing': 'The team’s filing', 'commissioner': 'The commissioner', 'MFL': 'MFL', 'rule': 'League rule', 'league record': 'League record'}
corrections = [{'id': r['correction_id'], 'approval': r['approval'].split(' DR-')[0].replace('Approved by ruling', 'Approved by your ruling'), 'class': r['class'], 'effect': r['effect'], 'why': r['class_why'], 'terms': r['terms_affected'], 'change': r['change'], 'player': r['player_name'], 'pos': r['position'], 'playerId': r['player_id'].lstrip('0'), 'contractId': r['contract_id_now'], 'teams': [team(r['franchise_id'])],
                'seasons': json.loads(r['seasons']), 'was': r['previous_words'], 'now': r['corrected_words'], 'confidence': r['label'], 'proof': r['proof'], 'notProved': r['not_proved'], 'decide': bool(r['needs_ruling']), 'openItem': r['open_item'],
                'evidence': [[WHOSE[e['kind']], e.get('date'), e['states'] + (f" (“{e['quote']}”)" if e.get('quote') else ''), place(e['record'])] for e in json.loads(r['evidence'])], 'history': json.loads(r['revisions'])} for r in fixes]
KIND = {k: v for k, v in WHOSE.items()} | {'form': 'Contract form', 'forum post': 'Forum post', 'trade message': 'The trade offer’s message', 'MFL trade': 'MFL’s trade log', 'MFL text': 'MFL’s contract text', 'trade email': 'MFL’s trade notice', 'site log': 'This site’s contract log'}
CONTRACT = {r['contract_id']: r for r in rows('select * from contract_lifecycle')}
told = lambda e: [] if not e else json.loads(e) if e.startswith('[') else (lambda d: [{'kind': 'Record', 'record': d['source'], 'quote': d.get('post')}])(json.loads(e)) if e.startswith('{') else [{'kind': 'Record', 'record': e}]
for r in changes:
    l = CONTRACT.get(r['contract_id']); who = r['player_name'] or 'All players'
    corrections.append({'id': r['change_id'], 'approval': f'Approved with v{VERSION}, {APPROVED}' if APPROVED else 'Proposed', 'class': 'material' if l else 'presentation', 'effect': 'adds' if not r['before'] or 'blank' in r['before'].lower() else 'changes', 'why': r['change'], 'terms': 'agreed terms' if l else 'wording', 'change': r['what_changed'], 'player': who, 'pos': l['position'] if l else None, 'playerId': l['player_id'].lstrip('0') if l else None, 'contractId': r['contract_id'], 'teams': [],
                        'seasons': [r['season']] if r['season'] else [], 'was': r['before'], 'now': r['after'], 'confidence': r['label'], 'proof': r['proof'], 'notProved': r['disagrees'], 'decide': False, 'openItem': None, 'evidence': [[KIND.get(e['kind'], e['kind'][:1].upper() + e['kind'][1:]), None, (f"“{e['quote']}”" if e.get('quote') else ''), place(e['record'])] for e in told(r['evidence'])], 'history': []})
cited = sorted({i for x in items for i in x['rulings']})
if set(cited) - set(register): refuse('a ruling that is not in the register: ' + ', '.join(set(cited) - set(register)))
open_items = [x for x in items if x['status'] == 'Open']
if (len(open_items), len(errors), len({x['id'] for x in items})) != (137, 39, len(items)): refuse(f'expected 137 open items and 39 errors, got {len(open_items)} and {len(errors)}')
# tags asked for and never carried out: the commissioner's alone (DR-TAGVISIBILITY-01). The owners' file never has them, and the page that reads it refuses one
untagged = [{'id': f"TN-{g['season']}-{g['player_id'].lstrip('0')}", 'season': g['season'], 'team': team(g['franchise_id']), 'player': g['player_name'], 'pos': g['position'], 'playerId': g['player_id'].lstrip('0'), 'type': g['tag_type'], 'price': g['opening_price'], 'asked': g['requested_et'][:10] if g['requested_et'] else None, 'outcome': {'Request rejected': 'Not allowed', 'Request withdrawn': 'Withdrawn'}[g['result']], 'why': g['applied_evidence'], 'source': g['source']} for g in rows('select * from tag_history where applied=0 order by season desc, player_name')]
review = {'version': VERSION, 'baseline': BASELINE, 'asOf': asof, 'items': items, 'corrections': corrections, 'errors': errors, 'tags': untagged, 'errorsAre': f'Earlier versions of our own calculation put a team over the cap in {len(errors)} team-weeks by mistake. All {len(errors)} are corrected. They were never league violations.', 'rulings': {i: {'date': register[i]['ruling_date'][:10], 'about': register[i]['player_or_subject'], 'text': register[i]['ruling_text']} for i in cited}}
body = json.dumps(review, ensure_ascii=False, separators=(',', ':'))
for why, bad in (('an email address', r'[\w.+-]+@[\w-]+\.\w'), ('a phone number', r'\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b'), ('a web address', r'https?://'), ('a long code', r'\b(?=\w*\d)(?=\w*[A-Za-z])[A-Za-z0-9_]{28,}\b')):
    if m := re.search(bad, body + text): refuse(f'{why} near …{(body + text)[max(0, m.start() - 40):m.start()]}')
(OUT / 'commissioner_review.json').write_text(body)
print('commissioner_review.json', len(body.encode()), 'bytes', hashlib.sha256(body.encode()).hexdigest()); print(C.Counter((x['status'], x['kind']) for x in items), C.Counter(x['need'] for x in open_items), len(corrections), 'corrections', C.Counter(x['confidence'] for x in open_items)); print('no season', [x['id'] for x in open_items if not x['seasons']], 'no team', [x['id'] for x in open_items if not x['teams']])
