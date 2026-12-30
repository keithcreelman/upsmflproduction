// What was sent and isn't settled yet, for one owner. A send whose answer never came, or that MFL doesn't show yet, stays Pending: it isn't known to have failed.
// While it is, the same thing can't be sent again, and neither can a move that couldn't be right if it did go through (ruling of December 30, 2026):
//   a cut, an add or an accepted trade     every other move of the same players or picks: owner, place, contract, offer
//   injured reserve or taxi                a cut, a trade, an add or another such move of his; his contract stays open
//   a contract or tag                      another contract, a cut, an add that drops him or a trade accepted with him; injured reserve and taxi stay open
//   bids                                   the same group's bids. An offer: the same offer. An answer to an offer: any answer to that offer
// What isn't stopped but could still change is said in the review (warns). Research, plans, the trade block and a lineup are never held back: a lineup follows MFL's roster.
// It ends only by what MFL shows: it went through (completed), or, for a move of one player, a bid or an offer, two whole reads well after the send that both show it
// didn't (not_made). One read without the change proves nothing, because MFL's lists lag. A contract or an accepted trade MFL never shows is the commissioner's to settle.
// Nobody clears one by saying so, and nothing here ever sends again. It is written before anything is sent, so a closed page or a second tab finds it. It holds what the
// owner already read in the review, and nothing private to MFL. It is this browser's own list: another device, or MFL's own site, isn't held back by it.
import { parseContract } from '../data/contract_text.js';
import { store as browser } from '../core/store.js';
import { placeFor } from '../core/whose.js';

/** The actions that write a contract. */
export const CONTRACT_SENDS = Object.freeze(['extension', 'mym', 'restructure', 'tag', 'rookie_option', 'auction_contract']);
const LATE_MS = 10 * 60 * 1000, APART_MS = 5 * 60 * 1000;   // how long after a send, and how far apart, two reads have to be to say it didn't happen
const MOST = 40, SEND_MS = 3 * 60 * 1000, MOMENT_MS = 30 * 1000, REPEATS = ['lineup', 'trade_block'], isContract = (r) => CONTRACT_SENDS.includes(r.action);
const good = (r) => r && typeof r === 'object' && typeof r.key === 'string' && typeof r.action === 'string' && ['sending', 'pending', 'completed', 'not_made'].includes(r.state) && Number.isFinite(r.at);
/** One contract as MFL has it, short enough to tell whether it changed. */
export const contractMark = (c) => (c ? JSON.stringify([c.salary ?? null, c.years ?? null, c.type ?? null, c.special ?? null].map((v) => (v === null ? null : String(v)))) : null);
/** The salaries a review promised, first season first, from its own lines: a year, its salary and, for a restructure, what it was. null when it names none. */
export const salariesIn = (lines) => { const l = lines.map((t) => /^20\d\d: \$([\d,]+)(?:, was \$[\d,]+)?$/.exec(t)).filter(Boolean).map((m) => Number(m[1].replace(/,/g, ''))); return l.length ? l : null; };
/** Does MFL's contract pay exactly these salaries from here on? */
function pays(c, want, season) { try { const k = parseContract({ salary: c.salary, contractYear: c.years, contractStatus: c.type, contractInfo: c.special }, season); return k.remainingYears === want.length && want.every((v, i) => k.salarySchedule[i] === v); } catch { return false; } }
/** Where a roster move leaves him on this team: a place, or null for off the roster. */
const PLACE = { drop: null, to_ir: 'ir', from_ir: 'active', to_taxi: 'taxi', from_taxi: 'active' };
/** What two sends have to share to be the same thing: everything asked for, less a note and what only says a price was accepted. */
export const sameAs = (action, args = {}) => { const { accepted, estimate, base, opener, note, ...rest } = args; return JSON.stringify([action, Object.entries(rest).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))]); };
/** A player or a pick, one name for each: an MFL id, or a pick's own token. */
const thing = (t) => String(t).replace(/^P_/, ''), things = (list) => [...new Set((list ?? []).filter((t) => t !== null && t !== undefined && t !== '').map(thing))];
/** What sort of move it is. */
export const sortOf = ({ action, move, answer }) => (CONTRACT_SENDS.includes(action) ? 'contract' : action === 'roster_move' ? (move === 'drop' ? 'own' : 'place') : action === 'add_player' || (action === 'trade_answer' && answer === 'accept') ? 'own' : action === 'waiver_bids' ? 'bids' : ['trade_offer', 'three_team_trade'].includes(action) ? 'offer' : 'other');
const STOPS = { own: ['own', 'place', 'contract', 'offer', 'bids'], place: ['own', 'place', 'bids'], contract: ['own', 'contract'] }, WARNS = { place: ['offer'], contract: ['offer', 'place', 'bids'], bids: ['own', 'place', 'contract', 'offer'], offer: ['own', 'place', 'contract'] };
const waiting = (r) => r.state === 'sending' || r.state === 'pending', touched = (r) => r.touch ?? things([r.playerId]), meets = (r, list) => touched(r).some((t) => list.includes(t)), sortIn = (r) => r.sort ?? sortOf(r);
const WAITS = { own: 'Until MFL shows how it ended, nothing else can be done with the players or picks in it, except set a lineup', place: 'Until it’s settled he can’t be cut, traded or moved again', contract: 'Until it’s settled he can’t get another contract, be cut, or be in a trade you accept', bids: 'Until it’s settled that group can’t be changed again', offer: 'It can’t be sent a second time until it’s settled' };
/** What one that isn't settled holds back, in words. */
export const waitWords = (r) => `${WAITS[sortIn(r)] ?? WAITS.offer}.`;
/** Two lists of the same things in any order. */
const alike = (a, b) => a.length === b.length && a.every((x) => b.includes(x)), players = (list) => list.filter((t) => /^\d+$/.test(t));
const listeners = new Set();
export const onPending = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const tell = () => listeners.forEach((fn) => { try { fn(); } catch (e) { queueMicrotask(() => { throw e; }); } });

export function pendingSends({ store = browser, now = Date.now } = {}) {
  const at = (fid) => { const place = placeFor(store, fid); return { store: place.store, key: place.key(`sends.${fid}`) }; };
  const read = (fid) => { const p = at(fid), v = p.store.get(p.key, []); return Array.isArray(v) ? v.filter(good) : []; };
  const write = (fid, list) => { const p = at(fid), open = list.filter(waiting); p.store.set(p.key, list.filter((r) => waiting(r) || list.indexOf(r) < MOST - open.length)); tell(); };   // what isn't settled is never pushed out by what is
  /** A page that closed while it was sending never said how it ended. That is pending, never nothing. */
  const settled = (r) => (r.state === 'sending' && now() - r.at > SEND_MS ? { ...r, state: 'pending' } : r);
  const fates = new Map();   // how a send ended while this page was open, for a list that keeps what was sent on this visit
  const list = (fid) => read(fid).map(settled).filter((r) => r.state !== 'pending' || !REPEATS.includes(r.action));
  return Object.freeze({
    list,
    /** How an unclear send ended: 'completed', 'not_made', 'let_go' (he is on another team, so nothing says it happened), or null while it hasn't. */
    fate(fid, id) { const now = list(fid).find((r) => r.id === id)?.state; return fates.get(id) ?? (now === 'completed' || now === 'not_made' ? now : null); },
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
    begin(fid, { key, action, playerId = null, title = '', lines = [], was = null, same = null, move = null, answer = null, touch = [playerId], group = null, bids = null, offerId = null, deal = null }) {
      const id = `${now()}-${Math.random().toString(36).slice(2, 8)}`, text = lines.map(String), more = Object.fromEntries(Object.entries({ group, bids, offerId, deal }).filter(([, v]) => v !== null));
      write(fid, [{ id, key, action, playerId: playerId === null ? null : String(playerId), title, lines: text.slice(0, 12), want: CONTRACT_SENDS.includes(action) ? salariesIn(text) : null, was, same, move, sort: sortOf({ action, move, answer }), touch: things(touch), ...more, at: now(), state: 'sending' }, ...read(fid)]); return id;
    },
    /** outcome: confirmed takes it off the pending list, refused forgets it, and anything else keeps it pending. */
    end(fid, id, outcome) { write(fid, read(fid).flatMap((r) => (r.id !== id ? [r] : outcome === 'confirmed' ? [{ ...r, state: 'completed', doneAt: now() }] : outcome === 'refused' || REPEATS.includes(r.action) ? [] : [{ ...r, state: 'pending' }]))); },
    /**
     * model: every team's players as MFL shows them now ({ season, teams: [{ id, players }], byId }), readAt: when. Completed only when MFL shows what was sent, on this team.
     * Somebody on another team now can't be moved or signed here again, so a send about him is let go; nothing says it happened. Somebody on no team at all may only be
     * missing from one read, so a contract waits, and a cut is completed only by a second, later read that doesn't list him either.
     */
    settle(fid, model, readAt = null) {
      if (!model?.byId || !model.teams?.some((t) => t.id === fid && t.players?.length)) return false;
      const spot = (id) => model.byId[id], here = (id) => spot(id)?.franchiseId === fid;
      return each(fid, readAt, (r, { done, not, gone, still }) => {
        const c = spot(r.playerId), own = c?.franchiseId === fid;
        if (r.deal?.kind === 'accept') { const get = players(r.deal.get), give = players(r.deal.give); return get.length + give.length && get.every(here) && !give.some(here) ? done() : still; }
        if (!r.playerId) return still;
        if (isContract(r)) return c && !own ? null : own && r.want && contractMark(c) !== r.was && pays(c, r.want, Number(model.season)) ? done() : still;
        if (r.action === 'add_player') return own ? done() : c ? null : not();
        if (!(r.move in PLACE)) return still;
        if (c && !own) return null;
        if (PLACE[r.move] !== null) return !c ? still : c.status === PLACE[r.move] ? done() : not();
        return c ? not() : gone();
      });
    },
    /** This owner's own lists on MFL, whole: bids [{ round, picks: [{ add_pid, bid_dollars, drop_pid }] }] or offers [{ id, incoming, team, give, get }]. */
    settleLists(fid, { bids = null, offers = null, readAt = null }) {
      const one = (p) => [String(p.add_pid), Number(p.bid_dollars), String(p.drop_pid || '')].join(':');
      return each(fid, readAt, (r, { done, not, still }) => {
        if (bids && r.bids) return alike((bids.find((g) => g.round === r.group)?.picks ?? []).map(one), r.bids.map(one)) ? done() : not();
        if (offers && r.deal?.kind === 'offer') return offers.some((o) => !o.incoming && o.team === r.deal.to && alike(things(o.give), r.deal.give) && alike(things(o.get), r.deal.get)) ? done() : not();
        if (offers && r.deal?.kind === 'answer') return offers.some((o) => o.id === r.offerId) ? not() : done();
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
      const { gone: g, kept: k, ...plain } = r, end = (state) => ({ ...plain, state, doneAt: now() });
      const to = look(r, { still: r, done: () => end('completed'),
        // not on any team: twice, by two reads
        gone: () => (readAt === null || g === readAt ? r : g !== undefined ? end('completed') : { ...plain, gone: readAt }),
        // MFL still shows it as it was: twice, both well after the send and well apart
        not: () => (readAt === null || readAt - r.at < LATE_MS ? (g !== undefined ? plain : r) : k === undefined ? { ...plain, kept: readAt } : readAt - k >= APART_MS ? end('not_made') : r) });
      if (to !== r) { changed = true; if (!to || !waiting(to)) fates.set(r.id, to ? to.state : 'let_go'); } return to ? [to] : [];
    });
    if (changed) write(fid, next); return changed;
  }
}
/** The one list every page and every send reads. */
export const pending = pendingSends();
