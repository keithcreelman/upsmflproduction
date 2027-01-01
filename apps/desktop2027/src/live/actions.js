// League actions: the ones the released phone app already proves, with its own checks, its own confirmation facts and its own read-back.
//
//   const plan = await actions.prepare('lineup', {...})   checks everything and says exactly what would change, or why it can't be done
//   openAction({ title: plan.title, review: <plan.lines>, confirm: plan.confirm, run: () => actions.send(plan) })
//
// send() answers { outcome, message, lines? } with exactly the outcomes in src/components/kit/kit.js: confirmed | not_confirmed | refused | sending_off.
// "confirmed" is said only after MFL was read back and showed the change. A plan can be sent once; a second click gets the first click's answer.
//
// SENDING IS OFF. The line below is the only switch. It is a constant: no address, stored setting or console value reaches it. Turning it on is a separate
// decision and is not enough by itself: the page's connection (src/live/connect.js) and this site's relay (hosted-live/read_relay.js) pass reads only.
export const SENDS_ENABLED = false;

import { leagueNow } from './league_clock.js';
import { LEAGUE } from '../data/league_now.js';
import { etDay } from './when.js';
import { parseContract } from '../data/contract_text.js';
import { contractType } from '../format/index.js';
import { offseasonOf, notOpenYet } from '../data/cap_season.js';
import { restructure as moveSalary, restructuredText, loadedKind, LIMITS } from '../data/restructure.js';
import { tagBoard, tagEstimate } from '../data/tag_plan.js';
import { tagSide, tagText } from '../data/tag_prices.js';
import { limitNow, noExtension, noTag } from '../data/tag_limits.js';
import { penaltyFrom, optionsFrom, waiversFrom } from './answers.js';
import { listStarters } from './reads.js';
import { marketActions } from './market_actions.js';
import { APART_CUT } from '../data/taxi_rule.js';
import { capNow, capYear, tradeWindow } from '../data/trade_season.js';
import { pending as allPending, contractMark, sameAs, waitWords, CONTRACT_SENDS } from './pending.js';

const OFF = 'Sending is turned off in this version. Nothing was sent.';
const PLAN_KEPT_MS = 5 * 60 * 1000;

export const AVAILABLE = Object.freeze([
  Object.freeze({ id: 'lineup', name: 'Set this week’s lineup, or a later week’s' }), Object.freeze({ id: 'roster_move', name: 'Drop, injured reserve and taxi moves' }),
  Object.freeze({ id: 'extension', name: 'Extend a contract' }), Object.freeze({ id: 'restructure', name: 'Restructure a contract' }), Object.freeze({ id: 'tag', name: 'Tag a player' }),
  Object.freeze({ id: 'mym', name: 'Make an MYM contract' }),
  Object.freeze({ id: 'waiver_bids', name: 'Set or cancel waiver bids' }), Object.freeze({ id: 'add_player', name: 'Add a free agent' }),
  Object.freeze({ id: 'trade_offer', name: 'Offer a trade or counter one' }), Object.freeze({ id: 'trade_answer', name: 'Accept, reject or cancel a trade offer' }),
  Object.freeze({ id: 'three_team_trade', name: 'Offer a three-team trade' }), Object.freeze({ id: 'three_team_cancel', name: 'Call off a three-team trade' }), Object.freeze({ id: 'trade_block', name: 'Change your trade block' }),
]);
/** What the phone app can't do either, or what wasn't brought over. Never offered as working. */
export const NOT_AVAILABLE = Object.freeze([
  ['rookie_option', 'Choose a rookie option year'], ['auction_contract', 'Set the years on an auction win'], ['auction_bid', 'Bid or nominate in an auction'],
  ['rookie_pick', 'Make a rookie draft pick'],
].map(([id, name]) => Object.freeze({ id, name, why: 'This can’t be done here yet.' })));

const MOVES = Object.freeze({ drop: 'drop_player', to_ir: 'deactivate_ir', from_ir: 'activate_ir', to_taxi: 'demote_taxi', from_taxi: 'promote_taxi' });
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const ids = (list) => (Array.isArray(list) ? list.map(String) : []), bare = (list) => ids(list).map((t) => t.replace(/^P_/, ''));

/** league: the data the pages read; its dates, deadline averages and season scores decide what a restructure or tag may be. */
export function createActions({ phone, session, reads, now = leagueNow, setTimeout: wait = globalThis.setTimeout, league = () => LEAGUE, extensionOf = null, countsApart = null, pending = allPending }) {
  const { U, cfg, loader } = phone;
  const inside = new WeakMap();   // plan → what is needed to send it; a page never sees or changes it
  const busy = new Set();
  const no = (why, more = {}) => Object.freeze({ ok: false, why, ...more });
  const say = (outcome, message, lines) => Object.freeze({ outcome, message, ...(lines && lines.length ? { lines: Object.freeze(lines) } : {}) });
  const money = (n) => U.format.money(n);
  class Stop extends Error {}
  class Early extends Stop {}   // right, but for a season MFL hasn't opened
  class Ask extends Stop { constructor(ask) { super(`Accept being over the cap by ${money(ask.amount)} first.`); this.ask = Object.freeze(ask); } }   // this owner has to accept an exact amount
  const stop = (why) => { throw new Stop(why); };
  const usable = (r, path, what) => { if (r && r.state === 'ok') return r; return stop(phone.notOffered(path) ? `This can’t be done here yet: ${what} can’t be read safely.` : `${what[0].toUpperCase()}${what.slice(1)} didn’t load. Try again.`); };

  /** Who is asking, and the rosters the phone's rules read. Everything unknown stops here. */
  async function ready() {
    if (!phone.connected) stop('Not connected to the league.');
    const who = session.current().state === 'signed_in' ? session.current() : await session.check();
    if (!who.signedIn) stop(who.why || 'Not signed in.');
    const read = await reads.load('rosters');
    if (read.state !== 'ready') stop('Your roster isn’t up to date here. Refresh and try again.');
    const held = reads.forActions();
    if (!held.model || !held.leagueKnown) stop('The league’s settings didn’t load. Refresh and try again.');
    const team = held.model.teams.find((t) => t.id === who.fid); if (!team) stop('Your team wasn’t found in the league’s rosters.');
    const S = { model: held.model, me: { signedIn: true, fid: who.fid, name: who.name }, submitMode: true, nowMs: now(), wk: held.week, futureOk: held.later === true, plans: {}, penalty: { state: 'idle' }, intel: { mu: {}, wk: {} }, sheet: null };
    return { S, team, fid: who.fid, week: held.week };
  }
  const mine = (team, id) => team.players.find((p) => p.id === String(id)) || stop('He isn’t on your roster.');
  const nameOf = (S, id) => S.model.byId[String(id)]?.name || S.intel.players?.data?.byId[String(id)]?.name.split(', ').reverse().join(' ') || 'That player';
  const games = async (S, week) => { const r = await loader.loadMatchups(week, true); usable(r, '/api/lineup-matchups', 'this week’s game times'); S.intel.mu[week] = { state: 'ok', data: r.data, at: r.at }; };
  /** The league's own answer about this team, asked again for every review; null when this league server doesn't have it yet, and then the older read decides
   *  exactly as before. One that failed stops here: an older read never stands in for it. */
  const leagueSays = async (name, args, what) => { const r = await phone.answers.ask(name, args); return r.state === 'ok' ? r.data : r.state === 'absent' ? null : stop(`${what[0].toUpperCase()}${what.slice(1)} didn’t load. Try again.`); };
  /** When the page had worked out something else, the review says so. */
  const differs = (own, league) => (Number.isInteger(own) && own >= 0 && own !== league ? [`This site had worked out ${money(own)}. The league’s price is the one used.`] : []);
  /** Closed or unsure: nothing with a cut goes to review, and the server's own words say why. No answer: nothing with a cut goes either (the server still decides on what is sent). */
  const cutsOpen = async () => {
    const r = await reads.load('cutWindow').catch(() => null), said = r?.data;
    if (said && said.state !== 'open') stop(said.sentence);
    if (!said || r.state !== 'ready') stop('This can’t be sent now: whether cuts are open couldn’t be checked. Try again. You can still plan it.');
  };
  const cutPrices = async (S) => { const said = await leagueSays('cutPrices', {}, 'the cut price'); if (said) { S.penalty = penaltyFrom(said); S.leaguePrices = true; } else S.penalty = usable(await loader.loadPenalty(), '/api/cap-penalty/preview', 'the cut price'); await settle(S); };
  /** Players whose call-ups the league and this build's saved record count differently. A price that rests on the count isn't given for them, the league's included. */
  const settle = async (S) => {
    S.apart = new Map(); const ask = countsApart?.(league()); if (!ask) return;
    await reads.load('taxiCallups'); for (const x of ask(S.me.fid)) S.apart.set(x.id, x);
    if (S.penalty.data) S.penalty = { ...S.penalty, data: Object.fromEntries(Object.entries(S.penalty.data).filter(([id]) => S.apart.get(id)?.priced !== false)) };
  };
  /** A player under a tag's limits stops here. -> why nothing can be sent when nobody could check, or null. An older answer still stops a player it holds, but never lets anybody through. */
  const tagLimits = async (p, words = noExtension) => {
    const r = await reads.load('tagLocks'), limit = limitNow(r?.data ?? null, p.id, p.type, Number(league()?.season), league()); if (limit) stop(words(limit));
    return r?.data && r.state === 'ready' ? null : 'This can’t be sent now: his tag limits couldn’t be checked. You can still add it to a plan.';
  };
  const unpriced = (S, id) => S.apart.get(String(id))?.priced === false;

  const build = {
    // ---- lineup: { starters: [player id], week? } ----
    // week: the week the changes are for. Left out, it is MFL's own week. A later one is checked and sent as a later one, and only when the league server says it takes those.
    async lineup({ starters, week: asked = null }) {
      const { S, team, fid, week: current } = await ready();
      if (!current) stop('This week couldn’t be confirmed.');
      const week = asked === null ? current : Number(asked), later = week > current;
      if (!Number.isInteger(week) || week < current) stop(`Week ${asked} is over, so its lineup can’t be changed.`);
      if (later) {
        if (!S.futureOk) stop('Later weeks can’t be set here yet.');
        S.wk = week; S.intel.wk[week] = usable(await loader.loadWeekly(week, true), '/api/mfl-export', `MFL’s Week ${week} lineup`);
        S.intel.wk[week] = { ...S.intel.wk[week], data: listStarters(S.intel.wk[week].data) };
        if (Number(S.intel.wk[week].data?.weeklyResults?.week ?? week) !== week) stop(`MFL’s Week ${week} lineup didn’t load. Try again.`);
      } else if (team.lineup.state !== 'ok') stop('Your current lineup didn’t load. Refresh and try again.');
      await games(S, week);
      const want = ids(starters); if (!want.length) stop('Choose your starters first.');
      if (new Set(want).size !== want.length) stop('A player is in the lineup twice.');
      const P = U.planner; const chosen = want.map((id) => mine(team, id));
      const D = P.draftOf(S, team); if (!D.ok) stop(later ? `${D.why}. Set it on MFL.` : 'Your current lineup couldn’t be matched to its slots. Set it on MFL.');
      const fit = U.roster.assignSlots(chosen, U.roster.kickoffFn(S, week)); if (fit.extra.length) stop(`${fit.extra.map((p) => p.name).join(', ')} doesn’t fit an open slot.`);
      const draft = {}; for (const x of fit.slots) if (x.player) draft[x.slot.id] = x.player.id;
      const was = Object.values(D.base); const into = want.filter((id) => !was.includes(id)); const out = was.filter((id) => !want.includes(id));
      if (!P.playerChanges(D.base, draft)) stop(later ? `That’s already your Week ${week} lineup.` : 'That’s already your lineup.');
      for (const id of into) { const st = P.startable(S, S.model.byId[id], week); if (!st.ok) stop(`${nameOf(S, id)} can’t be started: ${st.why.toLowerCase()}.`); }
      for (const id of out) { const p = S.model.byId[id]; const st = P.lockOf(S, p, week); if (st.locked && !U.roster.onBye(p, week)) stop(`${p.name} can’t be benched: ${st.why.toLowerCase()}.`); }
      const v = P.validate(S, team, draft); if (v.problems) stop(`${v.errors[0]}.`);
      const withPos = (id) => { const pos = S.model.byId[id]?.pos; return nameOf(S, id) + (pos ? ` (${pos})` : ''); };
      return { key: `${fid}:lineup`, fid, title: `Week ${week} lineup`, confirm: 'Submit lineup',
        lines: [`Starting: ${into.map(withPos).join(', ') || 'no one new'}`, `To the bench: ${out.map(withPos).join(', ') || 'no one'}`, ...(v.complete ? [] : [`${plural(v.total - v.filled, 'slot')} left empty`])],
        async run() {
          const wrong = U.submit.weekCheck(await loader.loadWeekNow(), week, later);   // MFL's week again, right before sending
          return result(wrong || await U.submit.lineup(cfg, fid, week, P.SLOTS.map((s) => draft[s.id]).filter(Boolean), later ? { future: true } : null));
        } };
    },

    // ---- drop, injured reserve, taxi: { playerId, move: drop | to_ir | from_ir | to_taxi | from_taxi } ----
    // estimate: what the page showed as his cut price, only so the review can say when the league's is different
    async roster_move({ playerId, move, estimate }) {
      const { S, team, fid, week } = await ready(); const act = Object.hasOwn(MOVES, move) ? MOVES[move] : stop('That move isn’t available.'); const p = mine(team, playerId);
      if (move === 'to_ir') S.intel.status = { ...usable(await loader.loadStatus(true), '/api/player-status', 'the injury list') };
      if (move === 'to_taxi' && p.taxi.used === null) stop('This can’t be done here yet: his taxi eligibility can’t be read safely.');
      if (move === 'from_taxi') await settle(S);
      if (move === 'drop') { await cutsOpen(); await cutPrices(S); if (unpriced(S, p.id)) stop(`This can’t be reviewed yet: ${APART_CUT}`); if (p.status === 'active') { if (!week) stop('This week couldn’t be confirmed.'); await games(S, week); } }
      const offer = U.moves.movesFor(S, p).find((x) => x.act === act);
      if (!offer) stop({ to_ir: 'He isn’t listed on injured reserve, PUP or suspended, so he can’t go on your injured reserve.', from_ir: 'He isn’t on injured reserve.', from_taxi: 'He isn’t on the taxi squad.', to_taxi: 'He isn’t eligible for the taxi squad.' }[move] || 'That move isn’t available.');
      if (!offer.ok) stop(offer.why || 'That move isn’t available.');
      const lines = [];
      if (move === 'drop') { const d = U.moves.dropCheck(S, p); lines.push(d.exempt || !d.penalty ? 'No cap charge.' : `Cap charge: ${money(d.penalty)}, ${d.season} season.`, ...(S.leaguePrices ? differs(estimate, d.penalty) : [])); }
      if (move === 'to_ir') lines.push('50% of his salary counts while on injured reserve.');
      if (move === 'from_ir') lines.push('His full salary counts again.');
      if (move === 'to_taxi') lines.push('Off the cap while on taxi.');
      if (move === 'from_taxi') lines.push(S.apart.has(p.id) ? `${S.apart.get(p.id).why} After three, he can’t go back to taxi.` : p.taxi.used === null ? 'His call-up count can’t be read here. After three, he can’t go back to taxi.' : p.taxi.used + 1 > (p.taxi.max || 3) ? '4th call-up: permanent.' : `Call-up ${p.taxi.used + 1} of ${p.taxi.max || 3}.`);
      const cap = U.market.moveCapText(S, p, act); if (cap) lines.push(`${cap}.`);
      if (move === 'drop') lines.push('Can’t be undone.');
      return { key: `${fid}:player:${p.id}`, fid, title: `${U.moves.MOVE_LABEL[act]}: ${p.name}`, confirm: U.moves.MOVE_LABEL[act], lines, danger: move === 'drop', run: async () => result(await U.submit.rosterMove(cfg, fid, p.id, act)) };
    },

    // ---- extension: { playerId, years: 1 | 2, nextSeason?: dollars for the first added year (a loaded two-year extension) } ----
    // forSeason: the season he'd be in his last year. Until MFL opens it, the league can't price or record it.
    extension: ({ playerId, years, nextSeason, forSeason, estimate }) => contract({ playerId, kind: 'extension', option: nextSeason != null ? 'ext2-loaded' : `ext${years}`, first: nextSeason, forSeason, estimate }),
    // ---- restructure: { playerId, season, to: [dollars, one for each year left, starting with season] } ----
    async restructure({ playerId, season, to }) {
      const { S, team, fid } = await ready(); const p = mine(team, playerId); open(S, season);
      const c = onBooks(p, S) || stop('His contract on MFL couldn’t be read, so this can’t be worked out.');
      if (p.status === 'taxi') stop('A player on the taxi squad can’t be restructured.');
      if (/^(Rookie|Tag)/.test(c.contractStatus)) stop(/^Tag/.test(c.contractStatus) ? 'A tagged player can’t be restructured.' : 'Rookie contracts aren’t restructured here.');
      const from = c.salarySchedule.slice(0, c.remainingYears); const r = moveSalary({ contractStatus: c.contractStatus, from, to: Array.isArray(to) ? to.map(Number) : [] }); if (!r.ok) stop(r.reason);
      const others = team.players.filter((x) => x.id !== p.id && x.years !== 0).map((x) => { const b = onBooks(x, S); return b ? loadedKind(b) : null; });
      const kind = loadedKind({ ...c, contractStatus: r.status, term: from.length, tcv: r.total, salarySchedule: r.schedule }); const count = others.filter(Boolean).length + (kind ? 1 : 0); const unread = others.filter((k) => k === null).length;
      if (kind !== '' && count > LIMITS.loaded) stop(`This would make ${count} loaded contracts. The most allowed is ${LIMITS.loaded}.`);
      if (kind !== '' && count + unread > LIMITS.loaded) stop('Not all of your contracts could be read, so the limit on loaded contracts can’t be checked.');
      const info = restructuredText(p.special, r, season) || stop('His average salary isn’t recorded on MFL, so this can’t be worked out.');
      const type = contractType(r.status);
      const said = await leagueSays('restructures', {}, 'the league’s count of your restructures'); const used = said?.limit;
      if (said && !said.open) stop(`The ${season} contract deadline has passed.`);
      if (!used) stop(`This can’t be sent now: how many of your ${LIMITS.restructures} restructures you have used couldn’t be read. You can still add it to a plan.`);
      if (used.left < 1) stop(`You have used all ${used.max} of your restructures this season.`);
      return { key: `${fid}:player:${p.id}`, fid, title: `Restructure ${p.name}`, confirm: 'Restructure him', danger: true,
        lines: [...r.schedule.map((v, i) => `${season + i}: ${money(v)}${v === from[i] ? '' : `, was ${money(from[i])}`}`), `Total ${money(r.total)}, guaranteed ${money(r.guaranteed)}`, `Contract: ${[type.label, ...type.modifiers.map((m) => m.toLowerCase())].join(', ')}`,
          `Loaded contracts: ${count} of ${LIMITS.loaded}`, `Restructures used so far: ${used.used} of ${used.max}.`],
        run: () => sendContract(fid, { ...about(p, fid, season), type: 'RESTRUCTURE', submission_kind: 'restructure', salary: r.schedule[0], contract_year: r.schedule.length, contract_status: r.status, contract_info: info, tcv: r.total, aav: c.aavSegments[0], guaranteed: r.guaranteed }) };
    },

    // ---- tag: { playerId, season }. The price is worked out here, never taken from the page. ----
    async tag({ playerId, season }) {
      const { S, team, fid } = await ready(); const p = mine(team, playerId); open(S, season);
      if (p.years > 0) stop('Only a player whose contract has ended can be tagged.'); if (p.status === 'taxi') stop('A player on the taxi squad can’t be tagged.'); const unsure = await tagLimits(p, noTag);
      if (unsure) stop(unsure); const s = league(); const board = tagBoard(s, season); const was = board.averages.get(p.id)?.kind; const kind = /^Tag/.test(p.type) || was === 'tag' ? 'tag' : /^Rookie/.test(p.type) ? 'rookie' : /^Vet/.test(p.type) ? 'vet' : was || null;
      if (!kind) stop('MFL doesn’t say what his last contract was, so his price can’t be worked out.');
      const t = tagEstimate(board, { id: p.id, position: p.rawPos, kind }); if (!t.ok) stop(t.why); if (t.atLeast) stop('His points rank isn’t here, so his price can’t be worked out.');
      const side = t.side; if (team.players.some((x) => x.id !== p.id && x.years > 0 && /^Tag/.test(x.type) && tagSide(x.rawPos) === side)) stop(`You have already used your ${side} tag.`);
      return { key: `${fid}:player:${p.id}`, fid, title: `Tag ${p.name}`, confirm: 'Tag him', danger: true,
        lines: [`${season}: ${money(t.price)}`, t.why, `Uses your ${side} tag for ${season}.`, 'He can’t be extended after this. He goes to the next auction.'],
        run: () => sendContract(fid, { ...about(p, fid, season), type: 'MANUAL_CONTRACT_UPDATE', submission_kind: 'tag', side: side.toUpperCase(), tag_side: side.toUpperCase(), salary: t.price, contract_year: 1, contract_status: 'Tag',
          contract_info: tagText(t) }) };
    },
    // ---- MYM: { playerId, years: 2 | 3 } ----
    mym: ({ playerId, years }) => contract({ playerId, kind: 'mym', option: `mym${years}` }),

    // ---- waiver bids: { group, bids: [{ add, amount, drop? }] }. An empty list cancels the group. ----
    // base: the group as the page showed it. When MFL has something else by now, the change was made against an old list and isn't sent.
    async waiver_bids({ group, bids, base }) {
      const { S, fid } = await market(); const M = U.market; const g = Number(group); const run = Number(S.mk.av.data.next_run_unix) * 1000;
      const L = S.mk.st.data.limits || {}; if (!Number.isInteger(g) || g < 1 || g > (Number(L.max_rounds) || 8)) stop('Choose a bid group.');
      if (S.mk.st.data.write_enabled !== true) stop('Bids are off right now.');
      if (!(run > now())) stop('The next waiver run isn’t known yet. Try again in a minute.');
      const bs = M.openBid(S, null, g); const list = Array.isArray(bids) ? bids : [], shown = (l) => JSON.stringify(l);
      if (Array.isArray(base) && shown(base.map((b) => [String(b.add), Number(b.amount), b.drop ? String(b.drop) : ''])) !== shown(bs.mfl.map((b) => [String(b.add_pid), Number(b.bid_dollars), b.drop_pid ? String(b.drop_pid) : '']))) stop('This group changed on MFL since you opened this page. The bids on MFL stand. Read your bids again, then make your change.');
      if (list.some((b) => b.drop)) await cutsOpen();
      if (list.some((b) => b.drop) || S.mk.pend.data.some((x) => x.picks.some((q) => q.drop_pid))) await cutPrices(S); else S.penalty = { state: 'ok', data: {}, meta: {} };
      bs.work = list.map((b) => {
        const amount = Number(b.amount); if (!Number.isInteger(amount) || amount < bs.min || amount % bs.step) stop(`Each bid must be at least ${money(bs.min)}, in steps of ${money(bs.step)}.`);
        const held = bs.mfl.some((x) => x.add_pid === String(b.add));
        if (!held) { const a = M.action(S, String(b.add)); if (a.kind !== 'bid') stop(`${nameOf(S, b.add)}: ${a.why || a.badge}`); }
        if (b.drop) { const p = S.model.byId[String(b.drop)]; if (!p || p.franchiseId !== fid) stop('The player to drop isn’t on your roster.'); const d = U.moves.dropCheck(S, p, true); if (!d.ok && !/^Locked/.test(d.why)) stop(`${p.name} can’t be the drop: ${d.why}`); }
        return { add_pid: String(b.add), bid_dollars: amount, drop_pid: b.drop ? String(b.drop) : '' };
      });
      if (new Set(bs.work.map((p) => p.add_pid)).size !== bs.work.length) stop('A player is in this group twice.');
      M.cartPut(S, bs, run, fid); if (!S.mk.cart) stop('MFL already has exactly these bids.');
      // A bid that can't fit alone is refused. Bids that could only go over together get a warning and can be sent: MFL decides at the run (league_context_v1.md §A4).
      let warned = [];
      const problem = () => {
        const sent = [{ round: g, picks: bs.work }]; const cap = M.capCheck(S, sent, M.planWithSheet(S, [g])); warned = [];
        if (cap.blocked.length) return `${nameOf(S, cap.blocked[0].pid)}: ${money(cap.blocked[0].over)} more than your cap room.`;
        if (bs.work.length && (cap.unknown || cap.gap)) return 'Your cap room couldn’t be checked.';
        if (M.bidsMissingDrop(S, sent).length) return 'Your roster is full, so each bid needs an active player to drop.';
        const fit = M.fitAll(S, [g]), own = fit.rows.find((r) => r.draft && r.bad), full = fit.rows.filter((r) => r.roster?.over).at(-1)?.roster;
        if (own && (own.gap || own.order || own.need?.length || own.never?.length || (own.roster?.over && !own.prior.length) || !(own.cap?.state === 'over' || own.roster?.over))) return own.lines[0] || 'These bids don’t fit your roster or cap.';
        if (bs.work.length && cap.worstAfter < 0) warned.push(`Together your bids can come to ${money(-cap.worstAfter)} more than your cap room. MFL decides at the run: a bid that doesn’t fit isn’t awarded.`);
        if (bs.work.length && full) warned.push(`Together your bids can take you to ${full.after} active players, past ${full.max}. Add a drop to a bid.`);
        return fit.waiting ? 'Still checking your cap room. Try again.' : '';
      };
      const bad = problem(); if (bad) stop(bad);
      return { key: `${fid}:waivers`, fid, title: bs.work.length ? `Bids for group ${g}` : `Cancel group ${g}`, confirm: bs.work.length ? 'Submit bids' : 'Cancel these bids',
        about: { touch: bs.work.flatMap((p) => [p.add_pid, p.drop_pid]), group: g, bids: bs.work.map(({ add_pid, bid_dollars, drop_pid }) => ({ add_pid, bid_dollars, drop_pid })), by: run }, lines: bs.work.length ? [...bs.work.map((p, i) => `${i + 1}. ${nameOf(S, p.add_pid)}, ${money(p.bid_dollars)}${p.drop_pid ? `, dropping ${nameOf(S, p.drop_pid)}` : ''}`), ...warned] : ['Every bid in this group comes off MFL.'],
        async run() {
          const W = U.submit.waivers; const readBids = () => W.pending(cfg).then((r) => (r && r.ok ? M.pendRounds(r.body) : null), () => null);
          const before = await readBids(); if (!before) return say('refused', 'Your bids on MFL couldn’t be checked. Nothing was sent.');
          S.mk.pend = { state: 'ok', data: before };
          if (M.cartStale(S, before, [g]).length) return say('refused', 'This group changed on MFL since you started. Nothing was sent; review it again.');
          if (now() >= run) return say('refused', 'The waiver run has started. Nothing was sent.');
          const late = problem(); if (late) return say('refused', `${late} Nothing was sent.`);
          const d = M.draftOf(S, g); const plan = [{ round: g, picks: M.wire(d.work), base: d.base }];
          const answer = await W.bidPlan(cfg, fid, plan.map((x) => ({ round: x.round, picks: x.picks }))).catch((e) => { if (e && e.local) throw e; return null; });
          const row = M.cartGrade(answer, plan, await readBids())[0];
          if (row.state === 'saved') return say('confirmed', row.withdraw ? 'MFL shows the group is empty.' : 'MFL shows these bids.');
          return row.state === 'not' && answer && !vague(answer) ? say('refused', `MFL still has the earlier bids. ${row.reason || ''}`.trim()) : say('not_confirmed', 'MFL doesn’t show exactly these bids. Check your bids before sending again.');
        } };
    },

    // ---- first come, first served: { add, drop? } ----
    async add_player({ add, drop }) {
      const { S, fid, team } = await market(); const M = U.market; const id = String(add);
      const a = M.action(S, id); if (a.kind !== 'add') stop(a.kind === 'bid' ? 'He’s on waivers. Bid on him instead.' : a.why || a.badge);
      if (drop) { const p = mine(team, drop); await cutsOpen(); await cutPrices(S); const d = U.moves.dropCheck(S, p, true); if (!d.ok) stop(`${p.name} can’t be dropped: ${unpriced(S, p.id) ? APART_CUT : d.why}`); }
      if (U.trades.capRoom(S, fid) === null) stop('Your cap room couldn’t be checked.');
      const block = M.addBlock(S, drop ? String(drop) : ''); if (block) stop(block);
      return { key: `${fid}:player:${id}`, fid, title: `Add ${nameOf(S, id)}`, confirm: `Confirm add · ${money(1000)}`, lines: [`${money(1000)}, one year, by league rule.`, drop ? `Dropping ${nameOf(S, drop)}` : 'No one is dropped.'], danger: !!drop, about: { touch: [id, drop] },
        async run() {
          const TITLES = { confirmed: 'Completed. MFL shows the add.', not_confirmed: 'Pending. It was sent, but MFL hasn’t confirmed it. Check MFL before trying again.', refused: 'Failed. Nothing was added.' }, told = await go(); return Object.freeze({ ...told, title: TITLES[told.outcome] });
          async function go() {
          const look = async () => { const on = await U.submit.trades.rosterIds(cfg, fid).catch(() => null); return on && on.includes(id) ? say('confirmed', 'He’s on your MFL roster.') : say('not_confirmed', 'He isn’t on your MFL roster yet. Check MFL before trying again.'); };
          let r; try { r = await U.submit.waivers.add(cfg, fid, id, drop ? [String(drop)] : []); } catch (e) { if (e && e.local) throw e; return look(); }
          const o = M.addOutcome(r);
          if (o.state === 'confirmed' || o.unsure) return look();
          return o.state === 'refused' ? say('refused', o.reason || 'Nothing changed on MFL.') : say('not_confirmed', 'Check your roster on MFL before trying again.');
        } } };
    },

    // ---- two-team trade: { to, give: ['P_<player>' | 'FP_<team>_<season>_<round>'], get, capGive?, capGet? (thousands), note?, counterOf?, accepted?, ext? } ----
    // accepted: the dollars over the cap this owner accepted. The league's own amount has to be that one, or it is asked again.
    // ext: extensions that go with the trade, [{ playerId, from, to, years }] (market_actions.js)
    async trade_offer({ to, give, get, capGive = 0, capGet = 0, note = '', counterOf, accepted = null, ext = [] }) {
      const { S, fid } = await trading(); const T = U.trades; const other = `0000${String(to || '')}`.slice(-4);
      if (other === fid || !S.model.teams.some((t) => t.id === other)) stop('Choose another team.');
      const gate = T.gate(S, now()); if (!gate.ok) stop(gate.text);
      let original = null; if (counterOf) original = findOffer(await offers(S, fid), counterOf);
      if (original && !original.incoming) stop('Only an offer made to you can be countered.');
      for (const team of [fid, other]) { const r = await U.submit.trades.assets(cfg, team).catch(() => null); S.tr.inv[team] = r && r.ok && r.body && Array.isArray(r.body.players) ? { state: 'ok', players: r.body.players, future_picks: r.body.future_picks || [] } : stop('A team’s players and picks didn’t load. Try again.'); }
      const pick = (l) => Object.fromEntries(ids(l).map((t) => [t, true]));
      S.tr.d = { ...T.blankDraft(), to: other, give: pick(give), get: pick(get), capGive: capGive ? Number(capGive) : 0, capGet: capGet ? Number(capGet) : 0, note: String(note) };
      const B = T.build(S, fid); if (!B.ready) stop('Choose something from each side.');
      if (B.give.length !== new Set(ids(give)).size || B.get.length !== new Set(ids(get)).size) stop('Something in this trade isn’t available from that team.');
      if (B.capGive !== S.tr.d.capGive || B.capGet !== S.tr.d.capGet) stop('That’s more cap money than half the salary being traded.');
      const more = await forMarket.extensions(S, fid, ext); B.body.payload.extension_requests = more.requests;
      const lines = [`You send: ${label(S, B.give, B.capGive)}`, `You get: ${label(S, B.get, B.capGet)}`, ...more.lines];
      if (SENDS_ENABLED === true) {   // the league's own cap and contract check is a request the relay does not pass, so it waits for sending
        const r = await U.submit.trades.check(cfg, fid, B.movements).catch(() => null); const c = r && r.ok && r.body && r.body.ok !== false && r.body.compliance;
        if (!c) stop(T.why(r, 'The league couldn’t check this trade.'));
        S.tr.chk = { state: 'ok', sig: B.sig, c }; if (!T.canSend(S, B, gate)) stop('This trade would put a team over the loaded-contract limit.');
        lines.push(...overCap(S, c.cap, fid, accepted));
      } else lines.push(...(accepted === null ? [] : [acceptedLine(accepted)]), 'The league’s cap and contract check hasn’t been run.');
      return { key: `${fid}:trades`, fid, title: `${original ? 'Counter' : 'Trade'} offer to ${S.model.teams.find((t) => t.id === other).name}`, confirm: original ? 'Send counter' : 'Send offer', lines, about: { touch: [...ids(give), ...ids(get)], offerId: original?.id ?? null, deal: { kind: 'offer', to: other, give: B.expect.giveUp, get: B.expect.receive } },
        async run() {
          let before; try { before = (await offers(S, fid)).map((o) => o.id); } catch { return say('refused', 'Your offers on MFL couldn’t be checked first. Nothing was sent.'); }   // so a new one can be told from an old one
          let r = null; const post = (ok) => (original ? U.submit.trades.counter(cfg, fid, original.id, B.body) : U.submit.trades.create(cfg, B.body, ok));
          const asked = () => (r && r.status === 409 && r.body?.code === 'cap_overage_ack_required' ? r.body.cap_ack_needed : null);
          try {
            r = await post(); const need = asked();   // the league refused, so nothing was sent. Its own amount is the one this owner accepted: the same offer goes once more with that said
            if (need && need.signature && Number(need.amount_over) === accepted) r = await post(String(need.signature));
          } catch (e) { r = null; if (e && e.local) throw e; }
          const b = (r && r.body) || {}, need = asked();
          if (need) return Number.isFinite(Number(need.amount_over)) && Number(need.amount_over) > 0 ? askFor(Number(need.amount_over), accepted) : say('refused', T.why(r, 'Nothing was sent to MFL.'));
          if (r && (!r.ok || b.ok === false) && !vague(r)) return say('refused', T.why(r, 'Nothing was sent to MFL.'));
          const after = await offers(S, fid).catch(() => null);
          const found = after && T.findSent(after.filter((o) => !o.incoming && !before.includes(o.id)).map((o) => o.raw), other, B.expect);
          if (found && !(original && after.some((o) => o.id === original.id))) return say('confirmed', original && accepted !== null && !(await saveOver(fid, found, accepted)) ? 'MFL shows your offer. The league didn’t save that you accept being over the cap, so it can hold the trade until it has that.' : 'MFL shows your offer.');
          return say('not_confirmed', 'It isn’t on MFL’s list of offers. Check MFL before sending it again.');
        } };
    },

    // ---- { offerId, answer: accept | decline | cancel, accepted? } ----   accepted: as in trade_offer
    async trade_answer({ offerId, answer, accepted = null }) {
      const { S, fid } = await trading(); const verb = { accept: 'accept', decline: 'reject', cancel: 'revoke' }[answer] || stop('Choose accept, reject or cancel.');
      const T = U.trades; const o = findOffer(await offers(S, fid), offerId); const x = T.offerSides(S, o.raw, fid);
      if (o.incoming === (answer === 'cancel')) stop(o.incoming ? 'This offer was made to you. You can accept or reject it.' : 'You made this offer. You can only cancel it.');
      const side = (toks) => toks.map((t) => T.tokenLabel(S, t)).join(', ') || 'nothing'; const lines = [`You send: ${side(x.give)}`, `You get: ${side(x.get)}`];
      if (verb === 'accept') {
        const gate = T.gate(S, now()); if (!gate.ok) stop(gate.text);
        if (SENDS_ENABLED === true) lines.push(...(await acceptable(S, fid, o, accepted)).lines); else lines.push(...(accepted === null ? [] : [acceptedLine(accepted)]), 'The league’s cap and contract check hasn’t been run.');
        lines.push('Can’t be undone.');
      }
      return { key: `${fid}:trades`, fid, title: { accept: 'Accept this trade', decline: 'Reject this offer', cancel: 'Cancel your offer' }[answer], confirm: { accept: 'Accept trade', decline: 'Reject offer', cancel: 'Cancel offer' }[answer], lines, danger: verb === 'accept', about: { answer, touch: verb === 'accept' ? [...x.give, ...x.get] : [], offerId: o.id, deal: { kind: { accept: 'accept', reject: 'answer', revoke: 'cancel' }[verb], to: x.other, give: bare(x.give), get: bare(x.get) } },
        async run() {
          if (verb === 'accept') {   // the league's amount now, then this owner's acceptance of it, then the trade: a changed amount never reaches the accept
            try { const now0 = await acceptable(S, fid, o, accepted); if (now0.over && !(await saveOver(fid, o.raw, accepted))) return say('refused', 'The league didn’t save that you accept being over the cap. Nothing changed on MFL.'); }
            catch (e) { if (e instanceof Ask) return askFor(e.ask.amount, accepted); throw e; }
          }
          let r = null; try { r = await U.submit.trades.action(cfg, fid, verb, o.id, ''); } catch (e) { if (e && e.local) throw e; }
          const b = (r && r.body) || {};
          if (r && r.status === 409 && b.code === 'cap_overage_ack_required') { const mine = (Array.isArray(b.cap_ack) ? b.cap_ack : []).find((f) => `0000${String(f.franchise_id)}`.slice(-4) === fid && f.status !== 'acknowledged'); if (mine && Number(mine.amount_over) > 0) return askFor(Number(mine.amount_over), accepted); }
          if (b.code === 'execution_unconfirmed' || b.code === 'execution_in_progress') return say('not_confirmed', 'MFL hasn’t confirmed it. It wasn’t sent again.');
          if (r && (!r.ok || b.ok === false) && b.code !== 'already_executed' && !vague(r)) return say('refused', T.why(r, 'Nothing changed on MFL.'));
          const [after, roster] = await Promise.all([offers(S, fid).catch(() => null), verb === 'accept' ? U.submit.trades.rosterIds(cfg, fid).catch(() => null) : []]);
          const gone = !!after && !after.some((q) => q.id === o.id); const here = verb !== 'accept' || (!!roster && x.get.filter((t) => /^\d+$/.test(t)).every((t) => roster.includes(t)));
          return gone && here ? say('confirmed', verb === 'accept' ? 'MFL shows the trade on your roster.' : 'The offer is off MFL’s list.') : say('not_confirmed', verb === 'accept' ? 'MFL doesn’t show the trade yet. Check MFL before trying again.' : 'MFL still lists the offer. Check MFL before trying again.');
        } };
    },
  };
  const vague = (r) => U.format.writeOutcome(r).kind === 'unsure';

  // ---------- over the cap: it never blocks a trade. Each team over it accepts its own exact amount (ruling of September 28, 2026) ----------
  /** Whether the cap applies today. 'may' while that isn't settled and null when the dates can't say: both count as yes. The league asks for an acceptance either way. */
  const capOn = () => { const s = league(); return s ? capNow(s, now()) : null; };
  /** The season the cap is measured in: the page's own answer (trade_core.js), so the step and the builder never name two. */
  const capSeasonNow = () => { const s = league(); return s ? capYear(s, tradeWindow(s, now()), now()) : Number(cfg.season); };
  const askOf = (amount, accepted) => ({ year: capSeasonNow(), amount, was: accepted ?? null, off: capOn() === false, ...(capOn() === 'may' ? { may: true } : {}) });
  /** After a send the league refused because another amount has to be accepted. The page then shows that step (kit/act.js). */
  const askFor = (amount, accepted) => Object.freeze({ ...say('refused', `The league needs you to accept being over the cap by ${money(amount)} first. Nothing was sent.`), ask: Object.freeze(askOf(amount, accepted)) });
  const acceptedLine = (amount) => `You accept being over the ${capSeasonNow()} cap by ${money(amount)}.`;
  /** The league's own answer about the cap, in lines for the review. Stops when it can't be read while the cap applies, and asks when this owner hasn't accepted that exact amount. */
  function overCap(S, cap, fid, accepted) {
    const rows = cap?.status === 'blocked' ? cap.violations : [];
    if (!['ok', 'blocked'].includes(cap?.status) || !Array.isArray(rows) || (cap.status === 'blocked' && !rows.length) || rows.some((v) => !(Number(v?.amount_over) > 0))) {
      if (capOn() !== false) stop('The league couldn’t check the salary cap for this trade, so it can’t go through now. Try again in a minute.');
      return ['The league couldn’t read the cap for this trade. The cap doesn’t apply now, so the league’s own answer decides.'];
    }
    const id = (v) => `0000${String(v.franchise_id)}`.slice(-4), mine = rows.find((v) => id(v) === fid);
    if (mine && Number(mine.amount_over) !== accepted) throw new Ask(askOf(Number(mine.amount_over), accepted));
    return [...(mine ? [acceptedLine(Number(mine.amount_over))] : []), ...rows.filter((v) => v !== mine).map((v) => `${S.model.teams.find((t) => t.id === id(v))?.name ?? 'Another team'} would be over the cap by ${money(Number(v.amount_over))} and accepts that for itself.`)];
  }
  /** The loaded-contract limit does block. A check that is missing or couldn't be read never counts as passed. */
  function loadedOk(loaded) { if (loaded?.executable === true || (loaded?.status === 'ok' && loaded.executable !== false)) return; stop(['blocked', 'needs_drops'].includes(loaded?.status) ? 'This trade would put a team over the loaded-contract limit.' : 'The league couldn’t check the loaded-contract limit for this trade. Try again in a minute.'); }
  /** Whether an offer to this team can be accepted, by the league's own check: { lines, over }. over: the league has to be told this owner accepts the amount. */
  async function acceptable(S, fid, o, accepted) {
    const r = U.trades.review(await U.submit.trades.action(cfg, fid, 'preview', o.id, '').catch(() => null)); if (r.state !== 'ok') stop(r.why);
    const { c, capAck } = r.data; loadedOk(c.loaded_contracts);
    const lines = overCap(S, c.cap, fid, accepted), each = c.cap?.status === 'blocked' ? capAck?.per_franchise ?? [] : [], id = (f) => `0000${String(f.franchise_id)}`.slice(-4);
    if (c.cap?.status === 'blocked') for (const v of c.cap.violations) { const f = each.find((x) => id(x) === id(v)); if (id(v) !== fid && f?.status !== 'acknowledged') stop(`${S.model.teams.find((t) => t.id === id(v))?.name ?? 'The other team'} hasn’t accepted being over the cap by ${money(Number(v.amount_over))} yet. The trade can’t go through until that team does.`); }
    return { lines, over: c.cap?.status === 'blocked' && c.cap.violations.some((v) => id(v) === fid) };
  }
  /** Tells the league this owner accepts the amount on a pending offer. true only when the league saved this very amount, or says there is nothing to accept anymore. */
  async function saveOver(fid, raw, amount) {
    const r = await U.submit.trades.action(cfg, fid, 'ack_cap', String(raw.trade_id || raw.proposal_id || '').replace(/\D/g, ''), '').catch(() => null), b = r?.body || {};
    return !!r && r.ok && b.ok !== false && (b.code === 'nothing_to_acknowledge' || Number(b.cap_ack?.amount_over) === amount);
  }
  const label = (S, assets, capK) => [...assets.map((a) => (a.type === 'PLAYER' ? a.player_name || nameOf(S, a.player_id) : a.description)), ...(capK ? [`${money(capK * 1000)} of cap`] : [])].join(', ');

  /** A restructure or tag is for one season: the one MFL has open, before that season's contract deadline. Anything unknown stops here. */
  function open(S, season) {
    const s = league(); if (!s || !Number.isInteger(season)) stop('The league’s dates didn’t load. Refresh and try again.');
    if (season > Number(S.model.season)) throw new Early(notOpenYet(season));
    if (season !== Number(S.model.season) || offseasonOf(s, etDay(now()), now() / 1000).season !== season) stop(`The ${season} contract deadline has passed.`);
  }
  /** One of my players' contracts, read strictly from MFL's own text, or null. */
  const onBooks = (p, S) => { try { return parseContract({ salary: p.salary, contractYear: p.years, contractStatus: p.type, contractInfo: p.special }, Number(S.model.season)); } catch { return null; } };
  const about = (p, fid, season) => ({ L: cfg.leagueId, YEAR: String(season), leagueId: cfg.leagueId, year: String(season), dry_run: 0, commish_override_flag: 0, player_id: p.id, player_name: p.rawName, franchise_id: fid, franchise_name: p.franchiseName, position: p.rawPos, submitted_at_utc: new Date(now()).toISOString() });
  /** Restructures and tags go to the league's contract desk. Today it saves an owner's request for the commissioner, which is not a change on MFL. */
  async function sendContract(fid, payload) {
    if (cfg.contractWrites === false) return say('refused', 'Restructures and tags can’t be sent from this site yet. Nothing was sent.');
    const r = await U.submit.extend(cfg, fid, payload);
    if (r && r.status === 'held_for_commissioner') return say(/^Received/.test(r.reason || '') ? 'not_confirmed' : 'refused', r.reason || 'The commissioner enters this one.');
    // a yes in words this app doesn't know is not a no: never "nothing was changed" until MFL has been looked at
    if (r && r.state === 'refused' && /^(ok|applied|success|submitted|accepted|done)/i.test(r.status || '')) return say('not_confirmed', 'The league answered, but not in a way that proves the change. Check MFL before trying again.');
    return result(r);
  }

  /** keep: is given the agreed terms with MFL's contract text, for an extension that goes with a trade. The text never reaches a page. */
  async function contract({ playerId, kind, option, first, forSeason, estimate }, keep = null) {
    const { S, team, fid } = await ready(); const p = mine(team, playerId); const ext = kind === 'extension';
    const unsure = await tagLimits(p);
    if (forSeason > Number(S.model.season)) throw new Early(notOpenYet(forSeason));
    if (unsure) stop(unsure);
    const path = ext ? '/api/contracts/extension-options' : '/api/contracts/mym-options'; const box = ext ? 'ox' : 'om'; const rules = ext ? U.ownerExt : U.ownerMym;
    if (!ext && !U.ownerMym.KEYS.includes(option)) stop('Choose 2 or 3 years.'); if (ext && !['ext1', 'ext2', 'ext2-loaded'].includes(option)) stop('Choose 1 or 2 more years.');
    S[ext ? 'oxOn' : 'omOn'] = true; S[box] = rules.fresh();
    const what = ext ? 'extension' : 'MYM'; const older = ext ? U.submit.extensionOptions : U.submit.mymOptions; let answered = false, limit = null, counting = false;
    /** Why no MYM can be sent: how many are used couldn't be read, or none is left. Asked again when the terms are read right before sending. */
    const noneLeft = () => (ext ? '' : !limit ? 'This can’t be sent now: how many of your 4 MYMs you have used couldn’t be read. You can still add it to a plan.' : limit.used >= limit.max ? `You have used all ${limit.max} of your MYMs this season.` : '');
    /** His options from the league's own answer, asked every time the phone's rules ask; the older read only when the league server doesn't have it. */
    const options = async (c, f, id) => {
      const said = await leagueSays(ext ? 'extension' : 'midYear', { playerId: id }, `his ${what} options`); if (!said) { limit = null; if (counting && noneLeft()) stop(noneLeft()); return older(c, f, id); }
      answered = true; if (!ext) limit = said.limit; if (counting && noneLeft()) stop(noneLeft()); const d = ext ? said : said.player;
      if (!d) stop(`His ${what} options couldn’t be worked out by the league. Try again later.`);
      if (d.unread) stop('The league couldn’t check whether he already has a request. Try again.');
      return optionsFrom(d);
    };
    let failed = null; const asked = (c, f, id) => options(c, f, id).catch((e) => { failed = e; return { enabled: false }; });
    const C = rules.controller({ S, cfg, submit: { ...U.submit, [ext ? 'extensionOptions' : 'mymOptions']: asked }, render() {}, reload() {}, setTimeout: wait });
    await C.open(p.id); if (failed) throw failed;
    const X = S[box].sheet;
    if (!X) stop(phone.notOffered(path) ? `This can’t be done here yet: his ${what} prices can’t be read safely.` : `His ${what} options didn’t load. Try again.`);
    if (X.step === 'result') stop(X.result.text);
    if (!X.res.eligible) stop(String(X.res.detail || '') || (ext ? 'He can’t be extended now.' : 'He can’t get an MYM contract now.'));
    counting = true; if (noneLeft()) stop(noneLeft());
    C.choose(option); if (X.opt !== option) stop('That length isn’t available for him.');
    if (option === 'ext2-loaded') { C.typed(String(first)); const L = X.res.options.find((o) => o.key === option); const pv = rules.loadedPreview(L.constraints, X.y2 == null ? 0 : X.y2); if (pv.error) stop(pv.error); if (pv.y2 !== Number(first)) stop('Use whole thousands.'); }
    C.review(); const c = rules.chosen(X); if (X.step !== 'confirm' || !c) stop('Those terms couldn’t be worked out.');
    const season = Number(S.model.season); keep?.(c);
    return { key: `${fid}:player:${p.id}`, fid, title: ext ? `Extend ${p.name}` : `MYM contract: ${p.name}`, confirm: ext ? 'Extend him' : 'Make the contract', danger: true,
      terms: Object.freeze({ years: Object.freeze(c.years.map((amount, i) => Object.freeze({ season: season + i, amount }))), total: c.tcv, guaranteed: c.gtd }),
      lines: [...c.years.map((v, i) => `${season + i}: ${money(v)}`), `Total ${money(c.tcv)}, guaranteed ${money(c.gtd)}`, ...(limit ? [`MYMs used so far: ${limit.used} of ${limit.max}.`] : []),
        ...(answered && ext && option !== 'ext2-loaded' && Number.isInteger(estimate) && estimate !== c.years[1] ? [`This site had worked out ${money(estimate)} a year. The league’s price is the one used.`] : [])],
      async run() {
        let r = await C.confirm();
        if (X.step !== 'result') return say('refused', X.note || 'The price changed. Nothing was changed; review the new terms.');
        if (r && r.check) r = (await C.check()) || r;   // one look at MFL's own record before saying it isn't confirmed
        if (r && (r.kind === 'applied' || r.kind === 'already_extended')) return onMfl(fid, p.id, c.expected, r.text);
        return r && (r.kind === 'refused' || r.kind === 'mfl_refused') ? say('refused', r.text) : say('not_confirmed', (r && r.text) || 'Check MFL before trying again.');
      } };
  }
  /** The contract as MFL has it now. "Confirmed" needs MFL to show the terms that were sent. */
  async function onMfl(fid, id, expected, fine) {
    const flat = (x) => String(x || '').replace(/\s+/g, '').toLowerCase();
    const live = await U.submit.contractOnMfl(cfg, fid, id).catch(() => null); const info = live && (live.info ?? live.contractInfo ?? live.contract_info);
    return info && flat(info) === flat(expected) ? say('confirmed', fine) : say('not_confirmed', 'The league took it, but MFL’s roster doesn’t show these terms yet. Check MFL before trying again.');
  }

  async function market() {
    const base = await ready(); const { S, week } = base; const W = U.submit.waivers; const M = U.market;
    if (!week) stop('This week couldn’t be confirmed.');
    const said = await leagueSays('waivers', {}, 'the bidding window');
    S.mk = M.fresh(); S.dropCheck = U.moves.dropCheck;
    const got = async (ask, take) => { try { const r = await ask; const d = r && r.ok && r.body && r.body.ok !== false ? take(r.body) : null; return d ? { state: 'ok', data: d } : { state: 'error' }; } catch { return { state: 'error' }; } };
    // The league's one answer covers the window and every free agent's standing. Whether it is taking bids at all is still the older read's to say, so before
    // anything could be sent that is asked too, and anything but a plain yes means no.
    const older = said ? [SENDS_ENABLED === true ? got(W.state(cfg), (b) => b) : null, null] : [got(W.state(cfg), (b) => b), got(W.availability(cfg), (b) => b)];
    let [players, st, av, fa, pend, dates] = await Promise.all([loader.loadPlayers(), ...older, got(W.freeAgents(cfg), M.faIds), got(W.pending(cfg), M.pendRounds), loader.loadContractCalendar(), games(S, week)]);
    if (said) ({ st, av } = waiversFrom(said, SENDS_ENABLED === true ? st.data?.write_enabled === true : true));
    S.intel.players = usable(players, '/api/mfl-export', 'the player list'); S.intel.lcal = usable(dates, '/api/league-events', 'the league’s dates');
    S.mk.st = usable(st, '/api/waivers/state', 'the bidding window'); S.mk.av = usable(av, '/api/waivers/availability', 'the waiver schedule');
    S.mk.fa = usable(fa, '/api/mfl-export', 'the free agent list'); S.mk.pend = usable(pend, '/api/waivers/pending', 'your current bids');
    return base;
  }
  async function trading() {
    const base = await ready(); const { S } = base; S.tr = Object.assign(U.trades.fresh(), { league: cfg.leagueId, season: cfg.season });
    const r = await U.submit.trades.lock(cfg).catch(() => null); S.tr.lock = r && r.ok && r.body && r.body.trade_lock ? { state: 'ok', data: r.body.trade_lock } : { state: 'error' };
    return base;
  }
  async function offers(S, fid) {
    const said = await leagueSays('tradeOffers', {}, 'the list of offers');
    if (said) return [...said.incoming.map((raw) => [raw, true]), ...said.outgoing.map((raw) => [raw, false])].filter(([raw]) => raw.listed).map(([raw, incoming]) => ({ raw, incoming, id: raw.trade_id.replace(/\D/g, '') }));
    const r = await U.submit.trades.offers(cfg, fid).catch(() => null);
    if (!(r && r.ok && r.body && r.body.ok !== false && Array.isArray(r.body.incoming) && Array.isArray(r.body.outgoing))) usable(null, '/api/trades/proposals', 'the list of offers');
    return [...r.body.incoming.map((raw) => [raw, true]), ...r.body.outgoing.map((raw) => [raw, false])].map(([raw, incoming]) => ({ raw, incoming, id: String(raw.trade_id || raw.proposal_id || '').replace(/\D/g, '') }));
  }
  const findOffer = (list, id) => list.find((o) => o.id && o.id === String(id)) || stop('That offer is no longer on MFL’s list.');

  /** The phone's own result, in the kit's four outcomes. Only its "confirmed" (MFL read back and matched) is confirmed here. */
  function result(r) {
    const text = [r && r.text, r && r.reason].filter(Boolean).join(' ');
    return r && r.state === 'confirmed' ? say('confirmed', text) : r && r.state === 'refused' ? say('refused', text || 'Nothing changed on MFL.') : say('not_confirmed', text || 'Check MFL before trying again.');
  }

  const forMarket = marketActions({ U, cfg, phone, SENDS: SENDS_ENABLED === true, now, reads, league, trading, contract, stop, say, money, nameOf, vague, extensionOf, overCap, loadedOk, acceptedLine });
  Object.assign(build, forMarket.builders);

  const PLAYER_ACTIONS = ['extension', 'mym', 'restructure', 'tag', 'rookie_option', 'auction_contract', 'roster_move'];
  const heldUp = (r) => (r.state === 'sending' ? 'This is already being sent. Wait for its answer.' : `Pending: “${r.title}” was sent and MFL hasn’t confirmed it, so it may have gone through. ${waitWords(r)} It’s with your plan’s moves in Cap Plan, where MFL can be checked again.`);
  const soft = (r) => `Still pending: “${r.title}”. MFL hasn’t confirmed it, so it could still change this.`;
  /** A pending send is settled as soon as any read of MFL shows how it ended, not only when the next action is started. */
  const settleNow = (fid) => { const { model, readAt } = reads.forActions(); if (fid && model) pending.settle(fid, model, readAt ?? null); };
  const LISTS = { myBids: (d, readAt) => ({ bids: d.groups, readAt }), myOffers: (d, readAt) => (d.unread ? null : { offers: d.offers, readAt }), transactions: (d, readAt) => ({ trades: d.rows, readAt }), threeTeam: (d, readAt) => (d.unread ? null : { threes: d.trades, readAt }) };
  reads.subscribe?.((name, r) => { if (r?.state !== 'ready') return; const fid = session.current?.().fid; if (name === 'rosters') settleNow(fid); else if (LISTS[name] && fid && r.data) { const said = LISTS[name](r.data, r.readAt ?? null); if (said) pending.settleLists(fid, said); } });
  async function prepare(id, args = {}) {
    const missing = NOT_AVAILABLE.find((a) => a.id === id); if (missing) return no(missing.why, { notAvailable: true });
    if (!Object.hasOwn(build, id)) return no('That action doesn’t exist.', { notAvailable: true });
    const playerId = PLAYER_ACTIONS.includes(id) && args?.playerId != null ? String(args.playerId) : null;
    try {
      // what is pending for him is said first: the reason this can't go is that the last one isn't settled, whatever else is true of it
      const asks = (about) => ({ action: id, move: id === 'roster_move' ? args?.move : null, playerId, same: sameAs(id, args), touch: [playerId], ...about }), check = (fid, key, about) => { settleNow(fid); return pending.inTheWay(fid, { key, ...asks(about) }); };
      if (playerId) { const { fid } = await ready(), wait = check(fid, `${fid}:player:${playerId}`); if (wait) return no(heldUp(wait), { pending: true }); }
      const { key, fid, run, lines: said, about = {}, ...shown } = await build[id](args || {});
      const wait = check(fid, key, about); if (wait) return no(heldUp(wait), { pending: true });
      const lines = [...said, ...pending.warns(fid, asks(about)).map(soft)];
      const was = playerId ? contractMark(reads.forActions().model?.byId?.[playerId]) : null;
      const plan = Object.freeze({ ok: true, id, danger: false, ...shown, lines: Object.freeze(lines) });
      inside.set(plan, { plan, id, args, key, fid, run, playerId, was, about, at: now(), answer: null });
      return plan;
    } catch (e) { return no(e instanceof Stop ? e.message : 'This couldn’t be checked. Try again.', e instanceof Early ? { early: true } : e instanceof Ask ? { ask: e.ask } : {}); }
  }

  /** why(): asked right before anything goes out: the reason the page it was reviewed on is no longer the one on the screen, or null. */
  function send(plan, why = null) {
    if (SENDS_ENABLED !== true) return Promise.resolve(say('sending_off', OFF));
    const held = plan && inside.get(plan);
    if (!held) return Promise.resolve(say('refused', 'Review it again first. Nothing was sent.'));
    if (!held.answer) held.answer = once(held, why);   // a second click gets the first one's answer
    return held.answer;
  }
  /** Everything the review said, for telling whether any of it is different now. */
  const terms = (p) => JSON.stringify([p.title, p.lines, p.terms ?? null]);
  async function once(held, why) {
    const left = () => { if (!why) return null; try { const w = why(); return w ? say('refused', `${w} Nothing was sent.`) : null; } catch { return say('refused', 'This couldn’t be checked again, so nothing was sent.'); } };
    const { plan, id, args, key, fid, run, at, playerId, was, about } = held;
    const early = left(); if (early) return early;
    if (busy.has(key)) return say('refused', 'Something else for this is still being sent. Nothing more was sent.');
    if (now() - at > PLAN_KEPT_MS) return say('refused', 'This was reviewed a while ago. Review it again; nothing was sent.');
    busy.add(key); let sent = null, answer = null;
    try {
      const who = await session.check();   // asked again now: a sign-in can end, or change, between the review and the click
      if (!who.signedIn) return say('refused', `${who.why} Nothing was sent.`);
      if (who.fid !== fid) return say('refused', 'You’re signed in as another team now. Nothing was sent.');
      if (reads.snapshot('rosters').state !== 'ready') return say('refused', 'Your roster has changed or is out of date. Review it again; nothing was sent.');
      // the whole review once more on a fresh read, right before sending: who can be moved, the deadline, the limits, the cap and the price
      reads.invalidate(); const again = await prepare(id, args);
      if (!again.ok) return again.ask ? Object.freeze({ ...say('refused', `${again.why} Nothing was sent.`), ask: again.ask }) : say('refused', `${again.why} Nothing was sent.`);
      if (terms(again) !== terms(plan)) return say('refused', 'This changed after you reviewed it. Review the new terms; nothing was sent.');
      const late = left(); if (late) return late;   // the last thing asked. From the next line on it counts as sent, and leaving the page changes nothing
      sent = pending.begin(fid, { key, action: id, playerId: playerId ?? (id === 'add_player' && args?.add != null ? String(args.add) : null), title: plan.title, lines: plan.lines, was, same: sameAs(id, args), move: id === 'roster_move' ? args.move : null, ...(about.touch ? {} : { touch: [playerId] }), ...about });
      if (sent === null) return say('refused', 'This browser can’t keep a record of what you send, so nothing was sent. Free some space in it, or use another browser.');
      try { answer = await run(); return { ...answer, sendId: sent }; } finally { reads.invalidate(); }
    } catch (e) {
      return answer = e && (e.local || e instanceof Stop) ? say('refused', `${e instanceof Stop ? e.message : 'It couldn’t be sent.'} Nothing was sent.`) : say('not_confirmed', 'Something went wrong while sending. Check MFL before trying again.');
    } finally { busy.delete(key); if (sent) pending.end(fid, sent, answer?.outcome); }
  }

  return Object.freeze({ prepare, send, sending: () => SENDS_ENABLED === true, available: AVAILABLE, notAvailable: NOT_AVAILABLE });
}
