// tag_window.js: is the tag window open for a season? Pure; the caller passes the clock.
//
// The Worker has long refused a tag AFTER the deadline (getTagDeadlineUtc). Nothing refused one BEFORE the window opens: a request that
// names a season whose league year exists in MFL and whose deadline has not passed was accepted at any time. This adds the missing "not open
// yet" side, reading ONE configured opening instant (env TAG_WINDOW_OPENS_UTC, an ISO-8601 instant with a zone).
//
// The opening is RULED (Keith 2026-12-09): Friday 2027-01-08 8:00 PM ET = 2027-01-09T01:00:00Z. Canon itself states none ("Tag submissions open
// (date TBD)"), so this module hard-codes none: the value ships EMPTY and is set with the queue and the MFL write gate (#1711 step 4b). An empty /
// unreadable / wrong-season value refuses (fail closed): a missing value can never open the window by accident. The season the value belongs to is the UTC year of the instant itself ("2027-01-09T01:00:00Z" is the 2027 opening).
//
// States, in the order they are decided:
//   closed        the season's deadline has passed (nowMs > deadlineMs: the same strict comparison as hasTagDeadlinePassed, so 1 ms past it)
//   unconfigured  no opening is set, or it is set for another season
//   unreadable    the value is not a readable instant
//   not_open      now is before the opening instant
//   open          now is at or after the opening instant (the opening instant itself is open) and the deadline has not passed

export const TAG_WINDOW_OPENS_VAR = "TAG_WINDOW_OPENS_UTC";

export function parseTagWindowOpens(raw) {
  const s = raw == null ? "" : String(raw).trim();
  if (!s) return { ok: false, reason: "unset" };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(s)) return { ok: false, reason: "unreadable" };
  const ms = Date.parse(s);
  if (!Number.isFinite(ms)) return { ok: false, reason: "unreadable" };
  return { ok: true, ms, year: new Date(ms).getUTCFullYear(), iso: new Date(ms).toISOString() };
}

export function tagWindowState({ season, nowMs, opensRaw, deadlineMs }) {
  const y = Number(String(season == null ? "" : season).replace(/\D/g, ""));
  const deadlineIso = Number.isFinite(deadlineMs) ? new Date(deadlineMs).toISOString() : null;
  const base = { season: y, deadline_utc: deadlineIso, opens_utc: null, open: false };
  if (Number.isFinite(deadlineMs) && nowMs > deadlineMs) return { ...base, state: "closed", detail: `The ${y} tag deadline has passed.` };
  const cfg = parseTagWindowOpens(opensRaw);
  if (!cfg.ok) {
    return cfg.reason === "unset"
      ? { ...base, state: "unconfigured", detail: `No opening time is set for the ${y} tag window, so tags are not accepted yet.` }
      : { ...base, state: "unreadable", detail: `The configured tag window opening could not be read, so tags are not accepted.` };
  }
  if (cfg.year !== y) return { ...base, state: "unconfigured", opens_utc: cfg.iso, detail: `The configured tag window opening (${cfg.iso}) is for ${cfg.year}, not ${y}, so tags are not accepted for ${y} yet.` };
  if (!(nowMs >= cfg.ms)) return { ...base, state: "not_open", opens_utc: cfg.iso, detail: `The ${y} tag window opens ${cfg.iso}.` };
  return { ...base, state: "open", open: true, opens_utc: cfg.iso, detail: "" };
}
