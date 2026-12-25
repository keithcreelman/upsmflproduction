// My bids: the approved bid plan. Left, this owner's groups in order: what MFL has, and changes kept in this browser until they are sent. Right, how the plan can end,
// what is still open, and the checks. Bids are private: read only for the signed-in owner. A plan that isn't there is shown as a marked example, never as anyone's.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { DataTable } from '../table/table.js';
import { StatePanel } from '../state/state.js';
import { Button } from '../controls/controls.js';
import { moneyExact, timeLabel, dateLabel, plural } from '../../format/index.js';
import { POSITION_NAMES } from '../statistics/parts.js';
import { playerIndex, matchesPlayer, playerName } from '../../data/player_index.js';
import { rosterLimit, ofLimit } from '../../data/roster_limit.js';
import { officeTeam } from '../../data/cap_team.js';
import { bidRange, chosenResult, sharedDrops } from '../../data/bid_outcomes.js';
import { planOf, openDrafts, nextGroup, waysToEnd, planChecks, plain, same } from '../../data/bid_plan.js';
import { pastBids } from '../../data/bid_history.js';
import { runAfter } from '../../data/market_facts.js';
import { nowOr } from '../../data/today.js';
import { whose } from '../../core/whose.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { startAction, canStart, canSend, actionNote, liveRead, askLeague, session } from '../kit/act.js';
import { wordsFor } from './trade_parts.js';
import { Rules } from './trade_looks.js';
import { Chip, Status, Notice, Facts, Dim, Help, Head, AddLine } from './bits.js';
import { bidGroups, bidState, label, limitsOf, reviewGroup, openEditSheet } from './bids.js';
import { bidDrafts, keepDrafts, seenBids, rememberBids, forgetPast } from './bid_drafts.js';
import { samplePlan } from './bid_sample.js';

const DAY = 86400, FEW = 8, RUNS = 5;
const STATUSES = [['Draft', 'warn', 'Only in this browser. Never sent by itself.'], ['Submitted', 'info', 'MFL has the group. It isn’t an acquisition.'], ['Submission not confirmed', 'warn', 'MFL’s answer was lost. UPS checks before anything is sent again.'],
  ['Processing', 'info', 'The run has started. Edits are closed.'], ['Won', 'ok', 'MFL’s transactions show the award.'], ['Not won', 'quiet', 'No award for this group. No reason is made up.'], ['Canceled', 'quiet', 'You canceled the group. MFL holds no players for it.']];
const NOW = { submitted: ['Submitted', 'info'], changed: ['Changes not sent', 'warn'], draft: ['Draft', 'warn'] };
const muted = (t) => h('span', { class: 'muted' }, t);

export function MyBids(snapshot, me) {
  const root = h('div', { class: 'bid-plan' }), index = playerIndex(snapshot), at = { snapshot, franchiseId: me, index }, words = wordsFor(at), name = (id) => label(index, id), team = officeTeam(snapshot, me), most = rosterLimit(snapshot), money = bidState(snapshot, me);
  const own = canStart(me) && session().signedIn, may = own || whose() === null, clock = () => nowOr(Date.parse(`${snapshot.snapshotDate}T16:00:00Z`)) / 1000, run = runAfter(clock()), finals = snapshot.calendar?.rows.find((r) => r.season === index.season && r.key === 'finals')?.start ?? null, over = finals !== null && run > Date.parse(finals) / 1000 + 5 * DAY;
  const phone = globalThis.innerWidth < 600, chosen = {};   // a phone has room for the player and the buttons: the order, the bid and the drop go with the name
  let saved = [], readAt = null, limits = limitsOf(null), window = null, drafts = may ? bidDrafts(me) : {}, kept = true;

  const plan = () => planOf(saved, drafts);
  function keep(group, picks, focus) {
    const now = saved.find((g) => g.group === group)?.picks ?? []; if (picks === null || same(picks, now)) delete drafts[group]; else drafts[group] = { picks: plain(picks), base: drafts[group]?.base ?? plain(now) };
    kept = keepDrafts(me, drafts); draw(focus);
  }
  const signIn = (e) => startAction({ id: 'waiver_bids', opener: e.currentTarget });
  const again = () => Button({ label: 'Read my bids again', onClick: () => read(true) }), find = () => h('a', { class: 'ubtn', href: '#/market/free-agents' }, 'Find a free agent');
  const names = (ids) => { const pos = new Set(ids.map((id) => index.byId.get(String(id))?.pos ?? null)); const [one] = pos; const n = one && pos.size === 1 ? POSITION_NAMES[one] ?? one : null; return n ? n[0].toUpperCase() + n.slice(1) : null; };

  // ---------- one group ----------
  function Group({ group, saved: mfl, picks, state, moved }, example) {
    const changed = state === 'changed', [word, tone] = changed && !picks.length ? ['Cancellation not sent', 'warn'] : NOW[state], was = (p) => (changed ? mfl.find((x) => x.add === p.add) : null), drops = (id) => (id ? name(id) : 'No one'), kind = names(picks.map((p) => p.add));
    const bidWas = (r) => (was(r) && was(r).amount !== r.amount ? moneyExact(was(r).amount) : null), dropWas = (r) => (was(r) && was(r).drop !== r.drop ? drops(was(r).drop) : null);
    const act = (text, say, i, go, disabled = false, to = i) => h('button', { type: 'button', class: 'ubtn sm', disabled: disabled || null, 'aria-label': `${say} ${name(picks[i].add)}`, 'data-bid': `${group}-${say}-${i}`, on: { click: (e) => go(plain(picks), `[data-bid="${group}-${say}-${to}"]`, e.currentTarget) } }, text);
    const swap = (l, a, b) => { [l[a], l[b]] = [l[b], l[a]]; return l; };
    const drop = (r) => { const p = r.drop ? index.byId.get(r.drop) : null; return r.drop ? [h('span', null, drops(r.drop)), Dim([p?.pos, p?.contract ? moneyExact(p.contract.currentSalary) : null].filter(Boolean).join(' · ') || 'Not on your roster')] : [muted('None'), most.limit !== null && team.counts.active < most.limit ? Dim('uses an open spot') : null]; };
    const table = () => DataTable({ caption: `Bids in group ${group}, in order`, tableClass: 'dt-text', rows: picks.map((p, i) => ({ ...p, i })), columns: [phone ? null : { key: 'i', label: 'Order', num: true, render: (r) => String(r.i + 1) },
      { key: 'add', label: phone ? 'Your bids, in order' : 'Player', id0: true, render: (r) => [phone ? h('span', { class: 'gd-block' }, `${r.i + 1}.`) : null, words.item(`p${r.add}`, { pay: false }), phone ? h('small', { class: 'gd-block bid-row-more' }, `Bids ${moneyExact(r.amount)}`, bidWas(r) ? `, was ${bidWas(r)}` : '', h('br'), r.drop ? `Drops ${drops(r.drop)}` : 'Drops no one', dropWas(r) ? `, was ${dropWas(r)}` : '') : null] },
      phone ? null : { key: 'amount', label: 'Bid', sub: `${index.season} salary if won`, num: true, render: (r) => [moneyExact(r.amount), bidWas(r) ? h('small', { class: 'muted gd-block' }, `was ${bidWas(r)}`) : null] }, phone ? null : { key: 'drop', label: 'Drop if won', render: (r) => { const [named, ...rest] = drop(r); return [named, dropWas(r) ? h('small', { class: 'muted gd-block' }, `was ${dropWas(r)}`) : null, ...rest]; } },
      example ? null : { key: 'go', label: 'Change', render: (r) => h('span', { class: 'fo-go bid-row-go' }, act('Edit', 'Edit the bid on', r.i, (l, f, opener) => openEditSheet(at, group, l[r.i], opener, (v) => { l[r.i] = { ...l[r.i], ...v }; keep(group, l, f); })),
        act('Up', 'Move up', r.i, (l, f) => keep(group, swap(l, r.i - 1, r.i), f), r.i === 0, Math.max(0, r.i - 1)), act('Down', 'Move down', r.i, (l, f) => keep(group, swap(l, r.i, r.i + 1), f), r.i === picks.length - 1, r.i + 1), act('Remove', 'Remove', r.i, (l, f) => { l.splice(r.i, 1); keep(group, !l.length && state === 'draft' ? null : l, f); })) }].filter(Boolean) });
    const link = (text, onClick, aria) => h('button', { type: 'button', class: 'mk-link', 'aria-label': aria ?? null, on: { click: onClick } }, text);
    return h('section', { class: 'bid-group', 'aria-labelledby': `bid-group-${group}` }, h('div', { class: 'bid-gh' }, h('h3', { id: `bid-group-${group}`, tabindex: '-1' }, `Group ${group} `, Status(example ? 'Example' : word, example ? 'quiet' : tone)),
      h('span', { class: 'mk-dim' }, [kind, example ? null : state === 'draft' ? `${kept ? 'in this browser' : 'on this screen only'} · not sent` : readAt ? `read from MFL ${timeLabel(readAt)}` : null].filter(Boolean).join(' · '))),
      picks.length ? table() : h('p', { class: 'muted' }, 'Nothing left in this group. Review to cancel it on MFL.'), moved ? h('p', { class: 'bid-error' }, 'This group changed on MFL after you started. Undo your changes to see what MFL has.') : null,
      changed ? h('p', { class: 'mk-dim' }, 'Until you send this, MFL keeps the bids it has now.') : null,
      example ? null : AddLine(link('+ Add a player', (e) => pick(group, e.currentTarget), `+ Add a player to group ${group}`), state === 'submitted' ? link('Cancel group', (e) => send(group, [], e.currentTarget)) : link(changed ? 'Undo changes' : 'Delete draft', () => keep(group, null, changed ? `#bid-group-${group}` : '#bid-new'))));
  }
  /** Finds a free agent for a group, then asks for the amount and the drop. The bid joins the end of the group in this browser. */
  function pick(group, opener) {
    const has = new Set((plan().find((g) => g.group === group)?.picks ?? []).map((p) => p.add)), list = h('ul', { class: 'bid-find' }), said = h('p', { class: 'muted', role: 'status' });
    const show = (q) => { const hits = index.players.filter((p) => !p.franchiseId && p.name && !has.has(p.id) && matchesPlayer(p, q)).sort((a, b) => (b.recentPPG ?? -Infinity) - (a.recentPPG ?? -Infinity) || playerName(a).localeCompare(playerName(b)));
      said.textContent = hits.length > FEW ? `${plural(hits.length, 'free agent')}. The first ${FEW} are shown, highest recent points per game first.` : plural(hits.length, 'free agent');
      list.replaceChildren(...hits.slice(0, FEW).map((p) => h('li', null, h('button', { type: 'button', class: 'mk-link', on: { click: () => { sheet.close('go'); openEditSheet(at, group, { add: p.id, amount: limits.least, drop: '' }, opener, (v) => keep(group, [...(plan().find((g) => g.group === group)?.picks ?? []), { add: p.id, ...v }], `#bid-group-${group}`), `Bid on ${playerName(p)}`); } } }, playerName(p)), h('span', { class: 'mk-dim' }, [p.pos, p.team, p.recentPPG === null ? null : `${p.recentPPG.toFixed(1)} recent PPG`].filter(Boolean).join(' · '))))); };
    const field = h('input', { class: 'field', id: 'bid-find', type: 'search', autocomplete: 'off', on: { input: (e) => show(e.target.value) } }), sheet = openDialog({ title: `Add a player to group ${group}`, returnFocus: opener, initial: '#bid-find', body: h('div', { class: 'bid-sheet' }, h('label', { class: 'fo-field', for: 'bid-find' }, 'Free agent', field), said, list), actions: [{ label: 'Cancel', reason: 'cancel' }] }); show('');
  }
  async function send(group, picks, opener) {
    const dialog = await reviewGroup(at, group, picks, opener, saved.find((g) => g.group === group)?.picks ?? []); if (!dialog?.close || !canSend()) return;
    const close = dialog.close; dialog.close = (reason) => { close(reason); if (root.isConnected) read(true); };
  }

  // ---------- how it can end, and the checks ----------
  /** What the drops in one result cost, by the season each is charged to. A price nobody knows is said, never left out. */
  function charges({ drops }) {
    if (!drops.length) return 'No drops'; const rows = drops.map((id) => team.rows.find((x) => x.id === id)); if (rows.some((x) => !x || x.cut.cost === null || (x.cut.cost > 0 && !x.chargeSeason))) return 'Not known';
    const paid = rows.filter((x) => x.cut.cost > 0), seasons = [...new Set(paid.map((x) => x.chargeSeason))].sort(); return seasons.map((y) => `${moneyExact(paid.filter((x) => x.chargeSeason === y).reduce((n, x) => n + x.cut.cost, 0))} in ${y}`).join(', ') || 'None';
  }
  const chargesOf = (results) => { const all = new Set(results.map(charges)); return all.size === 1 ? [...all][0] : 'Depends on who wins'; };
  const roomOf = (v) => (v < 0 ? h('strong', { class: 'mk-bad' }, `${moneyExact(-v)} over`) : moneyExact(v)), span = ([a, b], f) => (a === b ? f(a) : [f(a), ' to ', f(b)]), who = (r) => (r.wins.length ? r.wins.map((w) => `${name(w.add)} (group ${w.group})`).join(', ') : 'Nobody');
  function Outlook(groups, example) {
    const live = groups.filter((g) => g.picks.length), out = h('div', { role: 'status' }), node = h('section', { class: 'bid-outlook', 'aria-labelledby': 'bid-outlook' }), checks = h('div'), open = h('div');
    const paint = () => {
      const { rows, many } = waysToEnd(live, money), range = bidRange(live, money), mine = chosenResult(live, chosen, money), list = rows.map((r) => ({ ...r, what: { none: 'Nothing won', one: `Group ${r.group} only`, all: r.count === 2 ? 'Both groups' : `All ${r.count} groups`, first: 'First choices win' }[r.kind], note: r.kind === 'first' ? who(r.results[0]) : null, on: r.kind === 'first' })), one = (what, r, on) => ({ what, note: who(r), players: [r.players, r.players], room: r.room === null ? null : [r.room, r.room], results: [r], on });
      if (range.ok && range.lowest.room !== range.highest.room) list.push(one('Least cap room', range.lowest), one('Most cap room', range.highest)); if (Object.values(chosen).some(Boolean) && !mine.clash) list.push(one('The result you pick', mine, true));
      out.replaceChildren(...[range.ok ? null : h('p', null, range.reason === 'many' ? 'There are too many ways these bids can end to work out the range. Pick a result below.' : 'Your cap room or the cost of a drop isn’t known, so the range can’t be worked out.'),
        DataTable({ caption: 'Ways your bids can end', tableClass: 'dt-text', rows: list, rowClass: (r) => (r.on ? 'mk-on' : null), columns: [{ key: 'what', label: 'Possible outcome', id0: true, render: (r) => [r.on ? h('strong', null, r.what) : r.what, r.note ? Dim(r.note) : null] }, { key: 'players', label: 'Active roster', num: true, render: (r) => (r.players[0] === r.players[1] ? ofLimit(r.players[0], most) : `${r.players[0]} to ${ofLimit(r.players[1], most)}`) },
          { key: 'room', label: `${index.season} cap room`, num: true, render: (r) => (r.room === null ? muted('Not known') : span(r.room, roomOf)) }, { key: 'cost', label: 'Drop penalty', render: (r) => chargesOf(r.results) }] }),
        mine.clash ? h('p', { class: 'bid-error' }, mine.clash.kind === 'add' ? `${name(mine.clash.id)} can be won only once. Pick someone else in one of the groups.` : `${name(mine.clash.id)} can be dropped only once, so only one of these bids can win.`) : null,
        many ? h('p', { class: 'mk-dim' }, 'There are too many ways for every group to win to show as one row.') : null,
        ...sharedDrops(live).map((s) => h('p', { class: 'mk-dim' }, `${name(s.id)} is the drop for ${s.bids.map((b) => `${name(b.add)} (group ${b.group})`).join(' and ')}. A player can be dropped only once, so when one of these wins, the rest are skipped.`))].filter(Boolean));
      const drops = [...new Set(live.flatMap((g) => g.picks.map((p) => p.drop)).filter(Boolean))], blind = drops.filter((d) => { const r = team.rows.find((x) => x.id === d); return !r || r.cut.cost === null; });
      open.replaceChildren(Facts([['Unresolved', [blind.length ? h('div', null, `${blind.map(name).join(', ')}: drop penalty not known. It is never counted as ${moneyExact(0)}.`) : null, h('div', null, `${index.season + 1} room `, Chip('provisional')), Dim('Drop penalties charged to that season and not yet posted aren’t in any figure here.')]]]));
      checks.replaceChildren(...Rules(planChecks(live, { at: money, limits, roster: new Set(index.players.filter((p) => p.franchiseId === me && p.rosterStatus === 'ROSTER').map((p) => p.id)), most, name, money: moneyExact, window })));
    };
    const menus = example ? null : h('div', { class: 'fo-controls' }, live.map((g) => { if (!g.picks.some((p) => p.add === chosen[g.group])) delete chosen[g.group]; const id = `bid-pick-${g.group}`, menu = h('select', { class: 'field', id, on: { change: (e) => { chosen[g.group] = e.target.value; paint(); } } }, h('option', { value: '' }, 'Nobody'), g.picks.map((p) => h('option', { value: p.add }, `${name(p.add)}, ${moneyExact(p.amount)}`))); menu.value = chosen[g.group] ?? ''; return h('label', { class: 'fo-field', for: id }, `Group ${g.group} wins`, menu); }));
    const unsent = groups.filter((g) => g.state !== 'submitted'), several = unsent.filter((g) => g.state === 'changed').length > 1;
    node.append(h('h3', { id: 'bid-outlook', class: 'mk-h' }, 'What your bids can do ', Chip('calculated')), out, h('p', { class: 'mk-dim' }, 'Your open spots and each drop count once. Nobody knows which bids will win.'), ...(menus ? [Dim('Try a result'), menus] : []), open, Head('Checks'), checks);
    if (!example) node.append(h('div', { class: 'bid-send' }, unsent.length ? h('div', { class: 'fo-go' }, unsent.map((g) => Button({ label: g.state === 'draft' ? `Submit group ${g.group}` : several ? `Review changes to group ${g.group}` : 'Review changes', variant: 'pri', disabled: !own, onClick: (e) => send(g.group, g.picks, e.currentTarget) }))) : null,
      h('p', { class: 'mk-dim' }, 'Submitting isn’t acquiring: results come after the run.')));
    askLeague(me, 'cutPrices', {}, paint); paint(); return node;
  }

  // ---------- after the run ----------
  function Past() {
    const now = clock(), through = Math.floor((snapshot.live?.moves ?? Date.parse(snapshot.sourceCommitUtc)) / 1000), runs = may ? pastBids(seenBids(me), { moves: snapshot.transactions?.rows ?? null, franchiseId: me, now, through }) : [], tell = { won: ['Won', 'ok'], not: ['Not won', 'quiet'], unknown: ['Not known yet', 'warn'] };
    const row = (x) => h('li', null, h('strong', null, `${dateLabel(x.run * 1000)}, ${timeLabel(x.run * 1000)}`), x.groups.map((g) => h('div', null, Status(...tell[g.state]), ` Group ${g.group}: ${g.picks.map((p) => `${name(p.add)} ${moneyExact(p.amount)}${p.won ? ' (won)' : ''}`).join(', ')}`)));
    return h('section', { class: 'bid-past', 'aria-labelledby': 'bid-past' }, Head('Your past bids', 'this browser only', 'bid-past'), h('p', { class: 'mk-dim' }, 'Your bids as this browser last read them before each run. They are kept here only, never on a server.'),
      runs.length ? [h('ul', { class: 'kit-lines' }, runs.slice(0, RUNS).map(row)), runs.length > RUNS ? h('details', { class: 'mk-passed' }, h('summary', null, `${plural(runs.length - RUNS, 'earlier run')}`), h('ul', { class: 'kit-lines' }, runs.slice(RUNS).map(row))) : null,
        Button({ label: 'Clear past bids', onClick: (e) => openDialog({ title: 'Clear your past bids?', returnFocus: e.currentTarget, body: h('p', null, 'They are removed from this browser and can’t be brought back. Bids waiting on MFL aren’t touched.'), actions: [{ label: 'Keep them', reason: 'cancel' }, { label: 'Clear past bids', variant: 'pri', onClick: () => { forgetPast(me, now); draw('#bid-past'); } }] }) })] : h('p', { class: 'muted' }, 'No past bids are kept in this browser yet.'));
  }

  // ---------- the page ----------
  function draw(focus) {
    const groups = plan(), example = !groups.length, team0 = franchiseById(me).name, shown = example ? samplePlan(index, me, { run, least: limits.least, open: most.limit === null ? null : Math.max(0, most.limit - team.counts.active) }).map((g) => ({ ...g, saved: null, state: 'draft', moved: false })) : groups, next = may && !over ? nextGroup(groups, limits.groups) : null, note = actionNote(me);
    const when = `${dateLabel(run * 1000)}, ${timeLabel(run * 1000)}`, moved = groups.some((g) => g.state !== 'submitted');
    root.replaceChildren(...[
      !canStart(me) && note ? Notice('info', note) : !own ? Notice('info', h('b', null, 'Sign in to see your bids. '), 'This page shows your bids only to you. ', h('button', { type: 'button', class: 'mk-link', on: { click: signIn } }, 'Sign in with MFL')) : null,
      over ? Notice('stop', 'Bidding is over for the season.') : null,
      example ? Notice('sample', Chip('sample'), h('b', null, ' Example plan'), ` from real free agents and ${team0}’s real roster. Bid plans are private, so this isn’t ${team0}’s plan.`, own ? ' You have no bids in.' : '') : null,
      moved && !kept ? Notice('sample', 'This browser won’t keep your changes. They last until you leave the page.') : null,
      h('div', { class: 'mk-two bid-two' }, h('div', { class: 'bid-groups' }, Head(over ? 'Bid plan' : `Bid plan for the ${when} run`, over ? null : 'edits close when the run starts'), ...shown.map((g) => Group(g, example)),
        next ? h('button', { type: 'button', class: 'mk-link', id: 'bid-new', on: { click: (e) => pick(next, e.currentTarget) } }, example ? '+ Start my own plan' : '+ New group') : null,
        h('div', { class: 'mk-foot' }, h('span', { class: 'mk-dim' }, 'Order decides within a group; you win at most one player per group.'), Help(['The first player on a group’s list who is still available is the one you win, whatever the amounts. The order of the groups doesn’t matter.', 'A winning bid is the player’s salary for this season, on a one-year contract.', 'Changes here stay in this browser until you review and send them. MFL keeps the bids it has until then.',
          example ? 'The example is picked by one rule: the two linebackers and two receivers with the highest recent points per game, each at the smallest bid. When the roster is full, each group drops one of the lowest-paid active players. It isn’t advice.' : null])),
        own ? h('p', { class: 'mk-dim' }, [readAt ? `Read from MFL at ${timeLabel(readAt)}.` : null, note].filter(Boolean).join(' ')) : null, h('div', { class: 'fo-go' }, find(), own ? again() : null)),
      shown.length ? Outlook(shown, example) : null),
      h('div', { class: 'mk-two bid-after' }, h('section', null, Head('Bid statuses'), Facts(STATUSES.map(([s, tone, text]) => [Status(s, tone), text])), h('p', { class: 'mk-dim' }, 'Bids have no commissioner step. This page shows your bids only to you.')),
        h('div', null, h('p', { class: 'mk-dim' }, 'After the run, the awards are in ', h('a', { class: 'ulink', href: '#/market/results' }, 'Results'), '.'), Past()))].filter(Boolean));
    if (focus) (root.querySelector(`${focus}:not([disabled])`) ?? root.querySelector(`#${focus.match(/^\[data-bid="(\d+)/) ? `bid-group-${focus.match(/^\[data-bid="(\d+)/)[1]}` : 'bid-new'}`))?.focus();
  }
  async function read(force) {
    root.replaceChildren(StatePanel({ kind: 'loading', title: 'Reading your bids…' }));
    const [r, now] = await Promise.all([liveRead('myBids', {}, force ? { force: true } : undefined), liveRead('addsNow')]), groups = bidGroups(r);
    if (!groups) return root.replaceChildren(StatePanel({ kind: 'empty', title: 'Your bids didn’t load', body: r?.why || 'Try again in a minute.' }), again());
    saved = groups.filter((g) => g.picks.length).map((g) => ({ group: g.group, picks: plain(g.picks) })); readAt = r.readAt; limits = limitsOf(now); window = now?.state === 'ready' ? now.data.window : null;
    drafts = openDrafts(saved, bidDrafts(me)); kept = keepDrafts(me, drafts); rememberBids(me, { run: runAfter(clock()), groups: saved, seen: Math.floor(clock()) }); return draw();
  }
  if (own) read(false); else draw();
  return [root];
}
