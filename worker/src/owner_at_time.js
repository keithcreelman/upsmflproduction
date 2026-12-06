// owner_at_time.js — who OWNED a franchise at the moment of a transaction (Keith's rulings, #1329).
//
// Three identities stay separate:
//   franchise identity      franchise_id, never moves
//   season-record owner     src_franchises.owner_name for (season, franchise_id): all-play, standings, championships
//   transaction-time owner  THIS module: who made a move, from the Keith-ruled handoff instant
// Cross keeps no 2024 record (Lima's season) but owns the moves he made after 2024-08-31T11:29:43Z.
//
// Rule (same as pipelines/etl/scripts/owner_attribution.py, which pins it offline):
//   tenure row kind 'handoff':       ts <  effective_at_unix -> outgoing_owner ("outgoing"), else incoming_owner ("incoming")
//   tenure row kind 'whole_season':  every transaction of that log season -> incoming_owner ("tenure_ruling")
//   no tenure row:                   the season-record owner ("season_owner"), exactly as before
// A transaction time is unix SECONDS (MFL's own timestamp). A row only exists with a Keith ruling (ruling NOT NULL).
//
// Reads ups_owner_tenure (12 rows; primary key season + franchise_id) and src_franchises (primary key). No scan.
// Pure functions plus two thin D1 readers. Not wired into any route yet.

const s = (v) => String(v == null ? "" : v).trim();

/** Pure. tenure = a ups_owner_tenure row or null; seasonRecordOwner = src_franchises owner text.
 *  person = optional alias function (source text -> canonical owner). Returns { owner, status, ruling }. */
export function resolveOwnerAtTime(tenure, seasonRecordOwner, ts, person = (x) => x) {
  const t = Number(ts);
  if (!Number.isFinite(t)) throw new Error("owner_at_time: ts must be unix seconds");
  if (!tenure) {
    const owner = s(seasonRecordOwner);
    if (!owner) throw new Error("owner_at_time: no season-record owner for this franchise-season");
    return { owner: person(owner), status: "season_owner", ruling: null };
  }
  if (!s(tenure.ruling)) throw new Error("owner_at_time: a tenure row without its ruling is not usable");
  if (tenure.kind === "whole_season") return { owner: person(tenure.incoming_owner), status: "tenure_ruling", ruling: tenure.ruling };
  if (tenure.kind !== "handoff" || tenure.effective_at_unix == null) throw new Error("owner_at_time: unknown tenure row shape");
  return t < Number(tenure.effective_at_unix)
    ? { owner: person(tenure.outgoing_owner), status: "outgoing", ruling: tenure.ruling }
    : { owner: person(tenure.incoming_owner), status: "incoming", ruling: tenure.ruling };
}

const TENURE_SQL = "SELECT season, franchise_id, kind, outgoing_owner, incoming_owner, effective_at_unix, ruling FROM ups_owner_tenure WHERE season = ? AND franchise_id = ?";
const SEASON_OWNER_SQL = "SELECT owner_name FROM src_franchises WHERE season = ? AND franchise_id = ?";
export const OWNER_AT_TIME_SQL = Object.freeze({ tenure: TENURE_SQL, seasonOwner: SEASON_OWNER_SQL });

/** D1 reader: two primary-key reads. db is a D1 binding (prepare/bind/first). */
export async function ownerAtTime(db, season, franchiseId, ts, { person } = {}) {
  const [tenure, rec] = await Promise.all([
    db.prepare(TENURE_SQL).bind(Number(season), s(franchiseId)).first(),
    db.prepare(SEASON_OWNER_SQL).bind(Number(season), s(franchiseId)).first(),
  ]);
  return resolveOwnerAtTime(tenure || null, rec && rec.owner_name, ts, person);
}

/** Both identities for one franchise-season, so a page can show the record owner and the transaction owner side by side. */
export async function ownersForFranchiseSeason(db, season, franchiseId, ts, opts) {
  const tx = await ownerAtTime(db, season, franchiseId, ts, opts);
  const rec = await db.prepare(SEASON_OWNER_SQL).bind(Number(season), s(franchiseId)).first();
  const person = (opts && opts.person) || ((x) => x);
  return { season_record_owner: person(s(rec && rec.owner_name)), transaction_owner: tx.owner, status: tx.status };
}
