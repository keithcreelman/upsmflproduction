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

// ---------------------------------------------------------------------------------------------------------------------------
// Contract history overlay (player-bundle). Stored owner names on player_contracts / player_contract_stints are written once,
// at season-record granularity (Lima still names 25 contract stints dated 2024-09-01, after Cross's 2024-08-31 handoff).
// Contract and stint rows carry a DATE, not a log season, so the ruled owner is applied by time window, never by guessing a season:
//
//   a ruled handoff row holds from its instant until the next ruled instant for that franchise, or the end of that calendar year
//   a whole-season row holds from Jan 1 of its log season until the next ruled instant, or the end of that calendar year
//   outside every window the STORED owner stands (this overlay never writes, never blanks a name, never touches the season record)
//
// Where two windows overlap the later start wins. The OUTGOING side is deliberately not applied: a handoff says who owned from its
// instant on; who owned earlier in the calendar year (e.g. the pre-dispersal owners of 2012) is not in the rulings, so stored names stand.
// ---------------------------------------------------------------------------------------------------------------------------

const yearStartMs = (y) => Date.UTC(Number(y), 0, 1);

/** Pure. rows = ups_owner_tenure rows. Returns Map franchise_id -> [{ startMs, endMs, owner, ruling }] sorted by start. */
export function buildOwnerTimeline(rows) {
  const byFid = new Map();
  for (const r of rows || []) {
    if (!s(r.ruling)) continue; // no ruling, no row (the table forbids it; belt and braces)
    const startMs = r.kind === "whole_season" ? yearStartMs(r.season) : (r.effective_at_unix == null ? NaN : Number(r.effective_at_unix) * 1000);
    if (!Number.isFinite(startMs)) continue;
    const fid = s(r.franchise_id);
    if (!byFid.has(fid)) byFid.set(fid, []);
    byFid.get(fid).push({ startMs, owner: r.incoming_owner, ruling: r.ruling, endMs: 0 });
  }
  for (const list of byFid.values()) {
    list.sort((a, b) => a.startMs - b.startMs);
    list.forEach((w, i) => {
      const calendarEnd = yearStartMs(new Date(w.startMs).getUTCFullYear() + 1);
      const next = list.slice(i + 1).find((x) => x.startMs > w.startMs);
      w.endMs = Math.min(calendarEnd, next ? next.startMs : Infinity);
    });
  }
  return byFid;
}

/** Pure. The ruled owner at a moment, or null when no ruling covers it (the stored owner stands). */
export function ruledOwnerAt(timeline, franchiseId, dateIso) {
  const ms = Date.parse(dateIso);
  const list = timeline && timeline.get(s(franchiseId));
  if (!list || !Number.isFinite(ms)) return null;
  let hit = null;
  for (const w of list) if (ms >= w.startMs && ms < w.endMs) hit = w; // later start wins
  return hit;
}

/** Pure. Returns NEW arrays; a row changes only when a ruling covers it and names a different owner. */
export function overlayContractOwners(timeline, { contracts = [], stints = [] } = {}) {
  const swap = (row, fidKey, dateKey, ownerKey) => {
    const w = ruledOwnerAt(timeline, row[fidKey], row[dateKey]);
    if (!w || w.owner === row[ownerKey]) return {};
    return { [ownerKey]: w.owner, [ownerKey + "_stored"]: row[ownerKey] ?? null, [ownerKey + "_source"]: "ruled_handoff" };
  };
  return {
    contracts: contracts.map((c) => ({ ...c, ...swap(c, "origin_franchise_id", "origin_date_iso", "origin_owner_name"), ...swap(c, "termination_franchise_id", "termination_date_iso", "termination_owner_name") })),
    stints: stints.map((x) => ({ ...x, ...swap(x, "franchise_id", "start_date_iso", "owner_name") })),
  };
}

// 12 rows; cached per isolate for 10 minutes so the bundle route adds no per-request read in steady state.
let _timelineCache = { at: 0, value: null };
const TIMELINE_TTL_MS = 10 * 60 * 1000;
export const OWNER_TENURE_ALL_SQL = "SELECT season, franchise_id, kind, incoming_owner, effective_at_unix, ruling FROM ups_owner_tenure";

/** D1 reader. Returns the timeline, or null when the table is absent or empty (not applied yet): stored names stand. */
export async function loadOwnerTimeline(db, nowMs = Date.now()) {
  if (_timelineCache.value !== null && nowMs - _timelineCache.at < TIMELINE_TTL_MS) return _timelineCache.value || null;
  let value = false;
  try {
    const { results } = await db.prepare(OWNER_TENURE_ALL_SQL).all();
    if (results && results.length) value = buildOwnerTimeline(results);
  } catch (_e) { value = false; }
  _timelineCache = { at: nowMs, value };
  return value || null;
}
export function _resetOwnerTimelineCache() { _timelineCache = { at: 0, value: null }; }
