// A made-up MFL: an auction house, a rookie draft and the exports a league reads, with nobody real in it.
//
// Used by the live rooms' server tests, and written so a page can rehearse against it too: plain JavaScript, no imports, no network, no clock of its own, and the
// same seed always makes the same league. It never contacts MFL, and nothing here should ever be pointed at it.
//
//   const mfl = madeUpMfl({ seed: 1, now: () => ms });
//   mfl.openAuction("faa" | "era")          which auction is running (24 or 36 hours after the lead last changed)
//   mfl.send(request)                       {id, kind: nominate | bid | pick, team, player, amount, target}: what a room's one send would do. Honors mfl.next(...)
//   mfl.read(type, params)                  what MFL's export would answer: transactions, draftResults, rosters, salaryAdjustments, players, league
//                                           read(type, params, "2026"): the season before, which has its log (mfl.truth.lastYear), its end week and that week's games (mfl.truth.lastSeason)
//   mfl.ownPage(team)                       {maximums: Map, tied, count}: what a team sees on its own auction page, with MFL's totals for it
//   mfl.tick()                              settles every player whose time has run out
//   mfl.next("lost", ...)                   how the next sends go, one word each (HOW below)
//   mfl.truth                               everything MFL knows, private maximums too. For a test to check against, never for a screen
//
// How it bids is what the 2026 records show: the leader pays one step over the next best, a losing bid raises the price to itself, and only a new leader restarts the
// clock. An equal bid doesn't take the lead; that one is an assumption (the real MFL hasn't been tried).
export const HOW = Object.freeze({
  normal: "it arrives and MFL answers",
  refused: "MFL says no and does nothing",
  lost: "it arrives, and the answer never comes back",
  never: "it never arrives, and no answer comes back",
  empty: "MFL says OK and does nothing",
  delayed: "no answer now, and it arrives later (mfl.deliver())",
});
const HOUR = 3600000, TEAMS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, "0"));
/** A small repeatable random source: 0 up to 1. */
export function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const NEEDS = ["QB", "QB", "RB", "RB", "RB", "WR", "WR", "WR", "TE", "PK", "PN", "DE", "DT", "LB", "LB", "CB", "S", "LB"];

/** Twelve made-up teams with part of a roster each, free agents, expired rookies and a rookie class. */
export function madeUpLeague({ seed = 1, season = "2027", kept = 14, free = 260, expired = 14, rookies = 100 } = {}) {
  const roll = dice(seed), players = new Map(), rosters = new Map(), adjustments = {}, pool = { faa: [], era: [], draft: [] };
  let next = 90001;
  const make = (pos, year) => { const id = String(next++); players.set(id, { id, name: `Player ${id}, Made-Up`, pos, year: String(year) }); return id; };
  const anyPos = () => NEEDS[Math.floor(roll() * NEEDS.length)];
  for (const team of TEAMS) {
    for (let i = 0; i < kept; i++) rosters.set(make(NEEDS[(i * 5 + Number(team)) % NEEDS.length], 2022), { team, status: "ROSTER", salary: 1000 * (1 + Math.floor(roll() * roll() * 24)) });
    rosters.set(make(anyPos(), 2025), { team, status: "TAXI_SQUAD", salary: 2000 });
    if (roll() < 0.5) rosters.set(make(anyPos(), 2023), { team, status: "INJURED_RESERVE", salary: 5000 });
    adjustments[team] = roll() < 0.6 ? 500 * Math.floor(roll() * 20) : 0;
  }
  for (let i = 0; i < free; i++) pool.faa.push(make(i < 90 ? NEEDS[i % NEEDS.length] : anyPos(), 2021));
  for (let i = 0; i < expired; i++) pool.era.push(make(anyPos(), 2024));
  for (let i = 0; i < rookies; i++) pool.draft.push(make(i % 3 === 0 ? ["DE", "LB", "CB", "PK", "PN", "S"][(i / 3) % 6] : ["QB", "RB", "WR", "TE"][i % 4], season));
  const order = []; for (let round = 1; round <= 6; round++) for (let pick = 1; pick <= 12; pick++) order.push([round, pick, TEAMS[(pick * 5 + round) % 12]]);
  return { season, teams: TEAMS, names: Object.fromEntries(TEAMS.map((t) => [t, `Made-Up Team ${Number(t)}`])), players, rosters, adjustments, pool, order };
}

export function madeUpMfl({ now, league = madeUpLeague() }) {
  const { players, rosters, adjustments, names, season } = league, seconds = () => Math.floor(now() / 1000);
  const lots = new Map(), log = [], slots = league.order.map(([round, pick, team]) => ({ round, pick, team, player: "", at: "", comments: "" }));
  const how = [], waiting = [], arrivals = [], reads = [];
  let clock = null, down = false, twice = false, older = [];
  // newest first, as MFL lists them; states kept so a server that is behind can be played
  const record = (type, team, transaction, more = {}) => log.unshift({ type, timestamp: String(seconds()), franchise: team, transaction, ...more });
  record("FREE_AGENT", "0012", "|90000,");   // somebody has always released a player by now
  const no = (why) => ({ refused: true, why }), yes = { ok: true };
  const dollars = (n) => `${n}.00`;

  function nominate(team, player, max) {
    const lot = lots.get(player);
    if (!clock || !players.has(player)) return no("not open"); if (rosters.has(player)) return no("on a roster"); if (lot && !lot.over) return no("already nominated"); if (!(max >= 1000)) return no("too low");
    lots.set(player, { player, leader: team, price: 1000, max, since: now(), clock, over: false });
    record("AUCTION_INIT", team, `${player}|${dollars(1000)}|`); return yes;
  }
  function bid(team, player, max) {
    const lot = lots.get(player);
    if (!lot || lot.over || now() >= lot.since + lot.clock) return no("not open");
    if (lot.leader === team) { if (max <= lot.max) return no("not higher"); lot.max = max; return yes; }
    if (max < lot.price + 1000) return no("too low");
    if (max > lot.max) { lot.price = Math.min(max, lot.max + 1000); lot.leader = team; lot.max = max; lot.since = now(); record("AUCTION_BID", team, `${player}|${dollars(lot.price)}|`); }
    else { lot.price = max; record("AUCTION_BID", lot.leader, `${player}|${dollars(max)}|${names[team]} forced bid increase`); }
    return yes;
  }
  function pick(team, player, target, by) {
    const up = slots.find((s) => !s.player); if (!up) return no("the draft is over");
    if (`${up.round}.${String(up.pick).padStart(2, "0")}` !== target) return no("not the pick on the clock"); if (up.team !== team) return no("not this team’s pick");
    if (slots.some((s) => s.player === player) || rosters.has(player) || !players.has(player)) return no("taken");
    Object.assign(up, { player, at: String(seconds()), comments: by && by !== team ? "Pick made by Commissioner" : "" }); return yes;
  }
  const act = (r) => {
    const out = r.kind === "nominate" ? nominate(r.team, r.player, r.amount) : r.kind === "bid" ? bid(r.team, r.player, r.amount) : pick(r.team, r.player, r.target, r.by);
    arrivals.push({ id: r.id, at: now(), done: !!out.ok, team: r.team, player: r.player, kind: r.kind }); return out;
  };
  async function send(r) {
    if (down) throw new Error("no answer");
    const way = how.shift() || "normal";
    if (way === "refused") return no("MFL didn’t accept it"); if (way === "empty") return yes; if (way === "never") throw new Error("no answer");
    if (way === "delayed") { waiting.push(r); throw new Error("no answer"); }
    const out = act(r); if (way === "lost") throw new Error("no answer");
    return out;
  }
  function tick() {
    for (const lot of [...lots.values()].filter((l) => !l.over && now() >= l.since + l.clock).sort((a, b) => a.since + a.clock - b.since - b.clock)) {
      lot.over = true; lot.won = true; rosters.set(lot.player, { team: lot.leader, status: "ROSTER", salary: lot.price }); record("AUCTION_WON", lot.leader, `${lot.player}|${dollars(lot.price)}|`);
    }
  }
  /** assets: "DP_0_3" is pick 1.04 (MFL counts from zero), a player's number is the player. */
  function trade(a, b, gaveA, gaveB) {
    for (const [from, to, list] of [[a, b, gaveA], [b, a, gaveB]]) for (const x of list) { const m = /^DP_(\d)_(\d+)$/.exec(x); if (m) { const s = slots.find((y) => y.round === Number(m[1]) + 1 && y.pick === Number(m[2]) + 1); if (s.team !== from || s.player) throw new Error("not theirs"); s.team = to; } }
    log.unshift({ type: "TRADE", timestamp: String(seconds()), franchise: a, franchise2: b, franchise1_gave_up: gaveA.join(",") + ",", franchise2_gave_up: gaveB.join(",") + ",", expires: "0" });
  }
  function release(team, player) { if (!rosters.has(player) || rosters.get(player).team !== team) throw new Error("not theirs"); rosters.delete(player); record("FREE_AGENT", team, `|${player},`); }
  /** The commissioner takes the last thing on this player, or the last pick, back. */
  function undoPick() { const s = slots.filter((x) => x.player).at(-1); Object.assign(s, { player: "", at: "", comments: "" }); }
  /** MFL drops a nomination nobody has won: the player can be nominated again, and nothing says so. */
  function dropLot(player) { lots.get(player).over = true; }

  const one = (list) => (list.length === 1 ? list[0] : list);   // MFL answers a list of one as the thing itself
  const lastYear = [{ type: "FREE_AGENT", timestamp: "1760000000", franchise: "0012", transaction: "|90000," }];
  // the season before, all played: sixteen games in its last week, the last of them on Monday night (a test may move one)
  const first = new Date(Date.UTC(Number(season) - 1, 8, 1)), sunday = Date.UTC(Number(season) - 1, 8, 1 + ((8 - first.getUTCDay()) % 7) + 118, 18) / 1000;
  const lastSeason = { endWeek: "17", games: Array.from({ length: 16 }, (_, i) => ({ kickoff: String(i === 15 ? sunday + 31.25 * 3600 : sunday + 3600 * (i % 4)), gameSecondsRemaining: "0", team: [{ id: `N${2 * i}`, score: "20" }, { id: `N${2 * i + 1}`, score: "17" }] })) };
  async function read(type, params = {}, of = season) {
    reads.push(type); if (down) throw new Error("no answer");
    if (of !== season) {
      if (type === "league") return { league: { endWeek: lastSeason.endWeek } };
      if (type === "nflSchedule") return { nflSchedule: { week: String(params.W), matchup: params.W === lastSeason.endWeek ? structuredClone(lastSeason.games) : [] } };
      if (type !== "transactions") throw new Error(`the made-up MFL has no ${type} for ${of}`);
      const want = params.TRANS_TYPE ? params.TRANS_TYPE.split(",") : null, rows = lastYear.filter((t) => !want || want.includes(t.type)); return { transactions: rows.length ? { transaction: one(rows.map((t) => ({ ...t }))) } : {} };
    }
    if (type === "transactions") {
      const want = String(params.TRANS_TYPE || "").split(","), behind = older.length ? older.shift() : 0;
      const rows = log.slice(behind).filter((t) => want.includes(t.type) && (!params.FRANCHISE || t.franchise === params.FRANCHISE)).map((t) => ({ ...t }));
      return { transactions: rows.length ? { transaction: one(twice ? rows.flatMap((t) => [t, { ...t }]) : rows) } : {} };
    }
    if (type === "draftResults") {
      const behind = older.length ? older.shift() : 0, made = slots.filter((s) => s.player).slice(behind ? -behind : Infinity).map((s) => s);
      return { draftResults: { draftUnit: { unit: "LEAGUE", draftPick: slots.map((s) => ({ round: String(s.round).padStart(2, "0"), pick: String(s.pick).padStart(2, "0"), franchise: s.team, ...(made.includes(s) ? { player: "", timestamp: "", comments: "" } : { player: s.player, timestamp: s.at, comments: s.comments }) })) } } };
    }
    if (type === "rosters") return { rosters: { franchise: TEAMS.map((id) => ({ id, player: [...rosters].filter(([, p]) => p.team === id).map(([pid, p]) => ({ id: pid, status: p.status, salary: p.salary === null ? "" : String(p.salary) })) })) } };
    if (type === "salaryAdjustments") { const rows = Object.entries(adjustments).filter(([, n]) => n).map(([franchise_id, n]) => ({ franchise_id, amount: dollars(n), description: "made up" })); return { salaryAdjustments: rows.length ? { salaryAdjustment: one(rows) } : {} }; }
    if (type === "players") { const want = params.PLAYERS ? new Set(params.PLAYERS.split(",")) : null; return { players: { player: one([...players.values()].filter((p) => !want || want.has(p.id)).map((p) => ({ id: p.id, name: p.name, position: p.pos, team: "FA", draft_year: p.year }))) } }; }
    if (type === "league") return { league: { franchises: { franchise: TEAMS.map((id) => ({ id, name: names[id] })) } } };
    throw new Error(`the made-up MFL has no ${type}`);
  }
  async function ownPage(team) { if (down) throw new Error("no answer"); const maximums = new Map([...lots.values()].filter((l) => !l.over && now() < l.since + l.clock && l.leader === team).map((l) => [l.player, l.max])); return { maximums, tied: [...maximums.values()].reduce((n, x) => n + x, 0), count: maximums.size }; }
  return {
    league, send, read, ownPage, tick, trade, release, undoPick, dropLot, nominate, bid, pick,
    openAuction(id) { clock = id === "era" ? 36 * HOUR : 24 * HOUR; }, next(...ways) { for (const w of ways) if (!HOW[w]) throw new Error(`no such way: ${w}`); how.push(...ways); },
    deliver() { const out = waiting.splice(0).map(act); return out; },
    /** MFL stops answering, or answers again. */ setDown(v) { down = v; },
    /** Every record is listed twice. */ setTwice(v) { twice = v; },
    /** The next reads come from a server that is this many records behind. */ behind(...n) { older.push(...n); },
    /** Everything goes as it should again. */ steady() { how.length = older.length = 0; down = twice = false; },
    truth: { lots, log, lastYear, lastSeason, slots, rosters, adjustments, players, arrivals, reads, waiting },
  };
}
