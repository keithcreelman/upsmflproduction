// three_year_limit.js — a team may hold at most six non-rookie contracts with three years left (canon §C2, §6.G).
//
// What counts (the test the desktop and phone pages already use):
//   • three years REMAINING, not the length first signed (Keith 2026-05-16 and 2026-12-23): at two years left it stops counting;
//   • a contract whose MFL status isn't a rookie one;
//   • a 2-year extension of a player in his final season, from the moment it is signed: this season plus two is a three-year
//     commitment (Keith 2026-12-23, confirming his 2014-08-24 ruling). A 1-year extension never counts;
//   • a 3-year Mid-Year Multi of a veteran.
//
// MFL's rosters give the contracts that exist. The two run tables give the ones an owner has just sent, which MFL may not
// show yet. A count that can't be read, or that a blank contract could push to the limit, refuses: it is never read as 0.
//
// Used by the owner extension and owner Mid-Year Multi submits only. Commissioner entries don't pass through here.

export const THREE_YEAR_MAX = 6;
/** MFL's rosters can lag an applied contract; for this long an applied run counts even if MFL doesn't show it yet. */
export const SETTLED_LAG_MS = 15 * 60 * 1000;

/** Claim to send, at most. With D1's own time limit on the last write, a stalled request never sends after its claim stopped counting. */
export const SEND_WITHIN_MS = 45 * 1000;
export const TOO_SLOW = Object.freeze({ ok: false, http: 503, reason: "took_too_long", detail: "That took too long to check, so nothing was changed. Try again." });

const s = (v) => (v == null ? "" : String(v).trim());
const digits = (v) => s(v).replace(/\D/g, "");
const pad4 = (v) => { const d = digits(v); return d ? d.padStart(4, "0").slice(-4) : ""; };
const isRookieStatus = (v) => /rookie/i.test(s(v)) || /^r(-|$)/i.test(s(v));

/** Would these terms use one of the six? */
export function usesThreeYearSpot(terms) {
  return !!terms && Number(terms.contract_year) === 3 && !isRookieStatus(terms.status);
}

/** The team's players besides `exceptPid` that use a spot in MFL now: { ids, unclear }, or null when unreadable. */
export function threeYearOnRoster(rostersData, fid, exceptPid) {
  const frs = rostersData && rostersData.rosters && rostersData.rosters.franchise;
  if (!frs) return null;
  const fr = (Array.isArray(frs) ? frs : [frs]).find((f) => f && pad4(f.id) === pad4(fid));
  if (!fr) return null;
  const ids = [], unclear = [];
  for (const p of (Array.isArray(fr.player) ? fr.player : fr.player ? [fr.player] : [])) {
    const id = digits(p && p.id);
    if (!id) return null;
    if (id === digits(exceptPid)) continue;
    const year = s(p.contractYear), status = s(p.contractStatus);
    if (!/^\d+$/.test(year) || (Number(year) === 3 && !status)) unclear.push(id);
    else if (Number(year) === 3 && !isRookieStatus(status)) ids.push(id);
  }
  return { ids, unclear };
}

/** The team's other owner-sent contracts that would use a spot and may not show in MFL yet. Throws when unreadable. */
export async function threeYearInFlight(db, k, fid, nowMs, staleClaimMs) {
  const read = async (table) => {
    try {
      const r = await db.prepare(`SELECT player_id, state, terms_json, updated_at_utc, settled_at_utc FROM ${table}
        WHERE league_id = ? AND season = ? AND franchise_id = ? AND state IN ('claimed', 'sending', 'unconfirmed', 'released', 'applied')`)
        .bind(k.leagueId, k.season, pad4(fid)).all();
      if (!r || !Array.isArray(r.results)) throw new Error("runs_unreadable");
      return r.results;
    } catch (e) { if (/no such table/i.test(s(e && e.message))) return []; throw e; }   // never created = nothing was ever sent
  };
  const rows = [...await read("ups_owner_extension_runs"), ...await read("ups_owner_mym_runs")];
  const out = [];
  for (const row of rows) {
    if (digits(row.player_id) === digits(k.playerId)) continue;
    if (row.state === "claimed" && nowMs - Date.parse(s(row.updated_at_utc)) >= staleClaimMs) continue;      // never sent
    if (row.state === "applied" && nowMs - Date.parse(s(row.settled_at_utc)) >= SETTLED_LAG_MS) continue;    // MFL is the record by now
    if (usesThreeYearSpot(JSON.parse(row.terms_json))) out.push(digits(row.player_id));
  }
  return out;
}

const UNREADABLE = Object.freeze({ ok: false, http: 503, reason: "three_year_count_unreadable", detail: "We couldn't count your team's three-year contracts, so nothing was changed. Try again in a moment." });

/**
 * May this team add one more? Pure.
 * @param onRoster threeYearOnRoster's answer (null = unreadable)   @param inFlight threeYearInFlight's answer (null = unreadable)
 */
export function checkThreeYearLimit(terms, onRoster, inFlight) {
  if (!usesThreeYearSpot(terms)) return { ok: true };
  if (!onRoster || !Array.isArray(inFlight)) return UNREADABLE;
  const used = new Set([...onRoster.ids, ...inFlight]);
  if (used.size >= THREE_YEAR_MAX) {
    const pending = inFlight.some((id) => !onRoster.ids.includes(id));
    return { ok: false, http: 409, reason: "three_year_limit", used: used.size,
      detail: `Your team already has ${used.size} three-year contracts (the limit is ${THREE_YEAR_MAX})${pending ? ", counting any still being confirmed" : ""}. Nothing was changed. A shorter deal doesn't use a spot.` };
  }
  // a blank contract could be the sixth: refuse only when it could matter
  if (new Set([...used, ...onRoster.unclear]).size >= THREE_YEAR_MAX) return UNREADABLE;
  return { ok: true, used: used.size };
}
