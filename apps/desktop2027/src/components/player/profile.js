// The one player profile. Front Office, Game Day, Players, Market and search all open it the same way:
//   openPlayerProfile(playerId, opener, { snapshot, onClose, tab })   -> { close(reason) }, or null when there is no league data or no such player
// It opens as Quick look beside the page, as a window when the screen is narrow or another window is open, and as a full page at #/player/<id>/<section>.
// The buttons save a star or a comparison pick in this browser, go to a page, or start an action that fits the player through startAction (kit/act.js),
// which checks it and shows the review. What fits comes from Front Office's own list and the league's answer on free agents, never from here.
import {followState} from '../../core/view_state.js';
import { h, uid, $, $$ } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { SavedLine } from '../kit/saved.js';
import { defineScreen } from '../../core/tier.js';
import { announce, releaseAnnouncement } from '../../core/announcer.js';
import { franchise as viewingFranchise } from '../../core/app_state.js';
import { drawnAgain, openDialog } from '../dialog/dialog.js';
import { StatePanel } from '../state/state.js';
import { LEAGUE as LOCAL_STANDINGS } from '../../data/league_now.js';
import { playerIndex, playerName, contractText, ROSTER_STATUS } from '../../data/player_index.js';
import { officeTeam } from '../../data/cap_team.js';
import { thenPays } from '../../data/contract_text.js';
import { nextGames, opponentText } from '../../data/player_stats.js';
import { leaguePlayerPage, espnPlayerPage, xProfile, highlightsSearch } from '../../data/league_links.js';
import { leagueNow } from '../../live/league_clock.js';
import { dateLabel, moneyExact } from '../../format/index.js';
import { Page } from '../../screens/shared.js';
import { sectionSlug, sectionHref } from '../kit/kit.js';
import { startAction, canStart, actionNote, askCutWindow, onCutChange } from '../kit/act.js';
import { starts } from '../front_office/starts.js';
import { AcquireButton, addsLine, watchAdds } from '../market/add.js';
import { viewHref, tradeHref } from '../market/trade_math.js';
import { AWAY } from '../../data/watch_store.js';
import { watchlist, comparison, COMPARE_LIMIT } from './parts.js';
import { Hero, Panel, Face, InjuryCode, InjuryWords } from './portrait.js';
import { factsFor, dataOf, ask } from './facts.js';
import { TABS, body, teamName, careerOnly } from './sections.js';
import { inHistory } from '../../data/contract_history.js';
export { injuryLine, coverageLine } from './sections.js';
import { openDock, roomForDock } from './dock.js';
import { LiveLine } from '../game_day/live_line.js';
import { markSlides } from '../kit/slide.js';
import { halfUpText } from '../../data/half_up.js';

const LONG = { extend: (b) => `Extend ${b.label}`, mym: (b) => `MYM, ${b.label}` };
const spelled = (row, a, season) => starts(row, a, season).map((b) => ({ ...b, full: LONG[a.key]?.(b) ?? b.label }));
/** What the viewing team can start for its own player now: Front Office's buttons, with the ones that ask a length spelled out. */
export function ownActions(snapshot, franchiseId, playerId) {
  if (!snapshot.contracts) return [];
  const team = officeTeam(snapshot, franchiseId), row = team.rows.find((r) => r.id === String(playerId));
  return (row?.actions ?? []).filter((a) => a.state === 'now').flatMap((a) => spelled(row, a, team.season).map(({ full, ...b }) => ({ ...b, label: full })));
}

// ---------- what is remembered ----------
const saved = { get tab() { const t = store.get('player.tab'); return TABS.includes(t) ? t : null; }, set tab(t) { store.set('player.tab', t); } };
const inFrontOffice = () => /^#\/front-office\b/.test(location.hash);
/** Contract first in Front Office, Overview everywhere else, until the owner picks a section; then that one, everywhere. */
export const firstTab = (frontOffice = inFrontOffice()) => saved.tab ?? (frontOffice ? 'Contract' : 'Overview');
const view = { period: 'Regular season', mode: 'Points', week: null, season: null, log: 'Statistics', sort: { key: 'week', dir: 'desc' }, openWeek: null };   // the same for every player this visit
followState('player-page', view);
let menuOpen = null;                                                       // the view whose Actions menu is open
globalThis.document?.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !menuOpen) return; e.stopImmediatePropagation(); e.preventDefault(); menuOpen.toggleMenu(false); }, true);
globalThis.document?.addEventListener('click', (e) => { if (menuOpen && !e.composedPath().some((n) => n.classList?.contains('pp-menu'))) menuOpen.toggleMenu(false, false); });

/** Redraws inside root and puts focus, open details and the scroll position back where they were. */
function keepPlace(root, scroller, draw) {
  const words = (n) => `${n.tagName}|${n.getAttribute('aria-label') ?? n.dataset.fk ?? n.textContent}`, on = root.contains(document.activeElement) ? document.activeElement : null, same = on ? $$(on.tagName, root).filter((n) => words(n) === words(on)) : [];
  const key = on && words(on), nth = same.indexOf(on), open = $$('details[open] > summary', root).map((n) => n.textContent), at = scroller?.scrollTop;
  draw();
  $$('details > summary', root).forEach((n) => { if (open.includes(n.textContent)) n.parentElement.open = true; });
  if (scroller) scroller.scrollTop = at;
  if (on) { const again = $$(on.tagName, root).filter((n) => words(n) === key && !n.disabled); (again[Math.min(nth, again.length - 1)] ?? $('.pp-nm[tabindex]', root) ?? root).focus({ preventScroll: true }); }
}

/** One player's page, drawn into root. kind: 'panel' (Quick look) or 'full'. */
function ProfileView({ kind, id, tab = null, snapshot, neighbors, tools, onTab, openAnother, leave, back }) {
  const root = h('div', { class: `pp pp-${kind}`, tabindex: '-1' }), full = kind === 'full', nameId = full ? 'ups-h1' : uid('pp-name'), panelId = uid('pp-panel');
  const me = () => viewingFranchise().id, v = { root, id: String(id), tab, menu: false };
  const snap = () => (snapshot && snapshot !== v.league ? snapshot : LOCAL_STANDINGS); v.league = LOCAL_STANDINGS;
  const current = () => v.tab ?? firstTab(full ? false : undefined);
  let queued = false;
  const news = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; if (root.isConnected) redraw(); }, 40); };
  const scroller = () => (full ? null : root);
  const redraw = () => keepPlace(root, scroller(), draw);
  onCutChange(() => redraw(), root);   // the Actions menu never keeps offering a cut that has closed
  function go(href) { leave?.('go'); if (location.hash === href) { history.replaceState(null, ''); dispatchEvent(new HashChangeEvent('hashchange')); } else location.hash = href; }
  async function start(b, opener) {
    const before = LOCAL_STANDINGS, dialog = await startAction({ id: b.id, args: b.args, estimate: b.estimate, opener }); if (!dialog) return;
    const close = dialog.close; dialog.close = (reason) => { close(reason); if (LOCAL_STANDINGS !== before) redraw(); };   // the league was read again
  }
  function choose(t, focus) { v.tab = t; saved.tab = t; onTab?.(t); draw(); const s = scroller(), bar = $('.pp-bar', root); if (s) s.scrollTop = Math.min(s.scrollTop, bar.offsetTop); if (focus) $(`#pp-t-${sectionSlug(t)}`, root)?.focus({ preventScroll: true }); }
  function draw() {
    drawnAgain(root); const league = snap(), index = playerIndex(league), p = index?.byId.get(v.id);
    if (!p) return root.replaceChildren(h('div', { class: 'pp-sheet' }, StatePanel({ kind: 'unavailable', title: 'This player isn’t in the league data right now.' })));
    const tab_ = current(), facts = factsFor(p, index, news, { whole: view.period === 'All weeks' }), bio = facts.who;
    askCutWindow();
    const row = p.franchiseId && league.contracts ? officeTeam(league, p.franchiseId).rows.find((r) => r.id === p.id) : null;
    const x = { p, index, snapshot: league, me: me(), view, facts, full, redraw, start, tab: (t) => choose(t, true), open: openAnother, starts: (r, a) => spelled(r, a, index.contractSeason), leave: go,
      compareTop: (others) => { const picks = comparison(me()); picks.clear(); [p, ...others].forEach((q) => picks.add(q.id)); go(sectionHref('players', 'Compare')); } };
    const next = nextGames(p, dataOf(facts.games), dataOf(facts.allowed), index.through, leagueNow())[0], mine = p.franchiseId === me(), status = p.franchiseId ? (p.rosterStatus === 'ROSTER' ? (mine ? 'your player' : 'active roster') : ROSTER_STATUS[p.rosterStatus]?.toLowerCase()) : 'available';
    const about = [bio?.age != null ? `Age ${bio.age}` : null, bio?.height, bio?.weight ? `${bio.weight} lb` : null, bio?.college, bio?.draft ? `NFL draft: ${bio.draft}` : null].filter(Boolean).join(' · ');
    const deal = p.contract ? `${moneyExact(p.contract.currentSalary)}${thenPays(p.contract, index.contractSeason, moneyExact)}, ${contractText(p.contract)}, through ${p.contract.endSeason}` : p.franchiseId ? 'No contract recorded' : 'No UPS contract', owner = p.franchiseId ? teamName(p.franchiseId) : 'Free agent';
    const fact = (value, small, cls = '') => h('span', { class: `pp-f ${cls}`.trim() }, h('b', null, value), h('small', null, small));
    const overview = tab_ === 'Overview', compact = full && !overview, list = neighbors(p.id), inList = list.at >= 0 && list.ids.length > 1, move = (d) => { const to = list.ids[list.at + d]; if (to) openAnother(to, true); };
    const stepper = (label, d, text) => h('button', { type: 'button', class: 'ubtn pp-step-by', disabled: !list.ids[list.at + d] || list.at < 0, 'aria-label': label, on: { click: () => move(d) } }, text);
    const steps = () => (inList ? [stepper('Previous player', -1, '‹'), stepper('Next player', 1, '›')] : null);
    const figures = () => [fact(p.pointsRank ? p.pos + p.pointsRank.rank : 'No rank', p.games ? `${halfUpText(p.ppg)} PPG` : 'no games'), fact(p.contract ? moneyExact(p.contract.currentSalary) : 'No contract', p.contract ? thenPays(p.contract, index.contractSeason, moneyExact).trim() || `through ${p.contract.endSeason}` : ''),
      next ? fact(opponentText(next.game), next.game.kickoff ? dateLabel(next.game.kickoff * 1000) : `Week ${next.game.week}`) : dataOf(facts.games) ? fact('No game', p.team ? 'none left' : 'no NFL team') : null];
    const bar = h('div', { class: (!full || overview) && !v.past ? 'pp-bar is-rest' : 'pp-bar' }, h('div', { class: 'pp-con' }, compact ? h('a', { class: 'ubtn pp-return', href: back.href, 'data-back': '', 'aria-label': `Back to ${back.label}`, title: `Back to ${back.label}` }, h('span', { 'aria-hidden': 'true' }, '←')) : null, Face(p, bio), compact ? h('h1', { class: 'pp-nm', id: nameId, tabindex: '-1' }, playerName(p), InjuryCode(p)) : h('span', { class: 'pp-nm' }, playerName(p), InjuryCode(p)), full ? InjuryWords(p) : null,
      h('span', { class: 'pp-z' }, full ? steps() : null, Research(p, x), Menu(p, x, row)), h('span', { class: 'pp-fs' }, fact(owner, status, 'is-owner'), figures())), Tabs(tab_));
    const sheet = h('div', { class: 'pp-sheet', role: 'tabpanel', id: panelId, 'aria-labelledby': `pp-t-${sectionSlug(tab_)}` }, LiveLine(league, p.id), body(x, tab_), h('p', { class: 'pp-credit' }, `Photos and team logos: ESPN and MFL. Statistics: nflverse and MFL.${facts.regular?.saved || facts.box?.saved ? ` These are saved through Week ${index.through}.` : ''}`));
    const before = $('.pp-tabs', root), slid = before && v.drawnTab === tab_ ? before.scrollLeft : null; v.drawnTab = tab_;
    if (full) {
      const stat = (value, small) => h('div', null, h('b', null, value), h('small', null, small));
      root.replaceChildren(...[overview ? Hero(p, bio, { id: nameId, back: h('a', { class: 'pp-back', href: back.href, 'data-back': '' }, `Back to ${back.label}`), about, own: [h('b', null, owner), ` ${status} · ${deal}`], stats: [p.pointsRank ? stat(p.pos + p.pointsRank.rank, 'in points') : null, p.ppgRank ? stat(p.pos + p.ppgRank.rank, 'in PPG') : null, next ? stat(opponentText(next.game), p.projected != null && index.projections?.week === next.game.week ? `${halfUpText(p.projected)} projected` : `Week ${next.game.week}`) : null] }) : null, bar, overview ? null : h('div', { class: 'pp-facts' }, figures(), steps()), sheet].filter(Boolean));
    } else root.replaceChildren(tools(steps(), list), Panel(p, bio, { id: nameId, own: [h('b', null, owner), ` · ${deal}${p.franchiseId && p.rosterStatus !== 'ROSTER' ? ` · ${status}` : ''}`, about ? [h('br'), about] : null] }), bar, sheet);
    showTab(bar, slid); markSlides(bar); v.name = playerName(p); v.watch?.disconnect(); const hero = !full || overview ? $('.pp-id', root) : null;
    // His name, face and figures join the row only once the header above has scrolled away. Actions are always there.
    if (hero && 'IntersectionObserver' in globalThis) { v.watch = new IntersectionObserver(([e]) => { if (!root.isConnected) return; v.past = !e.isIntersecting && e.boundingClientRect.width > 0 && e.boundingClientRect.top < innerHeight; bar.classList.toggle('is-rest', !v.past); }); v.watch.observe(hero); }
  }
  /** On a narrow screen the sections slide: the chosen one is brought into view, and a slide the owner made stays through a redraw. */
  function showTab(bar, slid) {
    const place = () => { const list = $('.pp-tabs', bar), on = $('[aria-selected="true"]', list); if (slid !== null) { list.scrollLeft = slid; return; } const a = list.getBoundingClientRect(), b = on.getBoundingClientRect(); list.scrollLeft += b.left + b.width / 2 - a.left - a.width / 2; };
    if (bar.isConnected) place(); else requestAnimationFrame(() => { place(); markSlides(bar); });
  }
  function Tabs(now) {
    const list = h('div', { class: 'pp-tabs is-slide', role: 'tablist', 'aria-label': 'Player profile sections' }, TABS.map((t) => h('button', { type: 'button', role: 'tab', id: `pp-t-${sectionSlug(t)}`, 'aria-selected': String(t === now), 'aria-controls': panelId, tabindex: t === now ? '0' : '-1', on: { click: () => choose(t, true) } }, t)));
    list.addEventListener('keydown', (e) => { const to = { ArrowRight: TABS.indexOf(now) + 1, ArrowLeft: TABS.indexOf(now) - 1 + TABS.length, Home: 0, End: TABS.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); choose(TABS[to % TABS.length], true); });
    return list;
  }
  /** Follow him or set him beside others, on every section of his page. */
  function Research(p, x) {
    const picks = comparison(x.me), watch = watchlist(x.me), name = playerName(p), on = watch.has(p.id), chosen = picks.has(p.id);
    const toggle = (key, pressed, label, mark, word, run, more = {}) => h('button', { type: 'button', class: `ubtn pp-${key}`, 'data-fk': `pp-${key}`, 'aria-pressed': String(pressed), 'aria-label': label, ...more, on: { click: run } }, h('span', { 'aria-hidden': 'true' }, mark), h('span', { class: 'pp-word' }, ` ${word}`));
    return [toggle('watch', on, `Watch: ${name}`, on ? '★' : '☆', 'Watch', () => { watch.toggle(p.id); say(on ? `${name} removed from your watchlist.` : `${name} added to your watchlist.`); redraw(); }, { disabled: watch.locked, title: watch.locked ? AWAY : null }),
      toggle('beside', chosen, `Compare: ${name}`, chosen ? '✓' : '+', 'Compare', () => { if (chosen) picks.remove(p.id); else if (!picks.add(p.id)) { say(`Compare holds ${COMPARE_LIMIT} players. Remove one first.`); return; } say(chosen ? `${name} removed from Compare.` : `${name} added to Compare.`); redraw(); }, { disabled: picks.full && !chosen, title: picks.full && !chosen ? `Compare holds ${COMPARE_LIMIT} players. Remove one first.` : null }),
      picks.size > 1 ? h('button', { type: 'button', class: 'ubtn pp-open-compare', 'data-fk': 'pp-open-compare', on: { click: () => go(sectionHref('players', 'Compare')) } }, `Open (${picks.size})`, h('span', { class: 'sr-only' }, ' in Compare')) : null];
  }
  function Menu(p, x, row) {
    const button = h('button', { type: 'button', class: 'ubtn pri', 'aria-expanded': String(v.menu), 'data-fk': 'pp-actions', on: { click: () => v.toggleMenu(!v.menu) } }, 'Actions'), box = h('div', { class: 'pp-menu' }, button); if (!v.menu) return box; const level = full ? 'h2' : 'h3';
    const picks = comparison(x.me), watch = watchlist(x.me), mine = p.franchiseId === x.me, name = playerName(p), noteId = uid('pp-note'), note = h('small', { id: noteId, class: 'pp-mi' }, actionNote(x.me));
    const item = (label, under, run, more = {}) => h('button', { type: 'button', class: 'pp-mi', ...more, on: { click: (e) => run(e.currentTarget) } }, h('b', null, label), under ? h('small', null, under) : null);
    const out = (label, href) => h('a', { class: 'pp-mi', href, target: '_blank', rel: 'noopener noreferrer' }, h('b', null, label, h('span', { class: 'sr-only' }, ' (opens a new tab)')));
    const now = [], later = [];
    if (mine) for (const a of row?.actions ?? []) if (a.state === 'now') for (const b of spelled(row, a, x.index.contractSeason)) now.push(item(b.full, a.detail, () => { v.toggleMenu(false); start(b, $('[data-fk="pp-actions"]', root)); }, { disabled: !canStart(x.me), 'aria-describedby': noteId })); else later.push(h('div', { class: 'pp-mi' }, h('b', null, a.label), h('small', null, [a.when ? `${a.when[0].toUpperCase()}${a.when.slice(1)}` : null, a.detail].filter(Boolean).join('. '))));
    if (!p.franchiseId) { const b = AcquireButton({ snapshot: x.snapshot, franchiseId: x.me, player: p, describedBy: noteId, className: 'pp-mi is-main' }); now.push(b.node, b.reason); watchAdds((r) => { b.set(r); note.textContent = [actionNote(x.me), addsLine(r)].filter(Boolean).join(' '); }); }
    if (p.franchiseId) now.push(item(mine ? 'Offer in a trade' : 'Offer a trade', 'Opens the trade builder with this player in it.', () => go(tradeHref(p.franchiseId, p.id))));
    if (mine) now.push(item('Put on the trade block', 'Opens your trade block with this player on it. You review it before anything is saved.', () => go(viewHref('block', p.id))));
    if (mine) now.push(item('Compare his contract choices', 'Plan or execute one, side by side.', () => x.tab('Contract')), item('Open your lineup', null, () => go(sectionHref('game-day', 'My Matchup'))));
    if (!p.franchiseId && canStart(x.me)) now.push(item('Your waiver bids', null, () => go(sectionHref('market', 'My bids'))));
    const pick = () => { if (picks.has(p.id)) picks.remove(p.id); else if (!picks.add(p.id)) { say(`Compare holds ${COMPARE_LIMIT} players. Remove one first.`); return; } say(picks.has(p.id) ? `${name} added to Compare.` : `${name} removed from Compare.`); redraw(); };
    box.append(h('div', { class: 'pp-pop', role: 'group', 'aria-label': `Actions for ${name}` }, h(level, null, 'Now'), now, now.length ? note : null, later.length ? [h(level, null, 'Later'), later] : null,
      h(level, null, 'Research'), item(picks.has(p.id) ? 'Remove from Compare' : 'Add to Compare', picks.size ? `${picks.size} of ${COMPARE_LIMIT} chosen` : null, pick), picks.size ? item('Open Compare', null, () => go(sectionHref('players', 'Compare'))) : null,
      item(watch.has(p.id) ? 'Stop watching' : 'Watch', watch.locked ? AWAY : SavedLine('Your watchlist stays in this browser.', (u) => u.kind === 'watchlist'), () => { const on = watch.toggle(p.id); say(on ? `${name} added to your watchlist.` : `${name} removed from your watchlist.`); redraw(); }, { 'aria-pressed': String(watch.has(p.id)), disabled: watch.locked }),
      h(level, null, 'More'), out('MFL player page', leaguePlayerPage(x.index.season, p.id)), x.facts.who?.espnId ? out('ESPN player page', espnPlayerPage(x.facts.who.espnId)) : null, x.facts.who?.xName ? out('X profile', xProfile(x.facts.who.xName)) : null,
      out('Highlights on YouTube', highlightsSearch(name)), h('details', { class: 'pp-mi' }, h('summary', null, 'Player numbers'), h('small', null, `MFL ${p.id}${x.facts.who?.espnId ? ` · ESPN ${x.facts.who.espnId}` : ''}`))));
    return box;
  }
  v.toggleMenu = (on, focus = true) => { v.menu = on; if (on) menuOpen = v; else if (menuOpen === v) menuOpen = null; draw(); if (focus) $('[data-fk="pp-actions"]', root)?.focus({ preventScroll: true }); };
  v.redraw = redraw; v.draw = draw;
  v.show = (next, { keepTab = true } = {}) => { v.id = String(next); v.menu = false; if (menuOpen === v) menuOpen = null; view.week = null; view.openWeek = null; if (!keepTab) v.tab = null; };
  draw(); return v;
}
const say = (text) => { releaseAnnouncement('player'); announce('player', text); };

// ---------- Quick look ----------
let open = null;   // the docked one: { view, dock, opener, onClose, api }
let cameFrom = null, fullList = [];
/** His buttons on the page, the ones in a table first: that is the list a reader steps through. */
const buttonsFor = (id) => { const all = $$(`#ups-main [data-player="${CSS.escape(id)}"]`), row = (b) => (b.closest('table') ? 0 : 1); return all.sort((a, b) => row(a) - row(b)); };
/** The players in the same table on the page, in the order shown. */
function listOnPage(id) { const t = buttonsFor(id).map((b) => b.closest('table')).find(Boolean); return t ? [...new Set($$('[data-player]', t).filter((b) => b.closest('tbody')).map((b) => b.dataset.player))] : []; }
const around = (ids, id) => ({ ids, at: ids.indexOf(id) });

export function openPlayerProfile(playerId, opener, { snapshot = LOCAL_STANDINGS, onClose, tab = null } = {}) {
  const id = String(playerId), index = playerIndex(snapshot); if (!index?.byId.get(id)) return null;
  const docked = roomForDock(); view.week = null;
  if (docked && open) { open.changed(); Object.assign(open, { opener, onClose }); open.view.show(id, { keepTab: false }); open.view.tab = TABS.includes(tab) ? tab : null; open.view.draw(); open.view.root.scrollTop = 0; open.dock.mark(); open.dock.node.setAttribute('aria-label', `Quick look: ${open.view.name}`); $('.pp-nm[tabindex]', open.view.root)?.focus({ preventScroll: true }); return open.api; }
  const state = { opener, onClose, view: null, dock: null, changed() { const fn = state.onClose; state.onClose = null; fn?.('changed'); } };
  const close = (reason = 'close') => state.api.close(reason);
  const another = (next, keep) => { state.view.show(next); state.view[keep ? 'redraw' : 'draw'](); state.view.root.scrollTop = keep ? state.view.root.scrollTop : 0; if (!keep) $('.pp-nm[tabindex]', state.view.root)?.focus({ preventScroll: true }); state.dock?.mark(); state.dock?.node.setAttribute('aria-label', `Quick look: ${state.view.name}`); buttonsFor(next)[0]?.closest('tr')?.scrollIntoView({ block: 'nearest' }); };
  const fullPage = () => { const h1 = $('#ups-h1')?.textContent; cameFrom = { href: location.hash || '#/home', label: h1 || 'the page before' }; fullList = listOnPage(state.view.id); const href = `#/player/${state.view.id}/${sectionSlug(state.view.tab ?? firstTab())}`; close('go'); location.hash = href; };
  const tools = (steps, list) => {
    const wide = state.dock ? h('button', { type: 'button', class: 'ubtn', 'aria-pressed': String(state.dock.wide), on: { click: () => { state.dock.setWide(!state.dock.wide); state.view.redraw(); } } }, 'Wider') : null;
    const bar = h('div', { class: 'pp-tools' }, steps, h('span', { class: 'pp-count' }, list.at >= 0 && list.ids.length > 1 ? `${list.at + 1} of ${list.ids.length} in this list` : ''), wide, h('button', { type: 'button', class: 'ubtn', on: { click: fullPage } }, 'Full page'), h('button', { type: 'button', class: 'ubtn', 'aria-label': 'Close player profile', on: { click: () => close('close') } }, '×'),
      state.dock?.hidden.length ? h('small', { class: 'pp-hid' }, `Table columns hidden to fit: ${state.dock.hidden.join(', ')}.`) : null);
    bar.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key], to = d && list.at >= 0 ? list.ids[list.at + d] : null; if (to) { e.preventDefault(); another(to, true); } });
    return bar;
  };
  // the sheet opens before it is drawn, so tools() can ask it things; ids come from the page behind
  state.view = ProfileView({ kind: 'panel', id, tab: TABS.includes(tab) ? tab : null, snapshot: snapshot === LOCAL_STANDINGS ? null : snapshot, neighbors: (at) => around(docked ? listOnPage(at) : [], at), tools, openAnother: another, leave: (reason) => close(reason) });
  if (docked) {
    const here = location.hash.split('/')[1], left = () => { if (location.hash.split('/')[1] !== here) close('go'); };
    state.api = { close(reason) { if (open !== state) return; open = null; removeEventListener('hashchange', left); if (menuOpen === state.view) menuOpen = null; state.dock.close(); state.changed(); if (reason !== 'go') ((state.opener?.isConnected && state.opener.dataset?.player === state.view.id ? state.opener : null) ?? buttonsFor(state.view.id)[0] ?? (state.opener?.isConnected ? state.opener : $('#ups-h1')))?.focus({ preventScroll: reason === 'go' }); } };
    state.dock = openDock({ root: state.view.root, label: `Quick look: ${state.view.name}`, shown: () => state.view.id, onDraw: () => state.view.redraw(), onEscape: () => close('escape') });
    open = state; let hid = state.dock.hidden.join(); state.dock.onFit = () => { if (state.dock.hidden.join() !== hid) { hid = state.dock.hidden.join(); state.view.redraw(); } };
    addEventListener('hashchange', left); state.view.draw(); $('.pp-nm[tabindex]', state.view.root)?.focus({ preventScroll: true }); return state.api;
  }
  const sheet = openDialog({ title: state.view.name, returnFocus: opener, size: 'large', initial: '.pp-nm[tabindex]', body: state.view.root, onClose: (reason) => { if (menuOpen === state.view) menuOpen = null; onClose?.(reason); } });
  sheet.layer.classList.add('player-sheet-layer', 'pp-window'); state.api = sheet; return sheet;
}

// ---------- the full page ----------
const fullPageParts = () => { const [, , id = '', tab = ''] = location.hash.split('/'); return { id: /^\d{1,9}$/.test(id) ? id : '', tab: TABS.find((t) => sectionSlug(t) === tab.toLowerCase()) ?? null }; };
/** Someone who had a UPS contract and isn't in MFL's current player list, most often retired: his name and his UPS career, and nothing that needs today's league. */
function FormerPlayer(past, index) {
  const p = { ...past, contract: null, moves: [], franchiseId: null }, back = cameFrom ?? { href: '#/players', label: 'Players' }, root = h('div', { class: 'pp pp-full is-former' }), draw = () => { root.replaceChildren(
    h('div', { class: 'pp-former' }, h('a', { class: 'pp-back', href: back.href, 'data-back': '' }, `Back to ${back.label}`), h('h1', { id: 'ups-h1', tabindex: '-1' }, playerName(p)), h('p', { class: 'muted' }, [p.pos, 'Not in MFL’s current player list'].filter(Boolean).join(' · '))),
    h('div', { class: 'pp-sheet' }, careerOnly({ p, index, snapshot: LOCAL_STANDINGS, facts, full: true }))); }, facts = { contracts: () => ask('pastContracts', { playerId: p.id }, draw) };
  draw(); return Page(root);
}
export const playerScreen = defineScreen({ id: 'player', title: 'Player', destination: 'Players', tier: 'simulated', render: () => {
  const { id, tab } = fullPageParts(), index = LOCAL_STANDINGS ? playerIndex(LOCAL_STANDINGS) : null;
  const past = index && !index.byId.get(id) && id ? inHistory(id) : null; if (past) return FormerPlayer(past, index);
  if (!index?.byId.get(id)) return Page(h('h1', { id: 'ups-h1', tabindex: '-1' }, 'Player'), StatePanel({ kind: 'unavailable', title: index ? 'That player isn’t in the league data.' : 'Player pages need league data, which isn’t available here.', action: h('a', { class: 'ubtn', href: '#/players' }, 'Open Players') }));
  const back = cameFrom ?? { href: '#/players', label: 'Players' }, at = (next, t) => `#/player/${next}/${sectionSlug(t)}`;
  const page = ProfileView({ kind: 'full', id, tab, neighbors: (x) => around(fullList, x), back, onTab: (t) => history.replaceState(history.state, '', at(id, t)), openAnother: (next) => { location.hash = at(next, page.tab ?? firstTab(false)); } });
  return page.root;
} });
