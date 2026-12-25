// Every fact Draft Night shows, worked out from the league's own records. Plain code, no page. A thing that isn't on record is null here and
// "Not available" (or left out) on screen, never 0 and never a guess. Counts and points only: no grade, no rating, no advice.
// A past pick belongs to the owner who had the franchise that season. A season missing from the ownership record is an error, never today's owner.
import { contractFor } from '../../live_rooms/draft_engine.js';
import { pastPicks, median, GROUP, GROUPS } from '../draft/history_model.js';
import { initialsOf, position } from '../../format/index.js';
import { nflName } from './nfl_teams.js';
import { PICK_RANKS } from '../../data/pick_ranks.js';

/** Fewer finished picks than this say nothing about an owner, so the line is left out. */
export const FEWEST = 3;
const spoken = (name) => { const [last, first] = String(name ?? '').split(', '); return first ? first + ' ' + last : last || null; };
const count = (list, key) => list.reduce((m, x) => m.set(key(x), m.has(key(x)) ? m.get(key(x)) + 1 : 1), new Map());

/** year: the draft on screen. book: DRAFT_BOOK. history: the league's draft history. champions: [{year, franchiseId, teamName}]. who: id -> {name, pos, nfl} as MFL lists him. */
export function createFacts({ year, book = null, history = [], champions = [], who = new Map(), nameNow = () => null }) {
  const before = pastPicks(history, book).filter((p) => p.year < year), bios = new Map((book?.rookies?.year === year ? book.rookies.rows : []).map((r) => [r.id, r]));
  const earned = new Map((book?.picks ?? []).filter((p) => p.year === year).map((p) => [p.round + '.' + String(p.slot).padStart(2, '0'), p]));

  /** The franchise's name in a season. Throws when that season isn't on record. */
  function teamName(id, season = year) {
    const name = book?.teams?.[season]?.[id]?.[0] ?? (season === year && !book?.teams?.[season] ? nameNow(id) : null);
    if (!name) throw new Error('Draft Night: no recorded team name for that season');
    return name;
  }
  function ownerOf(id, season = year) {
    const owner = book?.teams?.[season]?.[id]?.[1];
    if (!owner) throw new Error('Draft Night: no recorded owner for that season');
    return owner;
  }
  function player(id) {
    const w = who.get(id) ?? null, b = bios.get(id) ?? null, name = w?.name ?? b?.name ?? null, team = b ? b.team : w?.nfl ?? null;
    return { id, name, shown: name ?? 'Name not on record', initials: name ? initialsOf(name) : '?', pos: (w?.pos ? position(w.pos) : null) ?? (b?.pos ? position(b.pos) : null), nfl: team, nflName: nflName(team), college: b?.college || null,
      nflDraft: b?.nfl ? { round: b.nfl[0], pick: b.nfl[1] } : null, height: b?.height || null, weight: b?.weight || null, age: b?.age || null, bioAsOf: b ? book.rookies.asOf : null };
  }
  /** Every franchise that has had this pick, first to last, and whether the record adds up. */
  function trail(view, slot) {
    if (slot.round === 6) return { chain: [slot.holder], own: true, sure: true };
    const p = earned.get(slot.label), chain = p?.earnedBy && !p.untraced ? [p.earnedBy] : null;
    const when = [null]; if (chain) for (const [at, from, to] of p.moves ?? []) if (at * 1000 <= view.at && from === chain.at(-1)) { chain.push(to); when.push(at * 1000); }
    if (chain && chain.at(-1) === slot.holder) return { chain, when, own: chain[0] === slot.holder, sure: true };
    const seen = slot.owners.at(-1) === slot.holder ? [...slot.owners] : [...slot.owners, slot.holder];
    return { chain: seen, own: false, sure: false };
  }
  /** "own pick", "via Gride", or null when the record can't say how the franchise got it. */
  function came(view, slot) {
    const t = trail(view, slot);
    if (slot.round === 6) return 'own Round 6 pick';
    if (t.chain.length > 1 && t.own) return 'own pick, traded and back';
    if (t.chain.length > 1) return 'via ' + teamName(t.chain.at(-2));
    return t.sure ? 'own pick' : null;
  }
  const contract = (view, slot) => { const c = contractFor(slot), first = view.year; return { salary: c.salary, years: c.years, tcv: c.tcv, from: first, to: first + c.years - 1, option: !!c.option, state: view.contracts[slot.label] ?? null }; };

  /** This same pick in earlier drafts, oldest first, at most `most`. */
  function slotHistory(slot, most = 6) {
    return before.filter((p) => p.round === slot.round && p.slot === slot.pick).sort((a, b) => a.year - b.year).slice(-most).map(past);
  }
  const past = (p) => ({ year: p.year, label: p.label, name: spoken(p.name), pos: p.pos, team: p.teamName, total: p.total, waiting: p.due < 3, rank: p.due < 3 || !p.pos || p.total === null ? null : rankOf(p) });
  /** Where the pick finished at the position over those three seasons: RB15. null when it isn't on record. */
  const rankOf = (p) => { const r = PICK_RANKS[p.year]?.find(([round, slot]) => round === p.round && slot === p.slot); return r ? position(p.pos) + r[2] : null; };

  /** Tonight's official picks by position, most first. */
  function trends(view, list = view.official) {
    const by = count(list, (p) => player(p.playerId).pos ?? ''), rows = [...by].filter(([pos]) => pos).sort((a, b) => b[1] - a[1] || GROUPS.indexOf(GROUP[a[0]]) - GROUPS.indexOf(GROUP[b[0]]));
    return { total: list.length, unknown: list.filter((p) => !player(p.playerId).pos).length, commissioner: list.filter((p) => p.byCommissioner).length, rows: rows.map(([pos, n]) => ({ pos, n, labels: list.filter((p) => player(p.playerId).pos === pos).map((p) => p.label) })) };
  }
  /** Picks that changed hands, the nearest ones to the current pick first. */
  function trades(view, most = 7) {
    const all = view.slots.filter((s) => s.round < 6).map((slot) => ({ slot, ...trail(view, slot) })).filter((t) => t.chain.length > 1), here = (view.current ?? view.next[0] ?? view.slots[0]).index;
    const from = Math.max(0, Math.min(all.findIndex((t) => t.slot.index >= here), all.length - most));
    return { total: all.length, rows: all.slice(from < 0 ? -most : from).slice(0, most).map((t) => ({ label: t.slot.label, chain: t.chain.map((id) => teamName(id)), used: t.slot.playerId !== null && !view.held.has(t.slot.label) })) };
  }
  /** One franchise tonight: what it has made, what is left, what it sent away. */
  function tonight(view, id) {
    const made = view.official.filter((p) => p.holder === id), left = view.slots.filter((s) => s.playerId === null && s.holder === id);
    const away = view.slots.filter((s) => s.round < 6 && s.holder !== id && trail(view, s).chain[0] === id && trail(view, s).sure).map((s) => ({ label: s.label, to: teamName(s.holder) }));
    return { id, name: teamName(id), made: made.map((p) => ({ label: p.label, at: p.at, came: came(view, p), player: player(p.playerId), contract: contract(view, p) })), left: left.map((s) => ({ label: s.label, came: came(view, s), now: s === view.current })), away, salary: made.reduce((n, p) => n + contractFor(p).salary, 0) };
  }

  // How an owner's own picks turned out, beside the whole league. Not the franchise: picks an earlier owner made aren't counted.
  const finished = (list) => list.filter((p) => p.due === 3 && p.seasons.every(Boolean));
  const line = (list) => { const done = finished(list); return { picks: list.length, done: done.length, started: done.filter((p) => p.seasons.some((s) => s[2] > 0)).length, middle: median(done.map((p) => p.total)) }; };
  function ownerRecord(id, round) {
    const owner = ownerOf(id), mine = before.filter((p) => p.owner === owner), rows = [];
    const add = (what, a, b) => { const m = line(a); if (m.done >= FEWEST) rows.push({ what, mine: m, league: line(b) }); };
    add('Round ' + round, mine.filter((p) => p.round === round), before.filter((p) => p.round === round));
    add('All rounds', mine, before);
    for (const g of GROUPS.map((g) => [g, mine.filter((p) => p.pos && GROUP[p.pos] === g)]).sort((a, b) => b[1].length - a[1].length).slice(0, 4)) add(g[0], g[1], before.filter((p) => p.pos && GROUP[p.pos] === g[0]));
    return { name: teamName(id), since: Math.min(...mine.map((p) => p.year)), drafts: new Set(mine.map((p) => p.year)).size, rows };
  }
  /** Earlier picks by the franchise in this round, whoever owned it, under the name it had then. */
  function franchiseBefore(id, round, most = 5) {
    return before.filter((p) => p.franchiseId === id && p.round === round).sort((a, b) => a.year - b.year || a.slot - b.slot).slice(-most).map(past);
  }

  // ---------- the league's own history ----------
  const won = champions.filter((c) => c.year < year).sort((a, b) => b.year - a.year);
  /** The last champions, newest first, each under the team name of that season. */
  const champs = (most = 6) => won.slice(0, most).map((c) => ({ year: c.year, name: teamName(c.franchiseId, c.year) }));
  /** The franchise's titles. A title belongs to whoever owned the franchise that season, so one won under an earlier owner says so. */
  const titles = (id) => won.filter((c) => c.franchiseId === id).map((c) => ({ year: c.year, name: teamName(id, c.year), earlier: ownerOf(id, c.year) !== ownerOf(id) }));

  function pickRow(view, p) { return { label: p.label, team: p.holder, name: teamName(p.holder), player: player(p.playerId), contract: contract(view, p), at: p.at, came: came(view, p), byCommissioner: p.byCommissioner }; }
  const picksAt = (view, labels) => labels.map((l) => view.official.find((p) => p.label === l)).filter(Boolean).map((p) => pickRow(view, p));
  function roundRecap(view, round) {
    const list = view.official.filter((p) => p.round === round), slots = view.slots.filter((s) => s.round === round);
    return { round, picks: slots.map((s) => { const p = list.find((x) => x.label === s.label); return p ? pickRow(view, p) : { label: s.label, team: s.holder, name: teamName(s.holder), player: null, held: view.held.has(s.label) }; }), trends: trends(view, list),
      traded: round < 6 ? slots.filter((s) => trail(view, s).chain.length > 1).length : null, salary: list.reduce((n, p) => n + contractFor(p).salary, 0), from: list.length ? Math.min(...list.map((p) => p.at)) : null, to: list.length ? Math.max(...list.map((p) => p.at)) : null };
  }
  function report(view, ids) {
    return { made: view.official.length, total: view.total, held: view.held.size, traded: trades(view).total, commissioner: view.official.filter((p) => p.byCommissioner).length, salary: view.official.reduce((n, p) => n + contractFor(p).salary, 0), trends: trends(view), teams: ids.map((id) => tonight(view, id)) };
  }

  // ---------- the beats of an announcement: one idea each ----------
  const slotOf = (view, label) => view.slots.find((s) => s.label === label);
  /** A pick MFL lists but that is under review counts for nothing on the show until it's settled. */
  const counts = (view, s) => s.playerId !== null && !view.held.has(s.label);
  /** Every trade that brought the pick here, with its day. null unless the whole record adds up. */
  function journey(view, label) {
    const t = trail(view, slotOf(view, label)); if (!t.sure || !t.when || t.chain.length < 2) return null;
    return { trades: t.chain.length - 1, steps: t.chain.map((id, i) => ({ id, name: teamName(id), at: t.when[i] })) };
  }
  /** What the franchise has done tonight, up to and including this pick. */
  function tonightAt(view, label) {
    const { index, holder } = slotOf(view, label), t = tonight(view, holder), upTo = (l) => slotOf(view, l).index <= index, made = t.made.filter((p) => upTo(p.label));
    return { name: t.name, id: holder, made, left: view.slots.filter((s) => s.holder === holder && s.index > index).map((s) => s.label), away: t.away.map((x) => x.label), salary: made.reduce((n, p) => n + p.contract.salary, 0) };
  }
  /** How often this position has gone by now, beside the same stretch of the last four drafts. A draft with a pick or a position missing is left out. */
  function positionTrend(view, label) {
    const { index } = slotOf(view, label), n = index + 1, mine = view.slots.slice(0, n).map((s) => (counts(view, s) ? GROUP[player(s.playerId).pos] ?? null : null)), group = mine[index]; if (!group || n < 6) return null;
    const row = (y, list) => ({ year: y, marks: list.map((g) => (g === null ? null : g === group)), count: list.filter((g) => g === group).length }), rows = [row(year, mine)];
    for (let y = year - 1; y >= year - 4; y--) { const list = before.filter((p) => p.year === y && (p.round - 1) * 12 + p.slot <= n).sort((a, b) => a.round - b.round || a.slot - b.slot); if (list.length === n && list.every((p) => GROUP[p.pos])) rows.push(row(y, list.map((p) => GROUP[p.pos]))); }
    return rows.length > 1 ? { group, n, rows, unknown: mine.filter((g) => g === null).length, held: view.slots.slice(0, n).some((s) => view.held.has(s.label)) } : null;
  }
  /**
   * What to say about a pick between the reveal and the settled card, at most `most`: the player's facts; the franchise, in this round's earlier drafts or (once
   * it has already picked in this round) tonight; then how the pick got here, or the run on the position. Whatever has nothing true to say is left out, and the
   * facts never stand alone before the settled card, which repeats them.
   */
  function beats(view, label, most = 3) {
    const tryTo = (fn) => { try { return fn(); } catch { return null; } }, slot = slotOf(view, label); if (!slot || !counts(view, slot)) return [];
    const x = player(slot.playerId), facts = !!(x.nflDraft || x.college || x.height || x.weight);
    if (most === 1 && facts) return ['facts'];
    const again = view.slots.some((s) => s.index < slot.index && s.round === slot.round && s.holder === slot.holder && counts(view, s)), past = !again && tryTo(() => franchiseBefore(slot.holder, slot.round).length > 0);
    const now = tryTo(() => { const t = tonightAt(view, label); return t.made.length > 1 || t.left.length > 0; }), trip = tryTo(() => journey(view, label)), run = tryTo(() => positionTrend(view, label));
    const list = [past ? 'before' : now ? 'tonight' : null, trip && (trip.trades > 1 || !run) ? 'journey' : run ? 'trend' : null].filter(Boolean);
    return (facts && list.length ? ['facts', ...list] : list).slice(0, most);
  }

  /** Whether a rotation slot has anything to show for the moment. A slot that can't be read is left out, never shown as a notice. */
  function has(id, view, feature = null) {
    try {
      const c = view.current ?? view.next[0] ?? null;
      switch (id) {
        case 'history': return !!c && slotHistory(c).length > 0;
        case 'trends': return view.official.length > 0;
        case 'trades': return trades(view).total > 0;
        case 'tonight': return !!view.current && !!tonight(view, view.current.holder);
        case 'owner': return !!c && ownerRecord(c.holder, c.round).rows.length > 0;
        case 'franchise': return !!c && franchiseBefore(c.holder, c.round).length > 0;
        case 'titles': return !!c && titles(c.holder).length > 0;
        case 'league': return champs().length > 0;
        case 'feature': return !!feature;
        default: return false;
      }
    } catch { return false; }
  }
  return { year, teamName, ownerOf, player, trail, came, contract, slotHistory, trends, trades, tonight, ownerRecord, franchiseBefore, picksAt, roundRecap, report, has, journey, tonightAt, positionTrend, beats, champs, titles };
}
/** What a screen reader hears when picks are confirmed. Several at once are one sentence each, in order. */
export function pickWords(facts, view, labels) {
  const said = facts.picksAt(view, labels).map((p) => `${p.label}: ${p.name} select ${[p.player.shown, p.player.pos, p.player.nflName].filter(Boolean).join(', ')}.`);
  return [...said, view.current ? `${facts.teamName(view.current.holder)} on the clock at ${view.current.label}.` : view.done ? 'The draft is complete.' : ''].filter(Boolean).join(' ');
}
