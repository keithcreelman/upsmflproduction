/* UPS formatting library v0.1.3 (Gate 1C deliverable C2, GC-3), ported to an ES module for Desktop 2.0 F0.
   Pure functions: no I/O, no network, no globals. Unchanged behavior; the 71 Gate 1C tests pass against it (tests/format.check.mjs).
   Rules: XA-1 (Not available / Not verified), XA-2 (Projected / Estimate), XA-4 (stamps), XA-6 (NFL codes), XA-7 (contract types,
   positions), XA-8 (months, times, countdowns), XA-9 (en dash), CR4 / CR-A3 (money), C1-Q3 (financial uncertainty).
   G2-02: no function turns an unknown amount into $0. Only a finite number, including a real 0, ever reads as money. */

export const EN_DASH = '–';
export const MINUS = '−';
export const SEP = ' · '; // " · "
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; // "Sep", never "Sept" (XA-8)
export const TZ = 'America/New_York';

export const STATE = Object.freeze({
  ACTUAL: 'Actual', SAMPLE: 'Sample', REPLAY: 'Replay', PROVISIONAL: 'Provisional',
  NOT_VERIFIED: 'Not verified', NOT_AVAILABLE: 'Not available'
});

// ---------- date and time (always shown in ET, labeled "ET") ----------
export function etParts(when) {
  const d = when instanceof Date ? when : new Date(when);
  if (isNaN(d.getTime())) return null;
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit',
    hour12: false, weekday: 'short'
  }).formatToParts(d)) p[x.type] = x.value;
  const y = +p.year, m = +p.month, day = +p.day;
  let h = +p.hour % 24;
  const wd = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  return { y, m, day, h, min: p.minute, wd };
}

/** "Fri Dec 18" */
export function dateLabel(when) {
  const p = etParts(when);
  if (!p) return STATE.NOT_AVAILABLE;
  return `${DAYS[p.wd]} ${MONTHS[p.m - 1]} ${p.day}`;
}

/** "3:14 PM ET" */
export function timeLabel(when) {
  const p = etParts(when);
  if (!p) return STATE.NOT_AVAILABLE;
  const ap = p.h < 12 ? 'AM' : 'PM';
  const h12 = p.h % 12 === 0 ? 12 : p.h % 12;
  return `${h12}:${p.min} ${ap} ET`;
}

/** "Fri Dec 18, 3:14 PM ET" */
export function dateTimeLabel(when) {
  const p = etParts(when);
  if (!p) return STATE.NOT_AVAILABLE;
  return `${dateLabel(when)}, ${timeLabel(when)}`;
}

/** Title-row stamp (XA-4): "Updated Fri Dec 18, 3:14 PM ET · MFL".
    timeRecorded:false -> "Updated Fri Dec 18 · time not recorded · MFL". No time is ever invented. */
export function updatedStamp(when, source, opts) {
  const o = opts || {};
  if (when == null || !etParts(when)) return `Updated${SEP}${STATE.NOT_AVAILABLE}`;
  const core = o.timeRecorded === false
    ? `Updated ${dateLabel(when)}${SEP}time not recorded`
    : `Updated ${dateTimeLabel(when)}`;
  return source ? `${core}${SEP}${source}` : core;
}

/** Inline figure stamp (XA-4): "MFL · As of Fri Dec 18, 3:14 PM ET" or "As of Tue Dec 15 · time not recorded". */
export function asOfStamp(when, source, opts) {
  const o = opts || {};
  if (when == null || !etParts(when)) return source ? `${source}${SEP}${STATE.NOT_AVAILABLE}` : STATE.NOT_AVAILABLE;
  const core = o.timeRecorded === false
    ? `As of ${dateLabel(when)}${SEP}time not recorded`
    : `As of ${dateTimeLabel(when)}`;
  return source ? `${source}${SEP}${core}` : core;
}

/** Countdown, one format (XA-8): "2d 4h", "10h 54m", "54m", "<1m". Past or zero -> "0m".
    The caller decides the surrounding words ("Closes in 10h 54m"). */
export function countdown(ms) {
  if (typeof ms !== 'number' || !isFinite(ms)) return STATE.NOT_AVAILABLE;
  if (ms <= 0) return '0m';
  const totalMin = Math.floor(ms / 60000);
  if (totalMin < 1) return '<1m';
  const d = Math.floor(totalMin / 1440), h = Math.floor((totalMin % 1440) / 60), m = totalMin % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

// ---------- money (CR4, CR-A3) ----------
export function groupInt(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Exact dollars, required for executable amounts and detailed breakdowns: "$38,300", "−$1,200", "$0".
    Whole dollars only: a fractional input is a data error and returns "Not available" rather than being rounded silently. */
export function moneyExact(v) {
  if (typeof v !== 'number' || !isFinite(v) || !Number.isInteger(v)) return STATE.NOT_AVAILABLE;
  const s = '$' + groupInt(Math.abs(v));
  return v < 0 ? MINUS + s : s;
}

/** An amount for a summary, to the nearest thousand: "about $162,000". An amount that is already whole thousands is said as it is, and one that would round to nothing
 *  is never rounded. For reading only: tables, penalties, limits and every calculation keep the exact figure (ruled Dec 27, 2026). */
export const moneyAbout=v=>{const near=Math.round(Math.abs(v)/1000)*1000;return near===Math.abs(v)||near===0?moneyExact(v):'about '+moneyExact(near);};

/** Compact money for SUMMARIES ONLY: "$38K", "$2M". Never decimals, never "$0K":
    under $1,000 (and zero) shows exact dollars; values that round to 1,000K switch to M. */
export function moneyCompact(v) {
  if (typeof v !== 'number' || !isFinite(v)) return STATE.NOT_AVAILABLE;
  const a = Math.abs(v);
  let s;
  if (a < 1000) return moneyExact(Math.round(v));
  const k = Math.round(a / 1000);
  if (k < 1000) s = `$${groupInt(k)}K`;
  else s = `$${groupInt(Math.round(a / 1e6))}M`;
  return v < 0 ? MINUS + s : s;
}

export const CAP_STATUS = Object.freeze({
  confirmed: 'Confirmed', provisional: 'Provisional', projected: 'Projected', notAvailable: STATE.NOT_AVAILABLE
});
export function isAmount(v) { return typeof v === 'number' && isFinite(v); }
/** Cap figure with its year and status (CR-A3): "$38,300 · 2027 · Provisional".
    Forward figures read "Projected" (XA-2, CP5). "Estimate" is never a cap status: it is reserved for validated
    win probability and injury return dates.
    Bounds for incomplete data (CR-A18, C1-Q3): bound:'atLeast' -> "At least $12,000 · …";
    bound:'atMost' -> "At most $41,500 · …" (upper-bound bidding and spending power). 'upperBound' is kept as an
    alias of 'atMost' so existing callers read "At most" too.
    An unknown amount never reads $0 (C1-Q3): it reads "Not available · 2026" or, with unknown:'notVerified',
    "Not verified · 2026". */
export function capFigure(v, opts) {
  const o = opts || {};
  const st = CAP_STATUS[o.status];
  if (!st) throw new Error('capFigure: status must be one of ' + Object.keys(CAP_STATUS).join(', '));
  if (o.year == null) throw new Error('capFigure: the cap year is always named (CR4)');
  if (o.status === 'notAvailable') return `${STATE.NOT_AVAILABLE}${SEP}${o.year}`;
  if (!isAmount(v)) return `${o.unknown === 'notVerified' ? STATE.NOT_VERIFIED : STATE.NOT_AVAILABLE}${SEP}${o.year}`;
  let amt = o.compact ? moneyCompact(v) : moneyExact(v);
  if (o.bound === 'atLeast') amt = `At least ${amt}`;
  else if (o.bound === 'atMost' || o.bound === 'upperBound') amt = `At most ${amt}`;
  return `${amt}${SEP}${o.year}${SEP}${st}`;
}

// ---------- financial uncertainty (C1-Q3) ----------
/** An amount that may be unknown: "$14,000", or "Not available" / "Not verified" when it is missing.
    Never "$0" for a missing value; a real zero is still "$0". unknown: 'notAvailable' (default) | 'notVerified'. */
export function amountOrUnknown(v, opts) {
  const o = opts || {};
  if (!isAmount(v)) return o.unknown === 'notVerified' ? STATE.NOT_VERIFIED : STATE.NOT_AVAILABLE;
  return o.compact ? moneyCompact(v) : moneyExact(v);
}
/** Upper bound (bidding power, spending power): "At most $41,500". Unknown -> "Not available". */
export function atMost(v) { return isAmount(v) ? v < 0 ? `At least ${moneyExact(-v)} over` : `At most ${moneyExact(v)}` : STATE.NOT_AVAILABLE; }
/** Lower bound (commitments with unrecovered entries): "At least $12,000". Unknown -> "Not available". */
export function atLeast(v) { return isAmount(v) ? `At least ${moneyExact(v)}` : STATE.NOT_AVAILABLE; }
/** Ledger total that separates verified money from unverified entries.
    entries: [{ amount: number|null, verified: boolean }]. An entry counts only when it is verified AND its amount
    is known. Returns { label, amount, text, complete, unverified, note }:
      complete   -> label "Verified total",    note ""
      incomplete -> label "Verified subtotal", note "Incomplete: 2 entries not verified"
    The subtotal is never presented as the ledger total. */
export function ledgerTotal(entries) {
  const list = Array.isArray(entries) ? entries : [];
  let sum = 0, unverified = 0;
  for (const e of list) {
    if (e && e.verified && isAmount(e.amount)) sum += e.amount;
    else unverified++;
  }
  const complete = unverified === 0;
  const note = complete ? '' : `Incomplete: ${unverified} ${unverified === 1 ? 'entry' : 'entries'} not verified`;
  const label = complete ? 'Verified total' : 'Verified subtotal';
  return { label, amount: sum, complete, unverified, note,
    text: complete ? `${label} ${moneyExact(sum)}` : `${label} ${moneyExact(sum)}${SEP}${note}` };
}
/** Shown beside every executable action in design artifacts (C1-Q3): the amounts on screen are a preview,
    and the action runs only after the authoritative server check at submission. */
export const EXECUTION_NOTE = 'Runs only after authoritative validation at submission';

// ---------- records and scores (XA-9) ----------
/** "19–18" or "10–3–1" (ties only when non-zero). */
export function record(w, l, t) {
  if (![w, l].every(Number.isInteger)) return STATE.NOT_AVAILABLE;
  return t ? `${w}${EN_DASH}${l}${EN_DASH}${t}` : `${w}${EN_DASH}${l}`;
}
/** "112.40–98.75" with fixed decimals (default 2, MFL scoring precision). */
export function scoreLine(a, b, decimals) {
  const d = decimals == null ? 2 : decimals;
  if (![a, b].every(x => typeof x === 'number' && isFinite(x))) return STATE.NOT_AVAILABLE;
  return `${a.toFixed(d)}${EN_DASH}${b.toFixed(d)}`;
}

// ---------- NFL teams (XA-6) ----------
export const MFL_TO_NFL = Object.freeze({ JAC: 'JAX', LVR: 'LV', NEP: 'NE', NOS: 'NO', SFO: 'SF', KCC: 'KC', TBB: 'TB', GBP: 'GB' });
/** NFL standard code for display. Unknown or historical codes pass through unchanged (source records are never rewritten). */
export function nflTeam(code) {
  if (!code || typeof code !== 'string') return STATE.NOT_AVAILABLE;
  const c = code.trim().toUpperCase();
  return MFL_TO_NFL[c] || c;
}

// ---------- positions (XA-7) ----------
export const POSITIONS = ['QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'DB', 'PK', 'PN'];
export const POS_ALIAS = Object.freeze({ K: 'PK', P: 'PN', DE: 'DL', DT: 'DL', CB: 'DB', S: 'DB', SS: 'DB', FS: 'DB', OLB: 'LB', ILB: 'LB', MLB: 'LB' });
/** Display position; null when unrecognized (caller shows the raw value on an "As recorded by MFL" line). */
export function position(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const c = raw.trim().toUpperCase();
  if (POSITIONS.includes(c)) return c;
  return POS_ALIAS[c] || null;
}
/** Position-color group for tokens: qb, rb, wr, te, idp, neutral (PK, PN). */
export function positionGroup(raw) {
  const p = position(raw);
  if (!p) return 'neutral';
  if (['DL', 'LB', 'DB'].includes(p)) return 'idp';
  if (['PK', 'PN'].includes(p)) return 'neutral';
  return p.toLowerCase();
}

// ---------- contract types (XA-7) ----------
export const CONTRACT_TYPES = ['Rookie', 'Auction', 'WW', 'Extension', 'MYM', 'Restructure', 'Tag'];
/** Parse a raw MFL contract-type string into the standard label and modifiers.
    Returns { label, modifiers[], raw, recognized }. Unrecognized -> label "Not verified" (XA-1); raw kept for
    the "As recorded by MFL" line. Loading (FL/BL) and "N years added" are modifiers, never separate types. */
export function contractType(raw) {
  const r = raw == null ? '' : String(raw).trim();
  const u = r.toUpperCase();
  let label = null;
  // "Rookie-FAA", "Rookie-WW", "Rookie-MYM": an NFL rookie on that kind of contract. Only "Rookie" and "Rookie-Draft" are the Rookie Draft's own deal.
  if (/^(ROOKIE|RK|R)(-DRAFT)?(-(FL|BL))?$|^(ROOKIE|RK|R)\b(?!.*(FAA|ERA|WW|MYM|EXT|TAG|AUCTION|RESTRUCT|VETERAN))/.test(u)) label = 'Rookie';
  else if (/RESTRUCT/.test(u)) label = 'Restructure';
  else if (/\bMYM\b|MID-?YEAR/.test(u)) label = 'MYM';
  else if (/\bTAG\b|FRANCHISE TAG|TRANSITION TAG/.test(u)) label = 'Tag';
  else if (/EXT/.test(u) && !/AVAILABLE/.test(u)) label = 'Extension';   // MFL's 2011 "Extension Available" says he could be extended, not that he was
  else if (/\bWW\b|WAIVER|FREE ?AGENT PICKUP/.test(u)) label = 'WW';
  else if (/AUCTION|\bFAA\b|\bERA\b/.test(u)) label = 'Auction';
  const modifiers = [];
  if (/(^|[^A-Z])FL([^A-Z]|$)|FRONT-?LOADED/.test(u)) modifiers.push('Front-loaded');
  if (/(^|[^A-Z])BL([^A-Z]|$)|BACK-?LOADED/.test(u)) modifiers.push('Back-loaded');
  const ext = u.match(/EXT\D?(\d)/);
  if (label === 'Extension' && ext) modifiers.push(ext[1] === '1' ? '1 year added' : `${ext[1]} years added`);
  return { label: label || STATE.NOT_VERIFIED, modifiers, raw: r, recognized: !!label };
}
/** "Extension · Back-loaded · 1 year added" */
export function contractLabel(raw) {
  const c = contractType(raw);
  return [c.label].concat(c.modifiers).join(SEP);
}
/** "As recorded by MFL: Vet-Ext1-BL" (raw values appear only here, XA-6/XA-7). */
export function asRecordedByMFL(raw) {
  return raw == null || raw === '' ? `As recorded by MFL: ${STATE.NOT_AVAILABLE}` : `As recorded by MFL: ${raw}`;
}

// ---------- projections and win probability (XA-2) ----------
/** Forward projection: "Projected 18.4" or "Projected 18.4 · MFL". */
export function projected(v, source, decimals) {
  const d = decimals == null ? 1 : decimals;
  if (typeof v !== 'number' || !isFinite(v)) return `Projected${SEP}${STATE.NOT_AVAILABLE}`;
  return `Projected ${v.toFixed(d)}` + (source ? `${SEP}${source}` : '');
}
/** Win probability: only a VALIDATED model shows a figure, labeled "Estimate" (R04 G4).
    Unvalidated -> "Not available" (withheld). p is 0..1. */
export function winProbability(p, opts) {
  const o = opts || {};
  if (!o.validated || typeof p !== 'number' || !isFinite(p) || p < 0 || p > 1) return `Win chance${SEP}${STATE.NOT_AVAILABLE}`;
  return `Win chance ${Math.round(p * 100)}%${SEP}Estimate`;
}

/** Any missing value: "Not available" (never "unavailable", "N/A" or "—" alone). */
export function orNotAvailable(v, fmt) {
  return v == null || v === '' ? STATE.NOT_AVAILABLE : (fmt ? fmt(v) : String(v));
}

// ---------- additions in F0 (new functions; each has tests in tests/format_f0.check.mjs) ----------
/** Parses text that should hold dollars ("14,000", "$14,000", "−$1,200", "14000") into a whole number, or null.
    Empty, blank, null, undefined, "n/a", NaN and anything unparseable are null: never 0 (G2-02, C1-Q3). Only an explicit "0" or "$0" is 0. */
export function parseAmount(raw) {
  if (typeof raw === 'number') return Number.isInteger(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  const neg = /^[−-]/.test(s);
  s = s.replace(/^[−-]/, '').replace(/^\$/, '');
  if (!/^\d{1,3}(,\d{3})+$|^\d+$/.test(s)) return null;
  const n = Number(s.replace(/,/g, ''));
  return neg ? -n : n;
}
/** Up to two capital letters for the labeled initials fallback: "Sample Franchise North" -> "SF". Nothing usable -> "?" (never invented). */
export function initialsOf(name) {
  if (typeof name !== 'string') return '?';
  const words = name.trim().split(/[^A-Za-z0-9$]+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
/** "1 action", "2 actions". */
export function plural(n, one, many) { return `${n} ${n === 1 ? one : (many || one + 's')}`; }
// '2026-12-22' -> 'Dec 22, 2026'. A calendar date with no time or zone; anything else reads as not available.
export function snapshotDateLabel(value) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(value || '');
  const month = m && ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1];
  return month ? month + ' ' + Number(m[3]) + ', ' + m[1] : 'Not available';
}
// '2026-12-24' -> 'Thu, Dec 24, 2026'.
export function weekdayDateLabel(value) {
  const label = snapshotDateLabel(value);
  if (label === 'Not available') return label;
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(value + 'T00:00:00Z').getUTCDay()] + ', ' + label;
}
// A clock time already recorded in Eastern Time: '20:00' -> '8:00 PM ET'.
export function easternTimeLabel(value) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value || '');
  return m ? (Number(m[1]) % 12 || 12) + ':' + m[2] + (Number(m[1]) < 12 ? ' AM' : ' PM') + ' ET' : 'Not available';
}
