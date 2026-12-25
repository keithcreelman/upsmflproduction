// A live draft for Draft Night, from the room server's shared board. It asks one question, "is there a newer board?", and nothing else: never an owner's own view,
// a request or the switch, and it has nothing to send with. The board holds only what MFL has confirmed; of that, only what the show needs is kept here.
//
// The show never waits for it. read() answers at once from what is already in memory. The next question goes out by itself, one at a time, when the server said to
// ask again. The server reads MFL once every 20 seconds at most, however many are watching: twenty shows cost MFL what one does. A show does count as somebody
// watching, though: with no Draft Room open, the first show is what starts those reads. With one open, a show adds none.
const TIMEOUT = 20000, LOST = Object.freeze({ first: 40000, most: 300000 }), LEAST = 1000;
/** With no new reading of MFL for this long while picks are still to come, the board counts as old. The server reads MFL less often before 8 a.m. ET. */
export const OLD = Object.freeze({ day: 120000, night: 720000 });
const hourET = new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' });

const slot = (r, p) => Number.isInteger(r) && r > 0 && Number.isInteger(p) && p > 0, team = (v) => typeof v === 'string' && /^\d{4}$/.test(v), time = (v) => Number.isFinite(v) && v > 0;
const DRAFT_PICK = /^[df]\d{4}-\d-\d\d$/, SLOT = /^\d\.\d\d$/, STATES = ['applied', 'pending', 'failed'];
/** What MFL shows of the rookie contracts, by pick. Optional: the league's server doesn't send it yet, and without it the show says a contract is scheduled, never that it's in MFL. */
const contractsOf = (c) => (c && typeof c === 'object' && !Array.isArray(c) ? Object.fromEntries(Object.entries(c).filter(([k, v]) => SLOT.test(k) && STATES.includes(v))) : {});
/** The board, copied field by field. null when it isn't one: then what was on the air stays. A row that makes no sense spoils the whole answer, because a board with a hole in it would be wrong on the air. */
export function boardOf(b) {
  const order = b?.order, picks = b?.picks, trades = b?.trades ?? [];
  if (!Array.isArray(order) || !order.length || !Array.isArray(picks) || !Array.isArray(trades)) return null;
  if (!order.every((o) => Array.isArray(o) && slot(o[0], o[1]) && team(o[2])) || !picks.every((p) => Array.isArray(p) && slot(p[0], p[1]) && team(p[2]) && typeof p[3] === 'string' && p[3] !== '' && time(p[4]))) return null;
  if (!trades.every((t) => Array.isArray(t) && time(t[0]) && team(t[1]) && team(t[2]) && Array.isArray(t[3]) && Array.isArray(t[4]))) return null;
  const refs = (list) => list.filter((r) => typeof r === 'string' && DRAFT_PICK.test(r));
  return { opensAt: time(b.event?.opensAt) ? b.event.opensAt : null, order: order.map(([r, p, t]) => [r, p, t]),
    picks: picks.map(([round, pick, franchiseId, playerId, at, by]) => ({ round, pick, franchiseId, playerId, at: at * 1000, byCommissioner: by === true || by === 1, confirmed: true })),
    trades: trades.map(([at, a, c, gaveA, gaveC]) => [at, a, c, refs(gaveA), refs(gaveC)]), contracts: contractsOf(b.contracts) };
}

/** server: SHOW_SERVER. real: this computer's clock, used only to measure how long ago an answer came. */
export function createRoomFeed({ server, real = () => Date.now(), timeout = TIMEOUT }) {
  if (server?.practice !== true || typeof server.read !== 'function') throw new Error('Draft Night: no server to read');
  let board = null, year = null, version = null, readAt = null, checking = false, asOf = null, heardAt = null, failed = 0, dueAt = 0, asking = null, note = null;
  const now = () => (asOf === null ? real() : Math.max(asOf + Math.max(0, real() - heardAt), ...(board?.picks ?? []).map((p) => p.at)));   // MFL's clock can be a moment ahead
  const wait = (body) => { const t = body?.readAgain; dueAt = real() + (failed || !Number.isFinite(t?.sooner ?? t?.in) ? Math.min(LOST.most, LOST.first * 2 ** Math.max(0, failed - 1)) : Math.max(LEAST, t.sooner ?? t.in)); };

  /** One question, with a time limit. Past it the question is stopped, and whatever arrives later is ignored. */
  async function look() {
    const stop = new AbortController(); let limit, a = null;
    try { a = await Promise.race([Promise.resolve().then(() => server.read('draft/board' + (version === null ? '' : '?since=' + version), stop.signal)), new Promise((_, late) => { limit = setTimeout(() => { stop.abort(); late(new Error('no answer')); }, timeout); })]); } catch { a = null; } finally { clearTimeout(limit); }
    const b = a?.status === 200 && a.body?.ok === true && a.body.event === 'draft' && Number.isFinite(a.body.asOf) ? a.body : null, fresh = b?.status === 'ok' ? boardOf(b.board) : null;
    if (b && (fresh || b.status === 'no_board' || (b.status === 'no_change' && board))) {
      asOf = b.asOf; heardAt = real(); failed = 0; checking = b.behind === true; note = null;
      if (b.status === 'no_board') note = 'The league’s server has no draft on right now.';
      else { readAt = time(b.mflReadAt) ? b.mflReadAt : readAt; if (fresh) { board = fresh; version = b.version; year = Number(b.season); } }
    } else { failed += 1; note = 'The league’s server isn’t answering.'; if (b?.status === 'no_change') version = null; }
    wait(b);
  }
  const poke = () => { if (!asking && real() >= dueAt) { dueAt = Infinity; asking = look().catch(() => { failed += 1; wait(null); }).finally(() => { asking = null; }); } return asking; };
  const old = (at) => { if (readAt === null) return true; const open = board.opensAt === null || at >= board.opensAt; return open && board.picks.length < board.order.length && at - readAt > (Number(hourET.format(at)) < 8 ? OLD.night : OLD.day); };
  return {
    kind: 'live', now, poke,
    get ready() { return board !== null && readAt !== null; }, get note() { return note; }, get year() { return year; }, get order() { return board.order; }, get from() { return now(); }, get lag() { return readAt === null ? null : Math.max(0, now() - readAt); },
    /** What is known at this moment. Asks for more when it's time, and never waits for the answer. */
    read(at = now()) {
      poke(); const lost = failed > 0 || old(at), last = Math.max(readAt, ...board.picks.map((p) => p.at));
      return { at, opensAt: board.opensAt, open: board.opensAt === null || at >= board.opensAt, connection: lost ? 'lost' : 'ok', readAt: last, picks: board.picks, trades: board.trades, contracts: board.contracts, checking };
    },
  };
}
