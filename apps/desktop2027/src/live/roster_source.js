// The roster and contract read, built from MFL's own answers. The phone app gets this list ready-made from the league server, but asking for it there can
// also store something, so Desktop doesn't ask it. The same list is put together here from plain MFL reads and handed to the phone's code in the shape it
// expects (src/live/phone/model.js, build).
//
// What MFL doesn't say stays unknown: a blank salary is unresolved, never 0; adjustments that didn't load are null, never an empty list; taxi call-ups,
// taxi eligibility and extension prices aren't in these answers, so they are left out rather than guessed.
const arr = (x) => (x == null || x === '' ? [] : Array.isArray(x) ? x : [x]);
const text = (x) => (x == null ? '' : String(x).trim());
const pad4 = (x) => { const s = text(x).replace(/\D/g, ''); return s ? `0000${s}`.slice(-4) : ''; };
/** Whole dollars as MFL writes them, or null. */
const dollars = (x) => { const s = text(x).replace(/[$,]/g, ''); return /^-?\d+(?:\.\d+)?$/.test(s) ? Number(s) : null; };
const inThousands = (x) => { const m = /(-?\d+(?:\.\d+)?)\s*(K?)/i.exec(x); return m ? Math.round(Number(m[1]) * (m[2] ? 1000 : 1)) : null; };
/** The first average in the contract text: this season's. */
export function averageOf(info) {
  const m = /(?:^|\|)\s*AAV\s*([^|]+)/i.exec(text(info)); if (!m) return null;
  const n = inThousands(m[1].replace(/\bY\d+\s*-.*$/i, '').split(/[/,]/)[0]);
  return n > 0 ? n : null;
}

/**
 * league, rosters, players: MFL's answers (all three needed). adjustments: MFL's answer, or null when it didn't load. byes: MFL's answer or null.
 * Returns null when a needed answer has no usable list.
 */
export function buildRoster({ league, rosters, players, adjustments, byes, season, at }) {
  const L = league && league.league; const teams = arr(rosters && rosters.rosters && rosters.rosters.franchise);
  const named = new Map(arr(players && players.players && players.players.player).filter((p) => p && p.id != null).map((p) => [text(p.id), p]));
  if (!L || !teams.length || !named.size) return null;
  const club = new Map(arr(L.franchises && L.franchises.franchise).map((f) => [pad4(f.id), f]));
  const bye = new Map(arr(byes && byes.nflByeWeeks && byes.nflByeWeeks.team).map((t) => [text(t.id).toUpperCase(), text(t.bye_week)]));

  const hasRows = !!(adjustments && Object.hasOwn(adjustments, 'salaryAdjustments') && !adjustments.error);
  const rows = hasRows ? arr(adjustments.salaryAdjustments && adjustments.salaryAdjustments.salaryAdjustment)
    .map((r) => ({ franchise_id: pad4(r.franchise_id), amount: dollars(r.amount), explanation: text(r.description || r.explanation), timestamp: text(r.timestamp) })) : null;

  return { ok: true, season: Number(season), generated_at: at, salary_cap_dollars: dollars(L.auctionStartAmount) || dollars(L.salaryCapAmount) || null,
    teams: teams.map((t) => {
      const fid = pad4(t.id); const f = club.get(fid) || {}; const unresolved = [];
      let charged = 0;
      const list = arr(t.player).filter((p) => p && p.id != null).map((p, order) => {
        const id = text(p.id); const who = named.get(id) || {}; const status = text(p.status).toUpperCase() || 'ROSTER'; const taxi = status.includes('TAXI'); const ir = status.includes('INJURED');
        const salary = dollars(p.salary); const years = /^\d+$/.test(text(p.contractYear)) ? Number(text(p.contractYear)) : null;
        const silent = !text(p.contractYear) && !text(p.contractStatus) && !text(p.contractInfo);
        if (salary === null && !taxi) unresolved.push({ player_id: id, reason: 'salary_blank' });
        // the league's cap rule: taxi counts nothing, injured reserve counts half, an ended contract counts nothing
        if (salary !== null && !taxi && (years > 0 || silent)) charged += ir ? Math.round(salary / 2) : salary;
        const nfl = text(who.team).toUpperCase();
        return { id, order, name: text(who.name) || `Player ${id}`, position: text(who.position).toUpperCase(), nfl_team: nfl, points: null, bye: bye.get(nfl) || '', salary, salary_unresolved: salary === null,
          years, aav: averageOf(p.contractInfo), type: text(p.contractStatus), special: text(p.contractInfo), contract_unknown: silent, status: taxi ? 'TAXI_SQUAD' : ir ? 'INJURED_RESERVE' : 'ROSTER' };
      });
      const mine = rows && rows.filter((r) => r.franchise_id === fid); const readable = !!mine && mine.every((r) => r.amount !== null);
      if (!readable) unresolved.push({ reason: mine ? 'salary_adjustment_amount_unreadable' : 'salary_adjustments_unavailable' });
      return { franchise_id: fid, franchise_name: text(f.name) || `Team ${fid}`, franchise_abbrev: text(f.abbrev), icon_url: '', players: list,
        summary: { cap_total_dollars: charged, cap_unresolved: unresolved, salary_adjustment_total_dollars: readable ? mine.reduce((n, r) => n + r.amount, 0) : null, salary_adjustment_raw_rows: mine } };
    }) };
}
