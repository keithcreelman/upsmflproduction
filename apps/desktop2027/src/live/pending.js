// What was sent and isn't settled yet, for one owner. A send whose answer never came, or that MFL doesn't show yet, stays Pending. What a pending one holds back:
//   a contract          another contract move for that player, and nothing else: starting, trading or cutting him is for the other actions to allow
//   a cut               the same cut again, and a new contract for him: both can't be right
//   anything else       the very same thing sent again (the same offer), and nothing else
//   a lineup, a block   nothing. Sending the same list twice changes nothing, and a lineup can't wait, so neither is kept once it has been sent
// While a send is still on its way it also holds back anything else for the same thing, for a moment: a page that closed can't say it ended, so that never lasts.
// It is settled only by what MFL shows: the terms that were sent, on this team; or for a roster move, the place he was sent to. Where MFL can't show it, the owner
// settles it by hand after looking (settleByHand). It is written before anything is sent, so a closed page or a second tab finds it. It holds what the owner already
// read in the review, and nothing private to MFL.
import { parseContract } from '../data/contract_text.js';
import { store as browser } from '../core/store.js';
import { placeFor } from '../core/whose.js';

/** The actions that write a contract. Only these are held back by a pending one. */
export const CONTRACT_SENDS = Object.freeze(['extension', 'mym', 'restructure', 'tag', 'rookie_option', 'auction_contract']);
const MOST = 40, SEND_MS = 3 * 60 * 1000, MOMENT_MS = 30 * 1000, REPEATS = ['lineup', 'trade_block'], isContract = (r) => CONTRACT_SENDS.includes(r.action);
const good = (r) => r && typeof r === 'object' && typeof r.key === 'string' && typeof r.action === 'string' && ['sending', 'pending', 'completed'].includes(r.state) && Number.isFinite(r.at);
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
const listeners = new Set();
export const onPending = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const tell = () => listeners.forEach((fn) => { try { fn(); } catch (e) { queueMicrotask(() => { throw e; }); } });

export function pendingSends({ store = browser, now = Date.now } = {}) {
  const at = (fid) => { const place = placeFor(store, fid); return { store: place.store, key: place.key(`sends.${fid}`) }; };
  const read = (fid) => { const p = at(fid), v = p.store.get(p.key, []); return Array.isArray(v) ? v.filter(good) : []; };
  const write = (fid, list) => { const p = at(fid), open = list.filter((r) => r.state !== 'completed'); p.store.set(p.key, list.filter((r) => r.state !== 'completed' || list.indexOf(r) < MOST - open.length)); tell(); };   // what isn't settled is never pushed out by what is
  /** A page that closed while it was sending never said how it ended. That is pending, never nothing. */
  const settled = (r) => (r.state === 'sending' && now() - r.at > SEND_MS ? { ...r, state: 'pending' } : r);
  const list = (fid) => read(fid).map(settled).filter((r) => r.state !== 'pending' || !REPEATS.includes(r.action));
  return Object.freeze({
    list,
    /** What stands in the way of this action, or null. A contract on its way holds back contracts for him, never a cut or a move. */
    inTheWay(fid, { key, action, playerId = null, same = null }) {
      const rows = list(fid);
      return rows.find((r) => r.state === 'sending' && r.key === key && (isContract(r) ? CONTRACT_SENDS.includes(action) : now() - r.at < MOMENT_MS || (!REPEATS.includes(r.action) && r.same === same))) ?? rows.find((r) => r.state === 'pending' && (isContract(r) ? CONTRACT_SENDS.includes(action) && playerId && r.playerId === String(playerId) : (same !== null && r.same === same) || (r.move === 'drop' && playerId && r.playerId === String(playerId) && CONTRACT_SENDS.includes(action)))) ?? null;
    },
    begin(fid, { key, action, playerId = null, title = '', lines = [], was = null, same = null, move = null }) { const id = `${now()}-${Math.random().toString(36).slice(2, 8)}`; write(fid, [{ id, key, action, playerId: playerId === null ? null : String(playerId), title, lines: lines.map(String).slice(0, 12), want: CONTRACT_SENDS.includes(action) ? salariesIn(lines.map(String)) : null, was, same, move, at: now(), state: 'sending' }, ...read(fid)]); return id; },
    /** outcome: confirmed takes it off the pending list, refused forgets it, and anything else keeps it pending. */
    end(fid, id, outcome) { write(fid, read(fid).flatMap((r) => (r.id !== id ? [r] : outcome === 'confirmed' ? [{ ...r, state: 'completed', doneAt: now() }] : outcome === 'refused' || REPEATS.includes(r.action) ? [] : [{ ...r, state: 'pending' }]))); },
    /**
     * model: every team's players as MFL shows them now ({ season, teams: [{ id, players }], byId }). Completed only when MFL shows what was sent, on this team. A contract
     * send for somebody who is on another team now can't be completed or tried again, so it is let go; nothing says it happened. Somebody on no team at all may only be missing
     * from one read, so a contract waits and a cut is completed only by a second, later read that doesn't list him either (readAt says which read this is). A cut of somebody
     * who turns up on another team isn't called completed: a trade does that too.
     */
    settle(fid, model, readAt = null) {
      if (!model?.byId || !model.teams?.some((t) => t.id === fid && t.players?.length)) return false;
      let changed = false; const done = (r) => { changed = true; return [{ ...r, state: 'completed', doneAt: now() }]; };
      const next = list(fid).flatMap((r) => {
        if (r.state !== 'pending' || !r.playerId) return [r];
        const c = model.byId[r.playerId], own = c?.franchiseId === fid;
        if (isContract(r)) { if (c && !own) { changed = true; return []; } return own && r.want && contractMark(c) !== r.was && pays(c, r.want, Number(model.season)) ? done(r) : [r]; }
        if (r.action === 'add_player') return own ? done(r) : [r];
        if (!(r.move in PLACE)) return [r];
        if (PLACE[r.move] !== null) return own && c.status === PLACE[r.move] ? done(r) : [r];
        const { gone, ...back } = r; if (c) { if (gone !== undefined) changed = true; return [back]; }
        if (readAt === null || gone === readAt) return [r];
        if (gone !== undefined) return done(back); changed = true; return [{ ...r, gone: readAt }];
      });
      if (changed) write(fid, next); return changed;
    },
    /** The owner looked at MFL, or heard from the commissioner, and it didn't happen: nothing is held back by it any more. Changes only this list. */
    settleByHand(fid, id) { write(fid, read(fid).filter((r) => r.id !== id)); },
  });
}
/** The one list every page and every send reads. */
export const pending = pendingSends();
