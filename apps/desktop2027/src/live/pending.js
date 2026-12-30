// What was sent and isn't settled yet, for one owner. A send whose answer never came, or that MFL doesn't show yet, stays Pending: it isn't known to have failed.
// While it is, the same thing can't be sent again, and neither can a move that couldn't be right if it did go through (ruling of December 30, 2026):
//   a cut, an add or an accepted trade     every other move of the same players or picks: owner, place, contract, offer
//   injured reserve or taxi                a cut, a trade or an offer of one, an add or another such move of his; his contract stays open
//   a contract or tag                      another contract, a cut, an add that drops him, a trade or an offer of one; injured reserve and taxi stay open
//   bids                                   the same group's bids. An offer: the same offer. An answer to an offer: any answer to that offer
// What isn't stopped but could still change is said in the review (warns). Research, plans, the trade block and a lineup are never held back: a lineup follows MFL's roster.
// It ends only by what MFL shows: it went through (completed); it didn't, by two whole reads well after the send that both still show things as they were (not_made); or MFL's
// lists moved on and no longer tell (unknown: an offer that may have been answered already, bids once the waiver run has been, a contract that became another one). One read
// without the change, or without him or the offer, proves nothing, because MFL's lists lag; a read that shows otherwise in between starts the count again. A contract or an accepted trade MFL never shows is the commissioner's to settle.
// Nobody clears one by saying so, and nothing here ever sends again. It is written before anything is sent, so a closed page or a second tab finds it. It holds what the
// owner already read in the review, and nothing private to MFL. It is this browser's own list: another device, or MFL's own site, isn't held back by it.
import { parseContract } from '../data/contract_text.js';
import { store as browser } from '../core/store.js';
import { placeFor } from '../core/whose.js';

/** The actions that write a contract. */
export const CONTRACT_SENDS = Object.freeze(['extension', 'mym', 'restructure', 'tag', 'rookie_option', 'auction_contract']);
const LATE_MS = 10 * 60 * 1000, APART_MS = 5 * 60 * 1000;   // how long after a send, and how far apart, two reads have to be to say it didn't happen
const MOST = 40, SEND_MS = 3 * 60 * 1000, CLOCKS_MS = 60 * 1000, MOMENT_MS = 30 * 1000, REPEATS = ['lineup', 'trade_block'], isContract = (r) => CONTRACT_SENDS.includes(r.action);
const good = (r) => r && typeof r === 'object' && typeof r.key === 'string' && typeof r.action === 'string' && ['sending', 'pending', 'completed', 'not_made', 'unknown'].includes(r.state) && Number.isFinite(r.at);
/** One contract as MFL has it, short enough to tell whether it changed. */
export const contractMark = (c) => (c ? JSON.stringify([c.salary ?? null, c.years ?? null, c.type ?? null, c.special ?? null].map((v) => (v === null ? null : String(v)))) : null);
/** The salaries a review promised, first season first, from its own lines: a year, its salary and, for a restructure, what it was. null when it names none. */
export const salariesIn = (lines) => { const l = lines.map((t) => /^20\d\d: \$([\d,]+)(?:, was \$[\d,]+)?$/.exec(t)).filter(Boolean).map((m) => Number(m[1].replace(/,/g, ''))); return l.length ? l : null; };
/** The first season those lines name, or null. */
const firstOf = (lines) => { const y = lines.map((t) => /^(20\d\d): \$/.exec(t)?.[1]).find(Boolean); return y ? Number(y) : null; };
/** Does MFL's contract pay exactly these salaries from here on? */
function pays(c, want, season) { try { const k = parseContract({ salary: c.salary, contractYear: c.years, contractStatus: c.type, contractInfo: c.special }, season); return k.remainingYears === want.length && want.every((v, i) => k.salarySchedule[i] === v); } catch { return false; } }
/** Where a roster move leaves him on this team: a place, or null for off the roster. */
const PLACE = { drop: null, to_ir: 'ir', from_ir: 'active', to_taxi: 'taxi', from_taxi: 'active' };
/** What two sends have to share to be the same thing: everything asked for, less a note and what only says a price was accepted. */
export const sameAs = (action, args = {}) => { const { accepted, estimate, base, opener, note, ...rest } = args; return JSON.stringify([action, Object.entries(rest).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))]); };
/** A player, a pick or an amount of cap, one name for each: an MFL id, or its own token. */
const thing = (t) => String(t).replace(/^P_/, '').replace(/^BB_0*(\d+)(?:\.0+)?$/, (_, n) => `BB_${n}`), named = (list) => [...new Set((list ?? []).filter((t) => t !== null && t !== undefined && t !== '').map(thing))];
/** What a move is about. The same amount of money in two trades doesn't make them the same thing. */
const things = (list) => named(list).filter((t) => !t.startsWith('BB_'));
/** What sort of move it is. */
export const sortOf = ({ action, move, answer }) => (CONTRACT_SENDS.includes(action) ? 'contract' : action === 'roster_move' ? (move === 'drop' ? 'own' : 'place') : action === 'add_player' || (action === 'trade_answer' && answer === 'accept') ? 'own' : action === 'waiver_bids' ? 'bids' : ['trade_offer', 'three_team_trade'].includes(action) ? 'offer' : 'other');
const STOPS = { own: ['own', 'place', 'contract', 'offer', 'bids'], place: ['own', 'place', 'bids', 'offer'], contract: ['own', 'contract', 'offer'] }, WARNS = { contract: ['place', 'bids'], bids: ['own', 'place', 'contract', 'offer'], offer: ['own', 'place', 'contract'] };
const waiting = (r) => r.state === 'sending' || r.state === 'pending', touched = (r) => r.touch ?? things([r.playerId]), meets = (r, list) => touched(r).some((t) => list.includes(t)), sortIn = (r) => r.sort ?? sortOf(r);
const WAITS = { own: 'Until MFL shows how it ended, nothing else can be done with the players or picks in it, except set a lineup', place: 'Until it’s settled he can’t be cut, traded or moved again', contract: 'Until it’s settled he can’t get another contract, be cut, or be put in a trade', bids: 'Until it’s settled that group can’t be changed again', offer: 'It can’t be sent a second time until it’s settled' };
/** What one that isn't settled holds back, in words. */
export const waitWords = (r) => `${WAITS[sortIn(r)] ?? WAITS.offer}.`;
/** Two lists of the same things in any order. */
const alike = (a, b) => a.length === b.length && a.every((x) => b.includes(x)), players = (list) => (list ?? []).filter((t) => /^\d+$/.test(t));
/** Why a send ended the way it did, where the state alone doesn't say. */
const WHY = { kept: 'MFL still showed it as it was at two later checks, so it can be sent again.', offer: 'MFL doesn’t list this offer. It may never have arrived, or it may have been answered or expired since. Look at your trades before you offer it again.',
  run: 'The waiver run has been since, so your list of bids no longer tells. Look at Results for what was awarded.', bids: 'MFL lists no bids for this group. They may never have arrived, or the waiver run may have been since. Look at Results.', contract: 'MFL shows another contract now, and not the one you sent. Look at it before you send another.',
  three: 'MFL lists a trade like this one, but not when it was made, or it is an earlier one still open. Look at your three-team trades before you send it again.',
  traded: 'MFL shows the trade was made, so the offer wasn’t canceled.', ahead: 'The trade went ahead before it could be called off.', let_go: 'He is on another team now, so it isn’t followed anymore. Nothing says it went through.' };
/** How a settled send ended, in a sentence. */
export const endWords = (r) => (r?.state === 'completed' ? 'MFL shows it now.' : r?.why ?? WHY.kept);
/** The players in a three-team trade, each with where he goes. */
const goes = (legs, of) => legs.flatMap((l) => of(l).map((id) => `${id}:${l.from}:${l.to}`));
const listeners = new Set();
export const onPending = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const tell = () => listeners.forEach((fn) => { try { fn(); } catch (e) { queueMicrotask(() => { throw e; }); } });

export function pendingSends({ store = browser, now = Date.now } = {}) {
  const at = (fid) => { const place = placeFor(store, fid); return { store: place.store, key: place.key(`sends.${fid}`) }; };
  const read = (fid) => { const p = at(fid), v = p.store.get(p.key, []); return Array.isArray(v) ? v.filter(good) : []; };
  const write = (fid, list) => { const p = at(fid), open = list.filter(waiting); const kept = p.store.set(p.key, list.filter((r) => waiting(r) || list.indexOf(r) < MOST - open.length)); tell(); return kept; };   // what isn't settled is never pushed out by what is
  /** A page that closed while it was sending never said how it ended. That is pending, never nothing. */
  const settled = (r) => (r.state === 'sending' && now() - r.at > SEND_MS ? { ...r, state: 'pending' } : r);
  const fates = new Map();   // how a send ended while this page was open, for a list that keeps what was sent on this visit
  const list = (fid) => read(fid).map(settled).filter((r) => r.state !== 'pending' || !REPEATS.includes(r.action));
  return Object.freeze({
    list,
    /** How an unclear send ended, { state: 'completed' | 'not_made' | 'unknown', why? }, or null while it hasn't. unknown: MFL no longer tells, or he is on another team. */
    fate(fid, id) { const r = list(fid).find((x) => x.id === id); return fates.get(id) ?? (r && !waiting(r) ? r : null); },
    /** What stands in the way of this move, or null. touch: every player and pick it is about. */
    inTheWay(fid, { key = null, action, move = null, answer = null, playerId = null, touch = [playerId], same = null, group = null, offerId = null }) {
      const rows = list(fid).filter(waiting), on = things(touch), next = sortOf({ action, move, answer });
      return rows.find((r) => r.state === 'sending' && r.key === key && (now() - r.at < MOMENT_MS || (!REPEATS.includes(r.action) && r.same === same)))
        ?? rows.find((r) => !REPEATS.includes(r.action) && ((same !== null && r.same === same) || (r.group != null && next === 'bids' && r.group === group) || (r.offerId != null && r.offerId === offerId) || (STOPS[sortIn(r)]?.includes(next) && meets(r, on)))) ?? null;
    },
    /** Whatever isn't settled about one player, or null. */
    about: (fid, id) => list(fid).find((r) => waiting(r) && !REPEATS.includes(r.action) && meets(r, [thing(id)])) ?? null,
    /** What isn't settled and could still change what this move is about, though it doesn't stop it. */
    warns(fid, { action, move = null, answer = null, touch = [] }) { const on = things(touch), next = sortOf({ action, move, answer }); return list(fid).filter((r) => waiting(r) && WARNS[sortIn(r)]?.includes(next) && meets(r, on)); },
    /** Its id, or null when this browser couldn't keep a record of it: then it must not be sent. */
    begin(fid, { key, action, playerId = null, title = '', lines = [], was = null, same = null, move = null, answer = null, touch = [playerId], group = null, bids = null, by = null, offerId = null, deal = null }) {
      const id = `${now()}-${Math.random().toString(36).slice(2, 8)}`, text = lines.map(String), more = Object.fromEntries(Object.entries({ group, bids, by, offerId, deal: deal && { ...deal, ...(deal.give ? { give: named(deal.give), get: named(deal.get) } : {}) } }).filter(([, v]) => v !== null));
      const kept = write(fid, [{ id, key, action, playerId: playerId === null ? null : String(playerId), title, lines: text.slice(0, 12), want: CONTRACT_SENDS.includes(action) ? salariesIn(text) : null, ...(CONTRACT_SENDS.includes(action) && firstOf(text) ? { from: firstOf(text) } : {}), was, same, move, sort: sortOf({ action, move, answer }), touch: things(touch), ...more, at: now(), state: 'sending' }, ...read(fid)]); if (kept || REPEATS.includes(action)) return id;
      write(fid, read(fid).filter((r) => r.id !== id)); return null;
    },
    /** outcome: confirmed takes it off the pending list, refused forgets it, and anything else keeps it pending. */
    end(fid, id, outcome) { write(fid, read(fid).flatMap((r) => (r.id !== id ? [r] : outcome === 'confirmed' ? [{ ...r, state: 'completed', doneAt: now() }] : outcome === 'refused' || REPEATS.includes(r.action) ? [] : [{ ...r, state: 'pending' }]))); },
    /**
     * model: every team's players as MFL shows them now ({ season, teams: [{ id, players }], byId }), readAt: when. Completed only when MFL shows what was sent, on this team.
     * Somebody on another team now can't be moved or signed here again, so a send about him is let go; nothing says it happened. Somebody on no team at all may only be
     * missing from one read, so a contract waits, and a cut is completed only by a second read, well apart, that doesn't list him either. An accepted trade is settled here only
     * when it is players for players: picks and cap show only in the league's log, and a player can get there by another trade.
     */
    settle(fid, model, readAt = null) {
      if (!model?.byId || !model.teams?.some((t) => t.id === fid && t.players?.length)) return false;
      const spot = (id) => model.byId[id], here = (id) => spot(id)?.franchiseId === fid;
      return each(fid, readAt, (r, { done, not, odd, gone, still, back }) => {
        const c = spot(r.playerId), own = c?.franchiseId === fid;
        // an accepted trade, or an offer the other team accepted: every player is where the trade puts him
        if (['accept', 'offer'].includes(r.deal?.kind)) { const get = players(r.deal.get), give = players(r.deal.give), to = r.deal.to; return get.length && give.length && get.length + give.length === named([...r.deal.get, ...r.deal.give]).length && get.every(here) && give.every((id) => (to ? spot(id)?.franchiseId === to : !here(id))) ? done() : still; }
        if (!r.playerId) return still;
        if (isContract(r)) {
          if (!c || !own) return c ? null : still;
          if (r.was === null || contractMark(c) === r.was) return back;   // declined, held or lost look the same from here: the commissioner's to settle
          const on = r.from ? Number(model.season) - r.from : 0;   // contracts have rolled over since: every one reads differently, so only the rest of the one sent says anything
          if (on > 0) return r.want && r.want.length > on && pays(c, r.want.slice(on), Number(model.season)) ? done() : back;
          return r.want && pays(c, r.want, Number(model.season)) ? done() : odd(WHY.contract);
        }
        if (r.action === 'add_player') return own ? done() : c ? null : not();
        if (!(r.move in PLACE)) return still;
        if (c && !own) return null;
        if (PLACE[r.move] !== null) return !c ? still : c.status === PLACE[r.move] ? done() : not();
        return c ? not() : gone();
      });
    },
    /**
     * This owner's own lists on MFL, each whole: bids [{ round, picks: [{ add_pid, bid_dollars, drop_pid }] }], offers [{ id, incoming, team, give, get }], trades the league's
     * log as MFL writes it ({ type: 'TRADE', timestamp, franchise, franchise2, franchise1_gave_up, franchise2_gave_up }), threes this owner's three-team trades, over or not.
     */
    settleLists(fid, { bids = null, offers = null, trades = null, threes = null, readAt = null }) {
      const one = (p) => [String(p.add_pid), Number(p.bid_dollars), String(p.drop_pid || '')].join(':'), list = (t) => named(String(t ?? '').split(',').map((x) => x.trim()));
      const made = (r) => trades?.some((t) => { const us = t.franchise === fid; if (t.type !== 'TRADE' || Number(t.timestamp) * 1000 < r.at - CLOCKS_MS || (us ? t.franchise2 : t.franchise) !== r.deal.to || !(us || t.franchise2 === fid)) return false;
        return alike(list(us ? t.franchise1_gave_up : t.franchise2_gave_up), r.deal.give) && alike(list(us ? t.franchise2_gave_up : t.franchise1_gave_up), r.deal.get); }) === true;
      return each(fid, readAt, (r, { done, not, odd, still, ended, back, twiceDone }) => {
        const kind = r.deal?.kind;
        if (bids && r.bids) {
          const there = (bids.find((g) => g.round === r.group)?.picks ?? []).map(one), late = readAt !== null && r.by && readAt >= r.by;
          if (alike(there, r.bids.map(one)) && (there.length || (r.by && !late))) return there.length ? done() : twiceDone();   // no bids at all, once the run has been, says nothing
          return late ? ended('unknown', WHY.run) : there.length || r.by ? not() : odd(WHY.bids);
        }
        if (trades && kind === 'cancel') return made(r) ? ended('not_made', WHY.traded) : r.off?.length === 2 && readAt >= r.off[1] ? done() : still;
        if (trades && ['accept', 'offer'].includes(kind)) return made(r) ? done() : still;
        if (offers && kind === 'offer') return offers.some((o) => !o.incoming && o.team === r.deal.to && alike(named(o.give), r.deal.give) && alike(named(o.get), r.deal.get)) ? done() : odd(WHY.offer);
        // an offer that is gone may have been accepted first, so a cancel waits for the league's log to show it wasn't
        if (offers && ['answer', 'cancel'].includes(kind)) return offers.some((o) => o.id === r.offerId) ? not() : kind === 'answer' ? twiceDone() : readAt === null ? still : !r.off?.length ? { ...back, off: [readAt] } : r.off.length < 2 && readAt - r.off[0] >= APART_MS ? { ...r, off: [r.off[0], readAt] } : still;
        if (threes && kind === 'three') { const want = goes(r.deal.legs, (l) => players(l.tokens)); const same = threes.filter((t) => t.startedBy === fid && alike(t.others, r.deal.teams) && alike(goes(t.legs, (l) => l.refs.filter((x) => /^p\d/.test(x)).map((x) => x.slice(1))), want)); return same.some((t) => t.at !== null && t.at >= r.at - CLOCKS_MS) ? done() : same.some((t) => t.at === null || !t.over) ? odd(WHY.three) : not(); }
        if (threes && kind === 'three_cancel') { const t = threes.find((x) => x.id === r.deal.id); return !t ? still : t.state === 'off' ? done() : t.over || t.state === 'running' ? ended('not_made', WHY.ahead) : not(); }
        return still;
      });
    },
    /** The owner has read how it ended. Only what is settled comes off: what isn't stays until MFL shows it. */
    dismiss(fid, id) { write(fid, read(fid).filter((r) => r.id !== id || waiting(r))); },
  });
  /** One pass over what is pending. look(r, says) answers the record as it stands after this read, or null to let it go. */
  function each(fid, readAt, look) {
    let changed = false;
    const next = list(fid).flatMap((r) => {
      if (r.state !== 'pending') return [r];
      const { gone: _g, kept: _k, seen, off, ...plain } = r, end = (state, why) => ({ ...plain, state, ...(why ? { why } : {}), doneAt: now() });
      const hold = seen || off || _g !== undefined || _k !== undefined ? plain : r;   // as it was sent: nothing seen since counts anymore
      // the same answer from two reads well apart, with none in between that said otherwise. early: true once MFL would show what was sent, not only well after it
      const twice = (state, why, early = false) => { const as = `${state}:${why ?? ''}`; if (readAt === null) return r; if (readAt - r.at < (early ? 0 : LATE_MS)) return hold;
        return seen?.as !== as ? { ...plain, seen: { as, at: readAt } } : readAt - seen.at >= APART_MS ? end(state, why) : r; };
      const to = look(r, { still: r, back: hold, done: () => end('completed'), ended: end, twiceDone: () => twice('completed', undefined, true), gone: () => twice('completed', undefined, true), not: () => twice('not_made', WHY.kept), odd: (why) => twice('unknown', why) });
      if (to !== r) { changed = true; if (!to || !waiting(to)) fates.set(r.id, to ?? { state: 'unknown', why: WHY.let_go }); } return to ? [to] : [];
    });
    if (changed) write(fid, next); return changed;
  }
}
/** The one list every page and every send reads. */
export const pending = pendingSends();
/** Of one kept list, what isn't settled: "Clear everything" leaves that, or the same move could be sent twice. null when the key is something else, or nothing is waiting. */
export const unsettledIn = (store, key) => { if (!/^sends\.\d{4}(?:\.by\.\d{4})?$/.test(key)) return null; const v = store.get(key, []), open = Array.isArray(v) ? v.filter((r) => good(r) && waiting(r) && !REPEATS.includes(r.action)) : []; return open.length ? open : null; };
