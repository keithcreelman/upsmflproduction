// salary_write_guard.js — the one way a salary/contract row reaches MFL (`import?TYPE=salaries`).
//
//   const w = await openSalaryWrite(salaryWriteDeps(env, activeSeason), { season, leagueId, source, reason, xml, before });
//   if (!w.ok) return refuse(w.http, w.code, w.message);     // nothing was sent
//   … send exactly that xml …
//   await w.finish({ status, after });
//
// openSalaryWrite does three things before anything is sent:
//   1. Season: a write to a season that is over is refused unless the commissioner authorized that exact change
//      (`authorization`, below). A season that can't be placed is refused too: unknown is never "still open".
//   2. Record: one salary_change_log row per player (source, reason, season, before, intended). If it can't be
//      recorded, it isn't sent. finish() adds what MFL shows afterwards. A row that still says "sending" is a write
//      whose outcome nobody recorded.
//   3. Ticket: the worker's `fetch` (mfl_session_guard.js) refuses any salaries import whose exact payload has no open
//      ticket here, so a route that forgets this module can't write.
//
// The mirrored test league holds no real contract: it skips 1 and 2 and still needs a ticket.
// Pure apart from the injected database and season reader.

const s = (v) => (v == null ? "" : String(v).trim());
const digits = (v) => s(v).replace(/\D/g, "");

/** Leagues that are not UPS. Everything else, the pre-2017 league ids included, is treated as real. */
export const TEST_LEAGUES = new Set(["25625"]);
export const isTestLeague = (leagueId) => TEST_LEAGUES.has(digits(leagueId));

export const FIELDS = Object.freeze(["salary", "contractStatus", "contractYear", "contractInfo"]);
const MFL_HOST = /^(api|www\d{0,2})\.myfantasyleague\.com$/i;

// ── Seasons ─────────────────────────────────────────────────────────────────
/**
 * Is this season over? "open" | "finished" | "unknown".
 * This calendar year or later can't be over (a season ends in January of the next year), so no lookup is made for it.
 * For an earlier year, `active()` ({ ok, season }) is the league's own answer; unreadable → unknown.
 */
export async function seasonState({ season, nowMs, active }) {
  const yr = s(season);
  if (!/^20\d\d$/.test(yr)) return { state: "unknown", detail: "season_not_named" };
  if (Number(yr) >= new Date(nowMs).getUTCFullYear()) return { state: "open", detail: "current_year" };
  let act = null;
  try { act = await active(); } catch (e) { act = { ok: false, reason: s(e && e.message) }; }
  if (!act || !act.ok || !/^20\d\d$/.test(s(act.season))) return { state: "unknown", detail: s(act && act.reason) || "active_season_unreadable" };
  return Number(yr) < Number(act.season) ? { state: "finished", detail: `active_${act.season}` } : { state: "open", detail: `active_${act.season}` };
}

const REFUSALS = {
  season_finished: (y) => `The ${y} season is over, so its contracts can't be changed here. Nothing was sent.`,
  season_unknown: (y) => `Couldn't confirm whether the ${y || "named"} season is still open, so nothing was sent. Try again in a moment.`,
};
const no = (http, code, message) => ({ ok: false, http, code, message });

/** The season check alone, for a route that wants to refuse early. null = go on. */
export async function refuseFinishedSeason(deps, { season, leagueId }) {
  if (isTestLeague(leagueId)) return null;
  const st = await seasonState({ season, nowMs: deps.nowMs(), active: () => deps.activeSeason(leagueId) });
  if (st.state === "open") return null;
  return st.state === "finished" ? no(409, "season_finished", REFUSALS.season_finished(s(season))) : no(503, "season_unknown", REFUSALS.season_unknown(s(season)));
}

// ── The commissioner's authorization for one change to a finished season ────
const APPROVAL = /^https:\/\/github\.com\/keithcreelman\/upsmflproduction\/(issues|pull)\/\d+(#[\w-]+)?$/;
const blankRow = () => Object.fromEntries(FIELDS.map((f) => [f, ""]));
const rowOf = (r) => Object.fromEntries(FIELDS.map((f) => [f, s(r && r[f])]));
const money = (v) => s(v).replace(/[$,]/g, "").replace(/\.0+$/, "");
// Does MFL show what was sent? Only the fields the payload named: one it left out was never asked for.
const landedAs = (row, now) => !!now && row.sent.every((f) => (f === "salary" ? money(row[f]) === money(now[f]) : s(row[f]) === s(now[f])));
const same = (a, b) => FIELDS.every((f) => s(a && a[f]) === s(b && b[f]));

/**
 * authorization = { season, approval_ref, expected_before: { "<player id>": { salary, contractStatus, contractYear, contractInfo } } }
 * It covers exactly the players sent, and only while MFL still shows exactly what the commissioner was shown.
 * → "" when it holds, or what is wrong with it.
 */
export function authorizationProblem({ authorization: a, season, reason, rows, before }) {
  if (!a || typeof a !== "object") return "no authorization was given";
  if (s(a.season) !== s(season)) return "the authorization names a different season";
  if (s(reason).length < 20) return "the reason must say what is being corrected and why";
  if (!APPROVAL.test(s(a.approval_ref))) return "approval_ref must link the issue or pull request that holds the commissioner's approval";
  const exp = a.expected_before && typeof a.expected_before === "object" ? a.expected_before : {};
  const named = Object.keys(exp).sort().join(), sent = rows.map((r) => r.id).sort().join();
  if (!named || named !== sent) return "the authorization must name exactly the players being changed";
  if (!before) return "MFL's current contracts couldn't be read";
  for (const r of rows) if (r.sent.length !== FIELDS.length) return `player ${r.id}'s correction must name all four contract fields`;
  for (const r of rows) if (!same(exp[r.id], before[r.id] || blankRow())) return `player ${r.id}'s contract in MFL isn't what was approved for correction`;
  return "";
}

// ── The payload ─────────────────────────────────────────────────────────────
const unesc = (v) => v.replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
/** The rows an import payload would write: read from what is sent, so the record can't differ from it. */
export function rowsInPayload(xml) {
  return [...s(xml).matchAll(/<player\b([^>]*?)\/?>/g)].map((m) => {
    const a = Object.fromEntries([...m[1].matchAll(/(\w+)\s*=\s*"([^"]*)"/g)].map((x) => [x[1], unesc(x[2])]));
    return { id: digits(a.id), ...rowOf(a), sent: FIELDS.filter((f) => f in a) };
  });
}
/** Rows from any of the worker's readers (MFL's own field names, or snake_case) → { id: { salary, … } }. null stays null. */
export function byPlayer(rows) {
  if (!rows) return null;
  const list = Array.isArray(rows) ? rows : Object.entries(rows).filter(([, r]) => r).map(([id, r]) => ({ ...r, id: r.id || r.player_id || id }));
  return Object.fromEntries(list.filter(Boolean).map((r) => [digits(r.id || r.player_id), rowOf({
    salary: r.salary, contractStatus: r.contractStatus ?? r.contract_status, contractYear: r.contractYear ?? r.contract_year, contractInfo: r.contractInfo ?? r.contract_info,
  })]));
}

// ── Tickets: what `fetch` checks ────────────────────────────────────────────
const TICKET_MS = 10 * 60 * 1000;
const tickets = new Map();
const ticketKey = (season, leagueId, xml) => `${s(season)}|${digits(leagueId)}|${s(xml)}`;

let testDeployment = false;
/** Called with env at the start of every request and scheduled run. A test deployment may write to the test league only. */
export function setDeployment(env) { testDeployment = s(env && env.UPS_ENV).toLowerCase() === "test"; }

/** Throws when a request to MFL is a write this worker may not make. Reads and other hosts pass. */
export function assertMflWriteAllowed(url, init, nowMs = Date.now()) {
  let u; try { u = new URL(String(url)); } catch (_) { return; }
  if (!MFL_HOST.test(u.hostname)) return;
  const method = s(init && init.method).toUpperCase() || "GET";
  const isImport = /\/import\/?$/i.test(u.pathname);
  if ((method === "GET" || method === "HEAD") && !isImport) return;                 // a page or an export
  if (/\/(export|login)\/?$/i.test(u.pathname)) return;                            // a read, or an owner signing in
  const body = init && init.body;
  const form = body instanceof URLSearchParams ? body : new URLSearchParams(typeof body === "string" ? body : "");
  const field = (...names) => { for (const n of names) { const v = s(form.get(n)) || s(u.searchParams.get(n)); if (v) return v; } return ""; };
  const leagueId = digits(field("L", "LEAGUE_ID", "league_id"));
  if (testDeployment && !isTestLeague(leagueId)) throw new Error(`refused: a test deployment never writes to MFL league ${leagueId || "(none named)"}`);
  if (!isImport || field("TYPE").toLowerCase() !== "salaries") return;
  const xml = field("DATA");
  if (!xml) {
    if (method === "GET" || method === "HEAD") return;                             // finding the league's server: nothing to write
    throw new Error("refused: a salaries import with no payload");
  }
  const season = (/^\/(\d{4})\//.exec(u.pathname) || [])[1] || "";
  const t = tickets.get(ticketKey(season, leagueId, xml));
  if (!t || nowMs > t.until) throw new Error(`refused: a ${season || "?"} salaries import that wasn't opened through salary_write_guard.js`);
}

// ── The record ──────────────────────────────────────────────────────────────
const COLUMNS = ["created_ts", "endpoint", "league_id", "season", "dry_run", "actor_ip", "actor_ua", "actor_had_api_key", "player_id",
  "before_salary", "before_contract_status", "before_contract_year", "before_contract_info",
  "after_salary", "after_contract_status", "after_contract_year", "after_contract_info",
  "intended_salary", "intended_contract_status", "intended_contract_year", "intended_contract_info", "landed", "import_status", "notes"];
const ADDED = ["reason", "approval_ref", "write_id"];                                // migration 0185

export async function ensureSalaryChangeLogTable(db) {
  if (!db) return { ok: false, error: "no_db_binding" };
  try {
    await db.exec("CREATE TABLE IF NOT EXISTS salary_change_log ( id INTEGER PRIMARY KEY AUTOINCREMENT, created_ts TEXT NOT NULL, endpoint TEXT NOT NULL, " +
      "league_id TEXT, season TEXT, dry_run INTEGER NOT NULL DEFAULT 0, actor_ip TEXT, actor_ua TEXT, actor_had_api_key INTEGER NOT NULL DEFAULT 0, player_id TEXT, " +
      "before_salary TEXT, before_contract_status TEXT, before_contract_year TEXT, before_contract_info TEXT, " +
      "after_salary TEXT, after_contract_status TEXT, after_contract_year TEXT, after_contract_info TEXT, " +
      "intended_salary TEXT, intended_contract_status TEXT, intended_contract_year TEXT, intended_contract_info TEXT, " +
      "landed INTEGER, import_status INTEGER, notes TEXT, reason TEXT, approval_ref TEXT, write_id TEXT );");
    await db.exec("CREATE INDEX IF NOT EXISTS idx_salary_change_log_lookup ON salary_change_log(league_id, season, player_id, created_ts);");
    return { ok: true };
  } catch (e) { return { ok: false, error: `schema_failed: ${(e && e.message) || String(e)}` }; }
}

const orNull = (v) => (v === undefined || v === "" ? null : v);
async function insertRows(db, rows) {
  const put = (cols, list) => db.batch(list.map((r) => db.prepare(`INSERT INTO salary_change_log (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(",")})`).bind(...cols.map((c) => orNull(r[c]) ?? null))));
  try { await put([...COLUMNS, ...ADDED], rows); return ""; }
  catch (e) {
    if (!/no column named|no such column/i.test(s(e && e.message))) throw e;
    // The worker reached production before migration 0185: the reason and approval are kept in the notes until it is applied.
    const kept = [`reason: ${rows[0].reason}`, rows[0].approval_ref && `approval: ${rows[0].approval_ref}`].filter(Boolean).join(" | ");
    await put(COLUMNS, rows.map((r) => ({ ...r, notes: `${r.notes} | ${kept}` })));
    return ` | ${kept}`;
  }
}

const FIELD_COLUMN = { salary: "salary", contractStatus: "contract_status", contractYear: "contract_year", contractInfo: "contract_info" };
const columnsOf = (prefix, row) => (row ? Object.fromEntries(FIELDS.map((f) => [`${prefix}_${FIELD_COLUMN[f]}`, s(row[f])])) : {});

export function salaryWriteDeps(env, activeSeason, over) {
  return { db: (env && (env.TWB_OUTBOX_DB || env.TWB_DB || env.DB || env.UPS_MFL_DB)) || null, activeSeason: (leagueId) => activeSeason(leagueId, env), nowMs: () => Date.now(), ...(over || {}) };
}

/**
 * req: { season, leagueId, source, reason, xml, before, actor: { ip, ua, had_api_key }, authorization }
 *   before: what MFL shows now, from any reader (byPlayer) or null when it wasn't read
 * → { ok: false, http, code, message } (nothing may be sent) or { ok: true, write_id, finish({ status, after, note }) }
 */
export async function openSalaryWrite(deps, req) {
  const season = s(req.season), leagueId = digits(req.leagueId), xml = s(req.xml), source = s(req.source), reason = s(req.reason);
  const rows = rowsInPayload(xml), before = byPlayer(req.before);
  if (!rows.length || rows.some((r) => !r.id)) return no(400, "no_rows", "There was no contract to write, so nothing was sent.");
  if (!source || !reason) return no(400, "reason_required", "A salary write needs a source and a reason. Nothing was sent.");
  const key = ticketKey(season, leagueId, xml);
  const open = () => {
    const now = deps.nowMs();
    for (const [k, t] of tickets) if (now > t.until) tickets.delete(k);
    tickets.set(key, { until: now + TICKET_MS });
  };
  if (isTestLeague(leagueId)) { open(); return { ok: true, write_id: "", test_league: true, finish: async () => { tickets.delete(key); return { ok: true, landed: null }; } }; }

  const st = await seasonState({ season, nowMs: deps.nowMs(), active: () => deps.activeSeason(leagueId) });
  if (st.state === "unknown") return no(503, "season_unknown", REFUSALS.season_unknown(season));
  if (st.state === "finished") {
    const problem = authorizationProblem({ authorization: req.authorization, season, reason, rows, before });
    if (problem) return no(409, "season_finished", `${REFUSALS.season_finished(season)} A correction needs the commissioner's authorization: ${problem}.`);
  }

  const created_ts = new Date(deps.nowMs()).toISOString(), write_id = crypto.randomUUID(), actor = req.actor || {};
  const approval_ref = st.state === "finished" ? s(req.authorization.approval_ref) : "";
  const say = (kind, more) => { try { console.log(JSON.stringify({ kind: "salary_write", step: kind, write_id, source, season, league_id: leagueId, players: rows.map((r) => r.id).slice(0, 40), count: rows.length, ...more })); } catch (_) { /* a log line */ } };
  if (!deps.db) return no(503, "not_recorded", "The change couldn't be recorded, so nothing was sent. Try again in a moment.");
  let keptInNotes = "";
  try {
    const made = await ensureSalaryChangeLogTable(deps.db);
    if (!made.ok) throw new Error(made.error);
    keptInNotes = await insertRows(deps.db, rows.map((r) => ({
      created_ts, endpoint: source, league_id: leagueId, season, dry_run: 0, actor_ip: s(actor.ip), actor_ua: s(actor.ua).slice(0, 200), actor_had_api_key: actor.had_api_key ? 1 : 0,
      player_id: r.id, ...columnsOf("before", before && before[r.id]), ...columnsOf("intended", r), notes: "sending", reason, approval_ref, write_id,
    })));
  } catch (e) {
    console.error("[salary-write] not recorded, so not sent:", (e && e.message) || String(e));
    return no(503, "not_recorded", "The change couldn't be recorded, so nothing was sent. Try again in a moment.");
  }
  open();
  say("opened", { reason, approval_ref: approval_ref || undefined });

  let done = false;
  const finish = async ({ status, after, note } = {}) => {
    if (done) return { ok: true, repeated: true };
    done = true;
    tickets.delete(key);
    const now = byPlayer(after);
    const landedOf = (r) => (now ? (landedAs(r, now[r.id]) ? 1 : 0) : null);
    try {
      await deps.db.batch(rows.map((r) => {
        const a = columnsOf("after", now && now[r.id]), landed = landedOf(r);
        const said = s(note) || (landed == null ? "sent_not_read_back" : landed ? "committed" : "mismatch_or_rejected");
        return deps.db.prepare("UPDATE salary_change_log SET after_salary=?, after_contract_status=?, after_contract_year=?, after_contract_info=?, landed=?, import_status=?, notes=? " +
          "WHERE league_id=? AND season=? AND player_id=? AND created_ts=? AND endpoint=?")
          .bind(orNull(a.after_salary) ?? null, orNull(a.after_contract_status) ?? null, orNull(a.after_contract_year) ?? null, orNull(a.after_contract_info) ?? null,
            landed, Number.isFinite(Number(status)) && status !== null && status !== "" ? Number(status) : null, said + keptInNotes, leagueId, season, r.id, created_ts, source);
      }));
      say("finished", { status, landed: rows.filter((r) => landedOf(r) === 1).length, read_back: !!now });
      return { ok: true, landed: now ? rows.every((r) => landedOf(r) === 1) : null };
    } catch (e) {
      // The write is on file as "sending": its outcome is what is missing.
      console.error(`[salary-write] ${write_id}: sent, but the outcome wasn't recorded:`, (e && e.message) || String(e));
      return { ok: false, landed: now ? rows.every((r) => landedOf(r) === 1) : null };
    }
  };
  return { ok: true, write_id, finished_season: st.state === "finished", finish };
}
