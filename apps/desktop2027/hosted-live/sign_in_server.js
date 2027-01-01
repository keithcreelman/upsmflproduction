// Signing in with an MFL account, on the server. Self-contained: it knows nothing about the site it runs in, so each UPS app can carry its own copy and be
// released on its own. Apps that are given the same database, the same key and the same cookie domain share one sign-in.
//
//   1. The page sends a username and password once, in a request body. They go to MFL's documented login and are then dropped: never stored, never logged.
//   2. MFL answers with its own sign-in ID. MFL says which team that ID holds in this league. The ID is kept encrypted, tied to that one record.
//   3. The browser gets a random cookie that page code can't read. The database holds only a digest of it.
//
// A sign-in ends when its owner signs out, when MFL stops accepting the ID, after IDLE_MS without a visit, or when a replaced copy of the cookie turns up.
// There is no other time limit. The cookie's secret is replaced as it is used (ROTATE_MS).
// "MFL or the database didn't answer" is its own answer: never "signed out" and never "signed in".
// A sign-in is one owner, one team, one league. It carries no commissioner power; `signedInAt` is there so that sensitive work can ask for the password again.

export function createSignIn({ league, season, cookieDomain = '', now = () => Date.now(), ask = (...a) => fetch(...a) }) {
  const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
  const IDLE_MS = 180 * DAY;            // the league office’s own choice, December 25, 2026
  const ROTATE_MS = 7 * DAY, OVERLAP_MS = MINUTE;   // a new secret weekly; the old one works for a minute after the new one is first used (other open tabs)
  const RENEW_MS = DAY;                 // "last used" and the cookie's own end are moved forward at most once a day
  const PROVE_MS = 12 * HOUR, PROVE_AGAIN_MS = 5 * MINUTE;   // how often MFL is asked whether it still accepts the ID
  const TRY_MS = 15 * MINUTE, TRIES_NAME = 8, TRIES_PLACE = 20;
  const MOST_BODY = 4096, MFL_WAIT_MS = 15000, MFL_MOST = 512 * 1024;
  const NAME = cookieDomain ? '__Secure-ups_session' : '__Host-ups_session';
  const SIGN_INS = 'ups_sign_ins', TRIES = 'ups_sign_in_tries';
  const enc = new TextEncoder();

  const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const random = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));
  const digest = async (text) => b64u(await crypto.subtle.digest('SHA-256', enc.encode(text)));

  /** The database and the keys made from the one secret, or null when this site isn't set up: then nobody can sign in and nothing is read. */
  async function kept(env) {
    const db = env?.SIGN_IN_DB, raw = String(env?.UPS_SESSION_KEY ?? '').trim();
    let bytes; try { bytes = unb64u(raw.replace(/=+$/, '')); } catch { return null; }
    if (!db || bytes.length !== 32) return null;
    const base = await crypto.subtle.importKey('raw', bytes, 'HKDF', false, ['deriveKey']);
    const make = (use, alg, uses) => crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(use) }, base, alg, false, uses);
    return { db, seal: await make('ups sign-in id', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']), mark: await make('ups sign-in tries', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign']) };
  }
  // the record the ID belongs to is part of the lock: a sealed ID moved to another record, team or league doesn't open
  const lock = (iv, row) => ({ name: 'AES-GCM', iv, additionalData: enc.encode(['v1', row.id, row.league_id, row.franchise_id].join('|')) });
  async function seal(k, row, id) { const iv = crypto.getRandomValues(new Uint8Array(12)); return `v1.${b64u(iv)}.${b64u(await crypto.subtle.encrypt(lock(iv, row), k.seal, enc.encode(id)))}`; }
  async function unseal(k, row) {
    const m = /^v1\.([\w-]+)\.([\w-]+)$/.exec(row.sealed ?? ''); if (!m) return '';
    try { return new TextDecoder().decode(await crypto.subtle.decrypt(lock(unb64u(m[1]), row), k.seal, unb64u(m[2]))); } catch { return ''; }
  }

  const TABLES = [
    `CREATE TABLE IF NOT EXISTS ${SIGN_INS} (id TEXT PRIMARY KEY, league_id TEXT NOT NULL, franchise_id TEXT NOT NULL, ref TEXT NOT NULL, secret TEXT NOT NULL, old_secret TEXT, old_until INTEGER, rotated_at INTEGER NOT NULL, sealed TEXT NOT NULL, signed_in_at INTEGER NOT NULL, used_at INTEGER NOT NULL, proven_at INTEGER NOT NULL, refused_at INTEGER) WITHOUT ROWID`,
    `CREATE INDEX IF NOT EXISTS ${SIGN_INS}_used ON ${SIGN_INS} (used_at)`,
    `CREATE TABLE IF NOT EXISTS ${TRIES} (who TEXT PRIMARY KEY, n INTEGER NOT NULL, since INTEGER NOT NULL) WITHOUT ROWID`,
    `CREATE INDEX IF NOT EXISTS ${TRIES}_since ON ${TRIES} (since)`,
  ];
  const run = (k, sql, ...values) => k.db.prepare(sql).bind(...values).run();
  const changed = (r) => Number(r?.meta?.changes ?? 0) > 0;
  const end = (k, id) => run(k, `DELETE FROM ${SIGN_INS} WHERE id = ?`, id);

  // ---------- the cookie ----------
  const written = (value, seconds) => `${NAME}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict${cookieDomain ? `; Domain=${cookieDomain}` : ''}`;
  const give = (id, secret) => written(`${id}.${secret}`, IDLE_MS / 1000), GONE = written('', 0);
  function carried(request) {
    const all = (request.headers.get('cookie') ?? '').split(';').map((c) => c.trim()).filter((c) => c.startsWith(`${NAME}=`));
    if (!all.length) return null;
    const m = all.length === 1 ? /^([\w-]{16})\.([\w-]{43})$/.exec(all[0].slice(NAME.length + 1)) : null;
    return m ? { id: m[1], secret: m[2] } : { id: '', secret: '' };
  }

  /**
   * The record behind this request's cookie. -> { state: 'in', k, row, secret, mflId } | { state: 'none' } no cookie | { state: 'ended' } one that no longer
   * works | { state: 'unknown' } couldn't be looked up. Changes nothing but what the cookie itself proves.
   */
  async function holder(request, env) {
    const c = carried(request); if (!c) return { state: 'none' };
    if (!c.id) return { state: 'ended' };
    try {
      const k = await kept(env); if (!k) return { state: 'unknown' };
      let row; try { row = await k.db.prepare(`SELECT * FROM ${SIGN_INS} WHERE id = ?`).bind(c.id).first(); } catch (e) { if (!/no such table/i.test(String(e?.message))) throw e; row = null; }
      if (!row || row.league_id !== league) return { state: 'ended' };
      const mine = await digest(c.secret), at = now();
      if (mine === row.secret) {
        if (at - row.used_at > IDLE_MS) { await end(k, row.id); return { state: 'ended' }; }
        if (row.old_secret && row.old_until === null) await run(k, `UPDATE ${SIGN_INS} SET old_until = ? WHERE id = ? AND secret = ? AND old_until IS NULL`, at + OVERLAP_MS, row.id, mine);   // the new cookie arrived
      } else if (mine === row.old_secret) {
        if (at - row.used_at > IDLE_MS || (row.old_until !== null && at > row.old_until)) { await end(k, row.id); return { state: 'ended' }; }   // a replaced cookie, used after its replacement: somebody holds a copy
      } else return { state: 'ended' };
      const mflId = await unseal(k, row); if (!mflId) { await end(k, row.id); return { state: 'ended' }; }   // the key was changed, or the record was
      return { state: 'in', k, row, mine, mflId };
    } catch { return { state: 'unknown' }; }
  }

  // ---------- MFL ----------
  const MFL = `https://api.myfantasyleague.com/${season}`, AGENT = 'upsmflproduction-worker';
  const isMfl = (u) => u.protocol === 'https:' && /^(?:api|www\d*)\.myfantasyleague\.com$/.test(u.hostname) && !u.port && !u.username && !u.password;
  /** One question to MFL, following it only to another of its own servers. -> { text }, { silent: true } when MFL gave no answer at all (no connection, too slow,
   * too busy, broken), or { status } for an answer that can't be used. Only silence is "MFL is down". */
  async function mfl(address, init) {
    try {
      let to = new URL(address);
      for (let hop = 0; hop < 3; hop++) {
        const r = await ask(to.href, { ...init, redirect: 'manual', signal: AbortSignal.timeout(MFL_WAIT_MS) });
        if (r.status >= 300 && r.status < 400) {
          const next = new URL(r.headers.get('location') ?? '', to); await r.body?.cancel?.();
          if (!isMfl(next) || next.pathname !== to.pathname) return { status: r.status };
          to = next; continue;
        }
        if (r.status !== 200) { await r.body?.cancel?.(); return r.status === 429 || r.status >= 500 ? { silent: true } : { status: r.status }; }
        if (Number(r.headers.get('content-length')) > MFL_MOST) { await r.body?.cancel?.(); return { status: 200 }; }
        const text = await r.text(); return text.length > MFL_MOST ? { status: 200 } : { text };
      }
    } catch { return { silent: true }; }
    return { status: 302 };
  }
  const plain = (v) => v.replace(/&(?:amp|#38);/g, '&').replace(/&(?:quot|#34);/g, '"').replace(/&#(\d{1,3});/g, (_, n) => String.fromCharCode(n));
  /** -> { id } | { wrong: true } | { down: true } no answer at all | { unclear: true } an answer that is neither a sign-in nor MFL's own "wrong password": still a try */
  async function login(username, password) {
    const heard = await mfl(`${MFL}/login`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': AGENT }, body: new URLSearchParams({ USERNAME: username, PASSWORD: password, XML: '1' }).toString() });
    if (heard.silent) return { down: true };
    const text = heard.text ?? '', status = /<status\b([^>]*)>/i.exec(text)?.[1];
    if (status) {
      let id = plain(/\bMFL_USER_ID\s*=\s*"([^"]*)"/i.exec(status)?.[1] ?? (/\bcookie_name\s*=\s*"MFL_USER_ID"/i.test(status) ? /\bcookie_value\s*=\s*"([^"]*)"/i.exec(status)?.[1] ?? '' : ''));
      if (/%[0-9a-f]{2}/i.test(id)) { try { id = decodeURIComponent(id); } catch { id = ''; } }
      return /^[\x21-\x7e]{1,512}$/.test(id) ? { id } : { unclear: true };
    }
    return /<error\b/i.test(text) ? { wrong: true } : { unclear: true };
  }
  // whole phrases about a sign-in, not words: "the error has been logged" is about MFL, not about the owner
  const REFUSAL = /\bnot (?:logged|signed) ?in\b|\b(?:must|need to|please|first) (?:be )?(?:logg?(?:ed)?|sign(?:ed)?) ?in\b|\brequires? (?:a |an |the )?(?:valid )?(?:logged[ -]?in|log ?in|user|cookie|MFL_USER_ID)\b|\b(?:in|not a )valid (?:user|cookie|session|log ?in)\b|\b(?:user|cookie|session|log ?in) (?:is |has )?(?:invalid|expired|not valid)\b|\b(?:not authori[sz]ed|unauthori[sz]ed)\b/i;
  /** Which team the ID holds in this league, by MFL's own list. -> { fid } | { none: true } it has leagues, and none here | { refused: true } the ID isn't accepted, or has no
   * league at all: one such answer can be MFL's own fault, so who() asks twice | { down: true } */
  async function teamOf(id) {
    const heard = await mfl(`${MFL}/export?TYPE=myleagues&JSON=1`, { method: 'GET', headers: { cookie: `MFL_USER_ID=${encodeURIComponent(id)}`, 'user-agent': AGENT } });
    if (heard.status === 401 || heard.status === 403) return { refused: true };
    let body; try { body = JSON.parse(heard.text); } catch { return { down: true }; }
    if (body?.error) return REFUSAL.test(JSON.stringify(body.error)) ? { refused: true } : { down: true };   // MFL's own fault is not an answer about the owner
    if (!body?.leagues || typeof body.leagues !== 'object') return { down: true };
    const all = [body.leagues.league ?? []].flat(), mine = all.find((l) => String(l?.league_id) === league), fid = String(mine?.franchise_id ?? '');
    return /^\d{4}$/.test(fid) && fid !== '0000' ? { fid } : all.length ? { none: true } : { refused: true, empty: true };
  }

  // ---------- too many tries ----------
  const marked = async (k, text) => b64u(await crypto.subtle.sign('HMAC', k.mark, enc.encode(text)));
  /** One home or phone is one place, however many IPv6 addresses it has. */
  function place(request) {
    const ip = request.headers.get('cf-connecting-ip') ?? ''; if (!ip.includes(':') || ip.includes('.')) return ip;
    const [head, tail = null] = ip.toLowerCase().split('::'), a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
    const groups = tail === null ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
    return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
  }
  /** Counted before MFL is asked, so tries sent together are all counted. -> minutes to wait, or 0. */
  async function count(k, who, most) {
    const at = now(), row = await k.db.prepare(`INSERT INTO ${TRIES} (who, n, since) VALUES (?1, 1, ?2) ON CONFLICT (who) DO UPDATE SET n = CASE WHEN since <= ?3 THEN 1 ELSE n + 1 END, since = CASE WHEN since <= ?3 THEN ?2 ELSE since END RETURNING n, since`).bind(who, at, at - TRY_MS).first();
    return row.n > most ? Math.max(1, Math.ceil((row.since + TRY_MS - at) / MINUTE)) : 0;
  }
  const uncount = (k, ...who) => Promise.all(who.map((w) => run(k, `UPDATE ${TRIES} SET n = n - 1 WHERE who = ? AND n > 0`, w))).catch(() => {});

  // ---------- the three questions ----------
  const said = (status, body, more = {}) => ({ status, body, ...more });
  const signedIn = (row) => ({ ok: true, state: 'in', fid: row.franchise_id, who: row.ref });
  const UNKNOWN = said(503, { ok: false, state: 'unknown' });

  async function form(request) {
    if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get('content-type') ?? '') || Number(request.headers.get('content-length')) > MOST_BODY) return null;
    let b; try { const text = await request.text(); b = text.length <= MOST_BODY ? JSON.parse(text) : null; } catch { return null; }
    if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).sort().join() !== 'password,username') return null;
    const { username, password } = b; if (typeof username !== 'string' || typeof password !== 'string') return null;
    const name = username.trim();   // a phone's keyboard often leaves a space after a name; a password is sent exactly as typed
    return name && name.length <= 200 && password && password.length <= 500 && ![name, password].some((v) => /[\x00-\x1f\x7f]/.test(v)) ? { name, password } : null;
  }

  async function begin(request, env) {
    const typed = await form(request); if (!typed) return said(400, { ok: false, state: 'unreadable' });
    let k = null, name = '', from = '';
    try {
      k = await kept(env); if (!k) return said(503, { ok: false, state: 'not_ready' });
      const at = now();
      for (const sql of TABLES) await k.db.prepare(sql).run();
      await run(k, `DELETE FROM ${TRIES} WHERE since <= ?`, at - TRY_MS);
      await run(k, `DELETE FROM ${SIGN_INS} WHERE used_at < ?`, at - IDLE_MS);
      [name, from] = await Promise.all([marked(k, `name|${typed.name.toLowerCase()}`), marked(k, `place|${place(request)}`)]);
      const wait = Math.max(...await Promise.all([count(k, name, TRIES_NAME), count(k, from, TRIES_PLACE)]));
      if (wait) return said(429, { ok: false, state: 'too_many', minutes: wait });
    } catch { return UNKNOWN; }   // tries can't be counted, so the password goes nowhere
    const got = await login(typed.name, typed.password);
    if (got.wrong) return said(401, { ok: false, state: 'wrong' });
    if (got.unclear) return said(503, { ok: false, state: 'unclear' });   // counted: MFL did answer, and the owner isn't in
    const team = got.id ? await teamOf(got.id) : { down: true };
    if (team.down || (team.refused && !team.empty)) { await uncount(k, name, from); return said(503, { ok: false, state: 'mfl_down' }); }
    if (team.none || team.empty) return said(403, { ok: false, state: 'no_team' });
    try {
      const at = now(), before = await holder(request, env), secret = random(32);
      const row = { id: random(12), league_id: league, franchise_id: team.fid, ref: random(9) };
      await run(k, `INSERT INTO ${SIGN_INS} (id, league_id, franchise_id, ref, secret, rotated_at, sealed, signed_in_at, used_at, proven_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row.id, row.league_id, row.franchise_id, row.ref, await digest(secret), at, await seal(k, row, got.id), at, at, at);
      if (before.state === 'in') await end(k, before.row.id).catch(() => {});   // this browser's earlier sign-in is replaced, not left behind
      await run(k, `DELETE FROM ${TRIES} WHERE who = ?`, name).catch(() => {}); await uncount(k, from);
      return said(200, signedIn(row), { set: give(row.id, secret) });
    } catch { return UNKNOWN; }
  }

  async function who(request, env) {
    const h = await holder(request, env);
    if (h.state === 'none') return said(200, { ok: true, state: 'out', ended: false });
    if (h.state === 'ended') return said(200, { ok: true, state: 'out', ended: true }, { set: GONE });
    if (h.state !== 'in') return UNKNOWN;
    const { k, row, mine } = h, at = now();
    try {
      if (at - row.proven_at > PROVE_MS) {
        const team = await teamOf(h.mflId); if (team.down) return said(503, { ok: false, state: 'mfl_down' });
        // turned away once: nothing of theirs is shown from here on, and MFL is asked again minutes later before the sign-in is ended for good
        if (team.refused && !(row.refused_at !== null && at - row.refused_at >= PROVE_AGAIN_MS)) {
          if (row.refused_at === null) await run(k, `UPDATE ${SIGN_INS} SET refused_at = ? WHERE id = ? AND refused_at IS NULL`, at, row.id);
          return said(503, { ok: false, state: 'mfl_down' });
        }
        // MFL took a while: a newer sign-in may be in this browser by now, so an answer about this one leaves the browser's cookie alone
        if (team.fid !== row.franchise_id) { await end(k, row.id); return said(200, { ok: true, state: 'out', ended: true }); }
        if (!changed(await run(k, `UPDATE ${SIGN_INS} SET proven_at = ?, refused_at = NULL WHERE id = ?`, at, row.id))) return said(200, { ok: true, state: 'out', ended: true });
      }
      const current = mine === row.secret;
      // a new secret, weekly; and again when the last new one never reached the browser. Only the request that wins the change hands it out
      if ((current && at - row.rotated_at > ROTATE_MS) || (!current && row.old_until === null && at - row.rotated_at > OVERLAP_MS)) {
        const secret = random(32), r = await run(k, `UPDATE ${SIGN_INS} SET secret = ?, old_secret = ?, old_until = NULL, rotated_at = ?, used_at = ? WHERE id = ? AND secret = ? AND rotated_at = ?`, await digest(secret), mine, at, at, row.id, row.secret, row.rotated_at);
        return said(200, signedIn(row), changed(r) ? { set: give(row.id, secret) } : {});
      }
      if (current && at - row.used_at > RENEW_MS) {
        const r = await run(k, `UPDATE ${SIGN_INS} SET used_at = ? WHERE id = ? AND secret = ?`, at, row.id, row.secret);
        return said(200, signedIn(row), changed(r) ? { set: give(row.id, carried(request).secret) } : {});
      }
      return said(200, signedIn(row));
    } catch { return UNKNOWN; }
  }

  /** "Signed out" is said only once the record is gone. */
  async function finish(request, env) {
    const h = await holder(request, env);
    if (h.state === 'unknown') return UNKNOWN;
    if (h.state === 'in') { try { await end(h.k, h.row.id); } catch { return UNKNOWN; } }
    return said(200, { ok: true, state: 'out', ended: false }, { set: GONE });
  }

  return Object.freeze({
    begin, who, finish,
    /** For the site's own reads. `ref` is what the page says about whose data it is asking for: a page left open while somebody else signed in gets nothing. */
    async owner(request, env, ref) {
      const h = await holder(request, env); if (h.state === 'unknown' || (h.state === 'in' && h.row.refused_at !== null)) return { unknown: true };
      return h.state === 'in' && ref === h.row.ref ? { fid: h.row.franchise_id, mflId: h.mflId, id: h.row.id, k: h.k, signedInAt: h.row.signed_in_at } : { out: true };
    },
    /** The league server turned the ID away: ask MFL about it at the next look, not in twelve hours. */
    async doubt(o) { try { await run(o.k, `UPDATE ${SIGN_INS} SET proven_at = 0 WHERE id = ? AND proven_at < ?`, o.id, now() - PROVE_AGAIN_MS); } catch { /* asked again later anyway */ } },
  });
}
