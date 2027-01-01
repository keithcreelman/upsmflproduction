// The trade builder, as approved: what each team sends, then the four perspectives side by side, then review and send. Two or three teams, players, picks, traded
// salary and extensions. The rules and numbers are trade_core.js's, the same answer Front Office gets. Reviewing starts an action (kit/act.js), which has the league
// check it again. Nothing here can send. An empty builder opens both rosters to pick from; an example made from the league's own rosters, marked Sample, is one press away.
import { ownOr } from '../kit/own.js';
import { h, append } from '../../lib/dom.js';
import { Button } from '../controls/controls.js';
import { announce, releaseAnnouncement } from '../../core/announcer.js';
import { openDialog } from '../dialog/dialog.js';
import { canStart, actionNote, TagNote } from '../kit/act.js';
import { moneyExact, plural, contractType, snapshotDateLabel } from '../../format/index.js';
import { nowOr } from '../../data/today.js';
import { easternDay } from '../../data/cap_team.js';
import { pickLabel } from '../standings/transactions_verified.js';
import { bringTrade } from '../front_office/trade_plan.js';
import { planHref } from '../front_office/desk.js';
import { withTeams, put, take, putSalary, putExtension, isEmpty, checks, firstProblem, extensionOf, tradeWindow, salaryLimit, effects, legs, toPlan, mustAccept, overKey, SALARY_STEP } from '../../data/trade_core.js';
import { PER_THOUSAND } from '../../data/player_stats.js';
import { counterChanges, stillHeld } from '../../data/trade_views.js';
import { isKept, savedDrafts, saveDraft, removeSaved, changesOf } from './trade_drafts.js';
import { heldPicks, tradeAction } from './trade_math.js';
import { acceptText } from '../kit/accept_over.js';
import { sampleTrade, shareCode, SHARED, asMine } from './trade_sample.js';
import { capRoom } from '../../data/cap_room.js';
import { thenPays } from '../../data/contract_text.js';
import { withTeamColor } from '../identity/team_color.js';
import { Tile, Shot } from '../player/portrait.js';
import { RosterPick, Camp, Crest, Outcome, Always } from './trade_pick.js';
import { Four, Seasons, seasonNotes, ages, verdict } from './trade_looks.js';
import { nameOf, start, pickParts } from './trade_parts.js';
import { Chip, Step, Status, Notice, Facts, Dim, Help, Head, AddMenu, AddLine, roomText, clockOf, when, lastName, Who } from './bits.js';
import { halfUpText } from '../../data/half_up.js';

const SLOT = ['mine', 'theirs', 'third'], opened = new Set(); let example = false, lines = false, step = 'mine', camp = null;   // opened: traded-salary rows an owner asked for. step: where a phone is. camp: which of the other two teams has its roster open. example: whether the example is showing. All for this visit

/** x: { snapshot, index, me, others, draft, gone, words, aside, shared }. set(draft, focus): keeps the draft and draws again. reset(): starts over.
 *  aside: where the Two-team / Three-team switch goes. shared: a plan from a link, shown and never mixed into this owner's own draft. leave(): puts it away. */
export function Builder({ snapshot, index, me, others, draft, gone, words, set, reset, onDone, aside, shared, leave }) {
  const asked = () => [...opened].filter((k) => k.startsWith(`${me}.`)), canShow = !shared && isEmpty(draft) && !draft.counterOf && !asked().length ? sampleTrade(snapshot, draft.teams) : null, sample = example ? canShow : null, view = shared ?? sample ?? draft, own = view === draft, { teams } = view, three = teams.length === 3, { season } = index;
  const window = tradeWindow(snapshot), slotOf = (t) => SLOT[teams.indexOf(t)], closed = window.state === 'closed' || window.state === 'unknown', saved = savedDrafts(me).find((s) => s.id === draft.saved) ?? null;
  const error = h('p', { class: 'bid-error', id: 'trade-error', role: 'alert' }), four = h('div', { class: 'market-trade-look' }), out = h('div', { class: 'market-trade-out' }), seasons = h('div', { class: 'market-trade-effect' }), says = h('p', { class: 'sr-only', role: 'status' }), standing = h('div'), limits = [], overBox = h('div'), always = h('div', { class: 'mk-alwaysbox' }), war = h('div', { class: `mk-war${three ? ' is-three' : ''}` }), cash = new Map(teams.map((t) => { const y = capRoom({ snapshot, franchiseId: t, season }); return [t, [`${season} room `, roomText(y.room)]]; }));
  let now = draft; const shown = () => (own ? now : view), at = { me, name: nameOf, player: words.who, pick: pickLabel, held: (t) => heldPicks(snapshot, t) }, rules = () => checks(snapshot, shown(), at);
  const sends = ownOr(me, 'You send', `${nameOf(me)} sends`), gets = ownOr(me, 'You get', `${nameOf(me)} gets`);
  const ageOf = ages(legs(view).flatMap((l) => l.players)), change = (next, focus) => set(next, focus);
  const horizon = h('select', { class: 'mk-add mk-horizon', id: 'trade-horizon', 'aria-label': 'How many seasons to look ahead', disabled: !own && !sample, on: { change: (e) => { now = { ...now, horizon: Number(e.target.value) || null }; set(now, null, { quiet: true }); paint(); horizon.value = e.target.value; document.getElementById('trade-horizon')?.focus(); } } }, h('option', { value: '' }, 'Not set (optional, your choice)'), [0, 1, 2].map((i) => h('option', { value: season + i, selected: draft.horizon === season + i }, i ? `Through ${season + i}` : `${season} only`)));
  function paint() {
    const list = rules(), d = shown(); says.textContent = isEmpty(d) ? '' : verdict(list);
    out.replaceChildren(...(isEmpty(d) ? [] : [Outcome({ snapshot, index, draft: d, list, me, steps: steps(d) })])); four.replaceChildren(isEmpty(d) ? h('p', { class: 'muted' }, 'Add players or picks to see what the trade does.') : Four({ snapshot, index, draft: d, list, words, ageOf, horizon })); limits.forEach((f) => f()); Accept();
    seasons.replaceChildren(...(isEmpty(d) ? [] : [h('details', { class: 'mk-lines', open: lines || null, on: { toggle: (e) => { lines = e.currentTarget.open; } } }, h('summary', null, 'Cap room line by line, by season'), h('p', { class: 'mk-dim' }, `${season + 1} room uses this season’s limit and signed contracts only. No ${season + 2} limit is set yet.`), Seasons({ snapshot, draft: d, through: now.horizon ?? null }), ...seasonNotes(snapshot))]));
    if (three) standing.replaceChildren(Standing(list, d)); always.replaceChildren(Always({ snapshot, index, draft: d, list, me, onReview: () => { turn('review'); const phone = stages.offsetParent !== null, at = phone ? stages.lastElementChild : document.getElementById('trade-send-title'); (phone ? stages : at)?.scrollIntoView({ block: 'start' }); at?.focus({ preventScroll: true }); } }));
  }
  /** What happens next with this trade, in order, for a season that is open, closed or over. */
  const steps = (d) => { const them = d.teams.filter((t) => t !== me).map(nameOf).join(' and '); return [closed ? 'Keep it for later: save the draft, or add it to your plan.' : null, `Review the offer. The league checks it again${closed ? ' when trading opens' : ''}.`, `${them} ${d.teams.length === 3 ? 'both have to accept' : 'accepts or declines'}.`, 'MFL moves the players and the cap money.'].filter(Boolean); };
  // salary changes as it is typed, so the field keeps the cursor and only the numbers around it are drawn again
  const typed = (next) => { now = next; error.textContent = ''; set(next, null, { quiet: true }); paint(); };
  /** Where it is in its life, and whether it could be sent, are two different things. */
  function Standing(list, d) {
    const bad = list.filter((c) => c.state === 'stop' || c.state === 'wait'), open = list.filter((c) => c.state === 'unknown'), none = isEmpty(d), can = !none && !bad.length && !open.length && canStart(me);
    return h('div', { class: 'mk-two' }, h('section', null, Head('Lifecycle'), h('div', { class: 'mk-steps' }, Step('Hypothetical · this screen only', !own || !isKept(me)), Step('Saved draft · this browser', own && isKept(me)), Step('Submitted offer · MFL holds it'))),
      h('section', null, Head('Eligibility (checked separately)'), h('div', { class: 'mk-steps' }, Step('Can be sent', can), Step('Can’t be submitted now', !none && bad.length > 0, 'stop')),
        h('p', { class: 'mk-dim' }, none ? 'Nothing to check yet.' : bad.length ? [...new Set(bad.map((c) => (c.id === 'window' ? 'Trading is closed.' : c.id === 'cap' ? `${c.text.split('. ')[0]}.` : c.text)))].slice(0, 3).join(' ') : open.some((c) => c.unread) ? 'It can’t be reviewed until this is confirmed. The reason is under Can it be sent?' : open.length ? `${plural(open.length, 'thing')} can’t be checked here. The league checks them when you review.` : 'Nothing here breaks a rule.')));
  }

  // ---------- what each team sends ----------
  function side(t) {
    const slot = slotOf(t), g = view.gives[t], kept = draft.gives[t] ?? { players: {}, picks: {} }, to = teams.filter((x) => x !== t), mine = t === me, picks = heldPicks(snapshot, t), chosen = Object.keys(g.players), who = mine ? 'you send' : three ? `${nameOf(t)} sends` : 'you get', edit = own || sample;
    // an example goes away with the first thing added: these always change the owner's own draft. In a three-team trade a new player or pick goes to the first of the other two; each row then says where
    const add = (kind, id) => (v) => { if (v) { example = false; change(put(now, t, kind, v, to[0]), `#${id}`); } };
    const goes = (x) => !three || x in g.salary || chosen.some((p) => g.players[p] === x), open = (x) => x in g.salary || (own && opened.has(`${me}.${t}.${x}`) && goes(x));
    const remove = (label, fn) => (own ? h('button', { type: 'button', class: 'mk-x', 'aria-label': `Remove ${label}`, on: { click: fn } }, '×') : null);
    const line = (left, right, end, mark = null) => h('li', { class: 'mk-other' }, mark, h('span', { class: 'mk-who' }, left, h('span', { class: 'mk-d' }, right)), end);
    const going = (kind, id, name) => (!three ? null : own ? h('label', { class: 'mk-to' }, '→ ', h('select', { class: 'mk-add', id: `trade-to-${id}`, 'aria-label': `Where ${name} goes`, on: { change: (e) => change(put(now, t, kind, id, e.target.value), `#trade-to-${id}`) } }, to.map((x) => h('option', { value: x, selected: g[kind][id] === x }, x === me ? 'You' : nameOf(x))))) : h('span', { class: 'mk-to' }, `→ ${nameOf(g[kind][id])}`));
        const playerRow = (id) => {
      const p = index.byId.get(id), c = p?.contract, o = view.ext[id] ? extensionOf(snapshot, t, id).options.find((x) => x.years === view.ext[id]) : null, name = words.who(id);
      const terms = !c ? 'Contract not on file' : o ? `Extended through ${season + o.years} · ${moneyExact(c.currentSalary)} now, ${moneyExact(o.next)} ${o.years === 1 ? `in ${season + 1}` : 'each year after'}` : `${moneyExact(c.currentSalary)}${thenPays(c, season, moneyExact)} · ${contractType(c.contractStatus).label} · ${c.remainingYears === 1 ? 'final year' : `through ${c.endSeason}`}`;
      const off = remove(name, () => change(take(now, t, 'players', id), `#trade-${slot}`)); if (!p) return line([h('strong', null, name), going('players', id, name)], terms, off);
      const tile = Tile(p, null, { onOpen: words.open, under: [terms, p.rosterStatus === 'ROSTER' ? null : ` · ${p.rosterStatus === 'TAXI_SQUAD' ? 'taxi squad' : 'injured reserve'}`, ageOf(id, (a) => (a === null ? '' : ` · age ${a}`)), p.games ? ` · ${halfUpText(p.ppg)} PPG so far` : ''], end: off });
      ageOf.bio(id, (bio) => tile.querySelector('.pp-shot')?.replaceWith(Shot(p, bio))); return h('li', { class: 'mk-tile' }, tile, going('players', id, name));
    };
    const pickRow = (ref) => { const p = pickParts(ref); return line([h('strong', null, `${p.year} round ${p.round} pick`), h('span', { class: 'mk-dim' }, `originally ${nameOf(p.original)} · owned by ${nameOf(t)}`), going('picks', ref, pickLabel(ref))], `selection set after the ${p.year - 1} season`, remove(pickLabel(ref), () => change(take(now, t, 'picks', ref), `#trade-${slot}`)), Crest(p.original)); };
    const salaryRow = (x, i) => {
      if (!open(x)) return null; const id = `trade-${slot}-salary${i ? '-2' : ''}`, note = h('span', { class: 'mk-dim', id: `${id}-limit` }), label = `Traded salary ${three ? `from ${nameOf(t)} to ${x === me ? 'you' : nameOf(x)}` : who}`;
      limits.push(() => note.replaceChildren(...limitText(snapshot, Object.keys(shown().gives[t].players).filter((p) => shown().gives[t].players[p] === x), shown().gives[t].salary[x] ?? null, window.money, season, words)));
      const field = own ? h('input', { class: 'field mk-cash', id, type: 'text', autocomplete: 'off', inputmode: 'numeric', value: moneyExact(x in g.salary && Number.isFinite(g.salary[x]) ? g.salary[x] : 0), 'aria-label': label, 'aria-describedby': `${id}-limit`, on: { input: (e) => typed(putSalary(now, t, x, dollarsIn(e.target.value))), change: (e) => { const v = dollarsIn(e.target.value); if (Number.isFinite(v)) e.target.value = moneyExact(v); } } }) : null;
      return line([h('strong', null, 'Traded salary ', own ? '' : moneyExact(g.salary[x])), field, note, three ? h('span', { class: 'mk-to' }, `→ ${x === me ? ownOr(me, 'You', nameOf(me)) : nameOf(x)}`) : null], 'cap money', remove(label.toLowerCase(), () => { opened.delete(`${me}.${t}.${x}`); change(putSalary(now, t, x, 0), `#trade-${slot}`); }));
    };
    const rows = [...chosen.map(playerRow), ...Object.keys(g.picks).map(pickRow), ...to.map(salaryRow)].filter(Boolean);
    const back = three ? legs(view).filter((l) => l.to === t).flatMap((l) => [...l.players.map(words.who), ...l.picks.map(pickLabel), ...(l.salary ? [`${moneyExact(l.salary)} in traded salary`] : [])].map((name) => h('li', { class: 'is-in' }, h('span', { class: 'mk-who' }, h('span', { class: 'mk-verb' }, 'Receives '), h('strong', null, name), h('span', { class: 'mk-to' }, `← ${nameOf(l.from)}`))))) : [];
    const free = picks?.filter((p) => !(p in kept.picks)) ?? [], pid = `trade-${slot}`;
    const extendable = own ? chosen.map((id) => ({ id, e: extensionOf(snapshot, t, id) })).filter((x) => x.e.ok) : [];
    // a player in the last contract year who can't be extended now: the reason is said where the choice would be
    const cannot = chosen.filter((id) => index.byId.get(id)?.contract?.remainingYears === 1).map((id) => ({ id, e: extensionOf(snapshot, t, id) })).filter((x) => !x.e.ok);
    const menus = !edit ? null : AddLine(
      h('button', { type: 'button', class: 'mk-link', id: pid, 'aria-controls': `${pid}-roster`, 'aria-label': `+ Player, ${who}`, on: { click: () => { turn(slot); if (three && !mine && camp !== t) { camp = t; change(now, `#${pid}-find`); } else document.getElementById(`${pid}-find`)?.focus(); } } }, '+ Player'),
      AddMenu({ id: `${pid}-pick`, label: picks === null ? 'Picks aren’t available right now' : free.length ? `+ Pick (${free.length} held)` : 'No other picks to add', name: `Add a pick ${who}`, disabled: !free.length, options: free.map((p) => h('option', { value: p }, pickLabel(p))), onPick: add('picks', `${pid}-pick`) }),
      own || !three ? to.map((x, i) => ((own && open(x)) || !goes(x) ? null : h('button', { type: 'button', class: 'mk-link', id: `${pid}-cash${i ? '-2' : ''}`, 'aria-label': three ? `+ Traded salary to ${x === me ? 'you' : nameOf(x)}, from ${mine ? 'you' : nameOf(t)}` : `+ Traded salary, ${who}`, on: { click: () => { opened.add(`${me}.${t}.${x}`); change(now, `#${pid}-salary${i ? '-2' : ''}`); } } }, three ? `+ Traded salary to ${x === me ? 'you' : nameOf(x)}` : '+ Traded salary'))) : null,
      extendable.map(({ id, e }) => h('select', { class: 'mk-add', id: `trade-ext-${id}`, 'aria-label': `Extend ${words.who(id)} before the trade`, on: { change: (ev) => change(putExtension(now, id, Number(ev.target.value)), `#trade-ext-${id}`) } }, h('option', { value: 0 }, draft.ext[id] ? 'No extension' : `Pre-trade extension for ${lastName(words.who(id))}`), e.options.map((o) => h('option', { value: o.years, selected: draft.ext[id] === o.years }, `${o.years === 1 ? 'One more year' : 'Two more years'}, ${moneyExact(o.next)}${o.years === 2 ? ' each' : ''}`)))),
      extendable.length ? TagNote('span', 'mk-dim') : null,
      cannot.map(({ id, e }) => h('span', { class: 'mk-dim' }, `Pre-trade extension for ${lastName(words.who(id))}: ${e.why}`)));
    const heading = three ? `${mine ? sends : `${nameOf(t)} sends`}` : mine ? sends : gets, costs = chosen.map((id) => index.byId.get(id)?.contract?.currentSalary), sum = costs.length && costs.every(Number.isFinite) ? `${moneyExact(costs.reduce((a, v) => a + v, 0))} in ${season} salary` : null;
    return withTeamColor(h('section', { class: `market-trade-side is-${slot}`, 'aria-labelledby': `${pid}-title` }, h('h3', { id: `${pid}-title` }, Crest(t, 'tableCell'), heading, sum ? h('span', { class: 'mk-h-m' }, sum) : null),
      rows.length ? h('ul', { class: `mk-tiles${own ? ' market-trade-table' : ''}`, 'aria-label': `What ${nameOf(t)} sends` }, rows) : h('p', { class: 'mk-empty' }, mine ? ownOr(me, 'Add players or picks you’d give up.', 'Add players or picks this team would give up.') : three ? `Add what ${nameOf(t)} would give up.` : `Add players or picks from ${nameOf(t)}.`), back.length ? h('ul', { class: 'mk-as2' }, back) : null, menus));
  }
  /** A team's half of the room: who it is and, while a trade can be changed, its roster. */
  function half(t) {
    const slot = slotOf(t), pid = `trade-${slot}`, mine = t === me, edit = (own || sample) && !(shared), taken = new Set(Object.keys(draft.gives[t]?.players ?? {})), to = teams.filter((x) => x !== t)[0], room = cash.get(t);
    const add = (id) => { example = false; change(put(now, t, 'players', id, to), `#${pid}`); }, out = (id) => change(take(now, t, 'players', id), `#${pid}`);
    return Camp({ team: t, slot, mine, folded: three && !mine && camp !== t, room, title: mine || shared ? h('h3', null, nameOf(t)) : TeamMenu(teams.indexOf(t)),
      body: edit ? RosterPick({ id: pid, team: t, season, taken, players: index.players.filter((p) => p.franchiseId === t), onAdd: add, onOut: out, open: words.open }) : null });
  }
  const TeamMenu = (i) => { const id = i === 1 ? 'trade-partner' : 'trade-third-team'; return h('select', { class: 'mk-team', id, 'aria-label': i === 1 ? 'Trade with' : 'And', disabled: !!draft.counterOf, on: { change: (e) => change(withTeams({ ...now, counterOf: null, left: 0 }, teams.map((t, k) => (k === i ? e.target.value : t))), `#${id}`) } }, others.filter((f) => f.id === teams[i] || !teams.includes(f.id)).map((f) => h('option', { value: f.id, selected: f.id === teams[i] }, f.name))); };

  // ---------- the switch, the notices and the last step ----------
  const kind = (label, on, go, id) => h('button', { type: 'button', class: 'mk-switch', id, 'aria-pressed': String(on), disabled: !!draft.counterOf || !!shared, on: { click: () => { if (!on) go(); } } }, label);
  aside?.replaceChildren(h('div', { class: 'mk-kind', role: 'group', 'aria-label': 'How many teams' }, kind('Two-team', !three, () => change(withTeams(now, teams.slice(0, 2)), '#trade-partner'), 'trade-two'), h('span', { class: 'muted', 'aria-hidden': 'true' }, ' · '), kind('Three-team', three, () => change(withTeams(now, [...teams, others.find((f) => !teams.includes(f.id)).id]), '#trade-third-team'), 'trade-three')));
  const note = h('textarea', { class: 'field', id: 'trade-note', rows: 2, maxlength: 2000, 'aria-describedby': 'trade-note-who', on: { input: (e) => { now = { ...now, note: e.target.value }; set(now, null, { quiet: true }); } } }); note.value = draft.note;
  const review = (e) => {
    const bad = firstProblem(checks(snapshot, now, at)) ?? (accepted() ? null : { text: 'Accept being over the cap first.', field: 'over' }); error.textContent = bad?.text ?? '';
    if (bad) { const slot = SLOT[teams.indexOf(bad.side)]; if (bad.field && bad.field !== 'over' && slot) { turn(slot); if (stages.offsetParent !== null) stages.after(error); }   // on a phone the reason goes along to the step it is about
      const to = teams.filter((t) => t !== bad.side).indexOf(bad.to); return document.getElementById(bad.field === 'over' ? 'trade-over-ok' : bad.field === 'salary' ? `trade-${slot}-salary${to === 1 ? '-2' : ''}` : bad.field === 'extension' ? `trade-ext-${bad.playerId}` : bad.field === 'pick' ? `trade-${slot}-pick` : `trade-${slot}`)?.focus(); }
    return start({ ...tradeAction(now, overBy()?.amount ?? null), opener: e.currentTarget }, onDone);
  };
  /** While the cap applies, a team over it accepts its own exact amount for these exact terms. This owner does it here; the other teams do it when they answer. */
  const overBy = () => { const d = shown(), e = isEmpty(d) ? null : effects(snapshot, d, window)[me]; return mustAccept(e?.over) ? { year: e.cap.year, amount: e.over.amount, key: overKey(d, e.over) } : null; }, accepted = () => { const o = overBy(); return !o || now.overOk === o.key; };
  function Accept() { const o = overBy(); overBox.replaceChildren(...(o && own ? [h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'trade-over-ok', checked: now.overOk === o.key, on: { change: (e) => { now = { ...now, overOk: e.target.checked ? o.key : null }; set(now, null, { quiet: true }); Accept(); document.getElementById('trade-over-ok')?.focus(); } } }), ` ${acceptText(o.year, o.amount)}`), now.overOk && now.overOk !== o.key ? h('p', { class: 'mk-dim' }, 'The trade or the amount changed since you accepted, so accept it again.') : null].filter(Boolean) : [])); }
  const save = () => { const { item, kept } = saveDraft(me, snapshot, now); set({ ...now, saved: item.id }, '#trade-save'); releaseAnnouncement('trade'); announce('trade', kept ? 'Draft saved in this browser.' : 'This browser won’t keep the draft. It lasts until you close the page.'); };
  const plan = own && !draft.counterOf && planFrom(snapshot, draft), started = draft.counterOf || draft.note || asked().length || !isEmpty(draft), said = checks(snapshot, view, at).find((c) => c.id === 'window')?.text ?? '';
  const state = own ? h('span', null, h('b', null, 'This draft: '), isEmpty(draft) ? 'nothing added yet' : isKept(me) ? 'saved in this browser' : 'on this screen only, not saved', closed ? ' · can’t be submitted now.' : '.') : null;
  // the day itself is said in words (Deadline today), and so is the last day for a player whose rookie contract is up
  const day = easternDay(nowOr(Date.now()) / 1000), today = () => [Chip('warning', 'Deadline today'), ' '], last = snapshot.calendar?.rows.find((r) => r.season === season + 1 && r.key === 'tagDeadline')?.start ?? null;
  const rookies = window.state === 'offseason' && last && day <= last ? h('span', null, ` The last day to trade a player whose rookie contract is up is ${snapshotDateLabel(last)}. `, day === last ? today() : null) : null;
  const notice = window.state === 'closed' && !window.unsure ? Notice('stop', h('b', null, 'Trading is closed'), ` (deadline passed ${clockOf(window.deadline, window.time)}). You can plan; nothing can be sent. `, state) : closed ? Notice('stop', said, ' ', state) : Notice('info', window.state === 'open' && day === window.deadline ? today() : null, said, rookies, ' ', state);
  const copy = () => (own && !isEmpty(draft) ? Button({ label: 'Copy link…', id: 'trade-share', onClick: (e) => share(now, e.currentTarget) }) : null);
  if (!teams.includes(camp) || camp === me) camp = teams[1]; if (!three && step === 'third') step = 'theirs';
  const stages = h('div', { class: 'mk-stages', role: 'group', 'aria-label': 'Steps' }, [...teams.map((t) => [slotOf(t), t === me ? sends : three ? `${nameOf(t)} sends` : gets, Object.keys(view.gives[t].players).length + Object.keys(view.gives[t].picks).length]), ['review', 'Review', null]].map(([id, text, n]) => h('button', { type: 'button', 'data-stage': id, on: { click: () => turn(id) } }, text, n ? h('b', null, ` ${n}`) : null)));
  /** On a phone one step is on screen at a time. On a wide page everything is, and this changes nothing. */
  function turn(next) { step = next; for (const n of [war, rest]) n.dataset.step = next; for (const b of stages.children) b.setAttribute('aria-pressed', String(b.dataset.stage === next)); }
  const pair = h('div', { class: `market-trade-pair${three ? ' is-three' : ''}` }, teams.map(side)), rest = h('div', { class: 'mk-rest' }); war.append(half(me), h('div', { class: 'mk-desk' }, pair, out), h('div', { class: 'mk-others' }, teams.filter((t) => t !== me).map(half))); turn(step); paint();
  return [notice, says,
    shared ? Notice('sample', Chip('sample', 'Shared plan'), ' Someone sent you this link. It isn’t an offer, and nobody has agreed to it. The numbers are worked out again from today’s rosters. ', asMine(shared, me) ? h('button', { type: 'button', class: 'mk-link', on: { click: () => leave(asMine(shared, me)) } }, 'Use it as my draft') : null, ' ', h('button', { type: 'button', class: 'mk-link', on: { click: () => leave(null) } }, 'Put it away')) : null,
    sample ? Notice('sample', Chip('sample'), h('b', null, ' Example'), ` built from ${three ? 'the three' : 'both'} teams’ real rosters${Object.keys(sample.gives[teams[0]].picks).length ? ' and picks' : ''}. It isn’t an offer. Add a player or a pick to start your own, or `, h('button', { type: 'button', class: 'mk-link', id: 'trade-use-sample', on: { click: () => { example = false; change({ ...sample, note: now.note, who: now.who, horizon: now.horizon ?? null }, '#trade-mine'); } } }, 'start from this example'), '. ', h('button', { type: 'button', class: 'mk-link', id: 'trade-hide-sample', on: { click: () => { example = false; change(now, '#trade-mine'); } } }, 'Put it away')) : canShow ? h('p', { class: 'mk-dim' }, 'Choose a team, then add players and picks from each side. ', h('button', { type: 'button', class: 'mk-link', id: 'trade-see-sample', on: { click: () => { example = true; change(now, '#trade-use-sample'); } } }, 'See an example')) : null,
    Saved({ snapshot, me, draft, words, set }),
    gone.length ? Notice('sample', `Taken out of this trade: ${gone.map((x) => `${words.ref(x.ref)}, no longer with ${nameOf(x.team)}`).join('; ')}.`) : null,
    draft.left && !draft.counterOf && own ? Notice('sample', `${plural(draft.left, 'part')} of the old offer couldn’t be put in here, so check it on MFL.`) : null,
    draft.counterOf && own ? Counter({ draft, words }) : null, own && saved ? Head(`Saved draft with ${teams.slice(1).map(nameOf).join(' and ')}`, `saved ${when(saved.at)} · checked again now`) : null, own && saved ? Changed({ news: changesOf(snapshot, saved), words }) : null,
    stages, war, append(rest, [four, three ? standing : null,
    h('div', { class: 'mk-foot' }, h('span', { class: 'mk-dim' }, 'No trade value or grade, and nothing ever blocks on one.'), Help(['Competitive uses what players have averaged this season, set in the best legal lineup. Players on injured reserve or a taxi squad count only once a trade makes them active. It compares past scoring.',
      'Confirmed room is MFL’s salaries and adjustments. Projected room is worked out here with this trade’s contracts. The league works it out again before anything is sent.', 'A team that trades for a player in the last contract year has four weeks to extend the contract.',
      sample ? `The example is picked by one rule: each team’s highest-paid active player${window.ahead ? ` signed past ${season}` : ''}, the first team’s earliest pick, and the most traded salary allowed.` : null, `${PER_THOUSAND} is season points divided by this season’s salary in thousands. It’s a plain number, not a rating.`])),
    seasons, three ? Together(teams, copy()) : null,
    h('section', { class: 'market-trade-send', 'aria-labelledby': 'trade-send-title' }, h('h3', { class: 'mk-h', id: 'trade-send-title', tabindex: '-1' }, 'Review and send'), h('div', { class: 'mk-sendgrid' }, h('div', null, h('label', { class: 'fo-field', for: 'trade-note' }, 'Note (optional)', note), h('p', { class: 'mk-dim', id: 'trade-note-who' }, 'Everyone can see this note if the trade is accepted.'), three ? null : h('p', { class: 'mk-dim' }, 'The commissioner doesn’t approve trades.')),
      h('div', null, h('p', { class: 'mk-dim', id: 'trade-send-note' }, `${three ? 'Both other teams have to accept. ' : ''}${actionNote(me) ?? 'The league checks the trade before anything is sent.'}`), overBox, error,
        h('div', { class: 'fo-go' }, Button({ label: draft.counterOf ? 'Review counter' : 'Review offer', variant: closed ? undefined : 'pri', describedBy: 'trade-send-note', disabled: !own || isEmpty(draft) || !canStart(me), onClick: review }),
          own && started && !draft.counterOf ? Button({ label: draft.saved ? 'Save changes' : 'Save draft', id: 'trade-save', disabled: isEmpty(draft), onClick: save }) : null,
          plan && !isEmpty(draft) ? Button({ label: 'Add to my plan', variant: closed ? 'pri' : undefined, onClick: () => { bringTrade(me, plan); location.hash = planHref('trade'); } }) : null,
          three ? null : copy(),
          own && started ? Button({ label: draft.counterOf ? 'Stop this counter' : 'Clear trade', onClick: () => { asked().forEach((k) => opened.delete(k)); step = 'mine'; reset(); } }) : null),
        plan && legs(draft).some((l) => l.salary) && !window.money ? h('p', { class: 'mk-dim' }, `The plan starts in ${season + 1}, so it leaves out traded salary that counts in ${season}.`) : null)))]), always].filter(Boolean);
}
/** The three-team part under the terms: acceptance and execution told apart, what a half-finished trade looks like, the deadline, and sharing. */
function Together(teams, copy) {
  const [a, b, c] = teams.map(nameOf);
  return h('div', { class: 'mk-three' }, h('section', null, Head('Acceptance, then execution'), Facts([['Acceptance', h('div', { class: 'mk-steps' }, Status('Awaiting acceptance', 'info'), Status(`Partial acceptance — awaiting a response from ${c}`, 'info'), Status('Accepted', 'ok'), Status('Rejected'))], ['Execution', h('div', { class: 'mk-steps' }, Status('Completed', 'ok'), Status('Not confirmed', 'warn'), Status('Not changed'), Status('Trade incomplete — processing issue', 'bad'))]]), Dim('The commissioner doesn’t approve trades.')),
    h('section', null, h('h3', { class: 'mk-h' }, 'Example: an incomplete three-team trade ', Chip('sample')), h('ul', { class: 'mk-ck' }, h('li', null, Status('Completed', 'ok'), h('span', null, `Step 1 · ${a} ⇄ ${b} · on MFL’s trade ledger`)), h('li', null, Status('Not changed'), h('span', null, `Step 2 · ${b} ⇄ ${c} · MFL refused, with its reason`))),
      h('p', { class: 'mk-dim' }, 'All three teams are told. The agreed terms are kept, a second submission is blocked, and nothing is reversed automatically. The commissioner only sorts out the processing issue.')),
    h('section', null, Head('At the trade deadline'), h('p', { class: 'mk-dim' }, 'Offers still waiting, or accepted by only one team, can’t be accepted anymore. They stay in your history as ', Status('Expired at deadline — no longer eligible'), '. Your drafts are kept and never sent for you. Make a new offer when trading opens again.'),
      Head('Share this draft'), h('p', { class: 'mk-dim' }, 'A link shows what you’re planning to anyone who has it. Your note is never included.'), copy ? h('div', { class: 'fo-go' }, copy, h('span', { class: 'mk-dim' }, 'asks you to confirm first')) : h('p', { class: 'mk-dim' }, 'Add something to your own draft first.')));
}
/** The link shows what is being planned to anyone who has it, so an owner agrees to that first. */
function share(draft, opener) {
  const link = `${location.origin}${location.pathname}${SHARED}${shareCode(draft)}`, field = h('input', { class: 'field', readonly: true, value: link, 'aria-label': 'Link to this plan', on: { focus: (e) => e.target.select() } }), said = h('p', { role: 'status' });
  openDialog({ title: 'Copy a link to this plan?', returnFocus: opener, body: h('div', { class: 'bid-sheet' }, h('p', null, 'Anyone who has the link can see what you’re planning: the teams, players, picks, traded salary and extensions. You can’t take it back later.'), h('p', { class: 'muted' }, 'Your note is never included, and a link isn’t an offer.'), field, said),
    actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'Copy link', variant: 'pri', keepOpen: true, onClick: async () => { try { await navigator.clipboard.writeText(link); said.textContent = 'Link copied.'; } catch { field.focus(); field.select(); said.textContent = 'This browser didn’t allow copying. The link is selected, so you can copy it yourself.'; } } }] });
}
/** The trade as a Front Office plan move. A plan starts next season, so traded salary that counts this season has no place in it. */
const planFrom = (snapshot, draft) => { const m = toPlan(draft); return m && !tradeWindow(snapshot).money ? { ...m, cs: 0, cg: 0 } : m; };
/** Dollars as an owner types them: "$32,000", "32,000" or "32000". Nothing typed is $0; anything else that isn't a whole amount is NaN and is refused. */
const dollarsIn = (text) => { const t = text.replace(/[$,\s]/g, ''); return t === '' ? 0 : /^\d+$/.test(t) ? Number(t) : NaN; };
function limitText(snapshot, players, amount, money, season, words) {
  const most = salaryLimit(snapshot, players, money), whose = players.length === 1 ? `${lastName(words.who(players[0]))}’s` : 'these players’';
  if (most === null) return ['The most allowed isn’t known: a salary isn’t filled in on MFL.']; if (!most) return ['needs a player with a salary going the same way (taxi squad players don’t count)'];
  const fits = amount === null ? null : Number.isInteger(amount) && amount % SALARY_STEP === 0 && amount <= most, pay = players.length === 1 ? (snapshot.contracts?.rows.find((r) => r.playerId === players[0])?.currentSalary ?? null) : null;
  return [fits === null ? null : Chip(fits ? 'passes' : 'restriction', fits ? 'Passes ≤ 50%' : 'Not allowed'), ` the most allowed is ${moneyExact(most)}: 50% of ${whose} ${pay !== null && !money ? `${moneyExact(pay)} ` : ''}${money ? `${season + 1} ` : ''}salary`].filter(Boolean);
}
/** A counter: what it changes from the offer, and what sending it means. */
function Counter({ draft, words }) {
  const { added, removed, salary, extensions } = draft.first ? counterChanges(draft.first, draft) : { added: [], removed: [], salary: [], extensions: [] }, who = (from) => (from === draft.teams[0] ? 'You send' : 'You get');
  const lines = [...added.map((x) => `Added: ${words.ref(x.ref)} (${who(x.from).toLowerCase()})`), ...removed.map((x) => `Taken out: ${words.ref(x.ref)} (${who(x.from).toLowerCase()})`), ...salary.map((x) => `Traded salary ${who(x.from).toLowerCase()}: ${moneyExact(x.was)} before, ${x.now === null ? 'not filled in' : moneyExact(x.now)} now`), ...extensions.map((x) => `${words.who(x.playerId)} extended by ${x.years === 1 ? 'one year' : 'two years'} first`)];
  return h('div', { class: 'market-trade-counter' }, h('h3', { id: 'trade-counter', class: 'mk-h', tabindex: '-1' }, `Your counter to ${nameOf(draft.teams[1])}`),
    h('p', { class: 'mk-dim' }, `It starts as their offer. Sending it replaces their offer, and they have to accept the new one.${draft.left ? ` ${plural(draft.left, 'part')} of their offer couldn’t be put in here, so check it on MFL.` : ''}`),
    lines.length ? [h('h4', null, 'What you changed'), h('ul', { class: 'kit-lines' }, lines.map((t) => h('li', null, t)))] : h('p', null, 'You haven’t changed anything yet.'));
}
const changeWord = (words) => (c) => (c.what === 'left' ? `${words.ref(c.ref)} is no longer with ${nameOf(c.was)}` : c.what === 'pay' ? `${words.ref(c.ref)}’s salary changed` : `${words.ref(c.ref)}’s contract length changed`);
const Changed = ({ news, words }) => (news.length ? Notice('sample', `${plural(news.length, 'change')} since you saved: ${news.map(changeWord(words)).join('; ')}. The checks ran again.`) : null);
/** Drafts saved in this browser, each with what the league has changed since. */
function Saved({ snapshot, me, draft, words, set }) {
  const list = savedDrafts(me); if (!list.length) return null;
  const line = (d) => d.teams.slice(1).map(nameOf).join(' and '), sends = (d, t) => [...Object.keys(d.gives[t].players).map(words.who), ...Object.keys(d.gives[t].picks).map(pickLabel)].join(', ') || 'nothing';
  const open = (x) => { const { draft: next, gone } = stillHeld(snapshot, x.draft); set(next, '#trade-partner', { gone }); };
  const remove = (x, opener) => openDialog({ title: 'Delete this draft?', returnFocus: opener, body: h('p', null, `Your saved trade with ${line(x.draft)} is removed from this browser.`), actions: [{ label: 'Keep it', reason: 'cancel' }, { label: 'Delete draft', variant: 'pri', onClick: () => { removeSaved(me, x.id); set(draft.saved === x.id ? { ...draft, saved: undefined } : draft, '#trade-partner'); } }] });
  return h('details', { class: 'market-saved' }, h('summary', null, `Saved drafts (${list.length})`), h('p', { class: 'mk-dim' }, 'Saved in this browser only. No other team can see them, and they are never sent for you. Opening one checks it against today’s rosters.'),
    h('ul', null, list.map((x) => { const news = changesOf(snapshot, x); return h('li', null, h('div', null, h('strong', null, `With ${line(x.draft)}`), h('small', { class: 'mk-dim' }, `Saved ${when(x.at)}`), h('span', { class: 'gd-block' }, `You send ${sends(x.draft, me)}`), news.length ? h('span', { class: 'gd-block bid-error' }, `Changed since: ${news.map(changeWord(words)).join('; ')}.`) : null),
      h('div', { class: 'fo-go' }, h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `Open the draft with ${line(x.draft)}`, on: { click: () => open(x) } }, draft.saved === x.id ? 'Reopen' : 'Open'), h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `Delete the draft with ${line(x.draft)}`, on: { click: (e) => remove(x, e.currentTarget) } }, 'Delete'))); })));
}
