// What the sign-in needs around it, all made up and all on this computer: a database (SQLite, as D1 is), an MFL, and a browser that keeps a cookie.
// Nothing here is a real account: the names, passwords and IDs exist only in the tests.
import { DatabaseSync } from 'node:sqlite';

export const SITE = 'https://private.example', KEY = Buffer.alloc(32, 7).toString('base64');
export const OWNER = { username: 'made-up-owner', password: 'made up & pass+word=1%', id: 'made+up/value==', fid: '0008' };
export const SECOND = { username: 'other.person@example.com', password: 'another-made-up', id: 'made+up/second==', fid: '0002' };
export const STRANGER = { username: 'no-team-here', password: 'x1', id: 'madeupstranger', fid: null };

/** D1's own few calls over SQLite. `down` makes every call fail; `ran` keeps the statements. */
export function database() {
  const db = new DatabaseSync(':memory:'), D = { down: false, ran: [], all: (sql, ...v) => db.prepare(sql).all(...v) };
  D.d1 = { prepare(sql) {
    const call = (v) => ({ bind: (...more) => call(more),
      async run() { D.ran.push(sql); if (D.down) throw new Error('D1_ERROR: made up'); const r = db.prepare(sql).run(...v); return { success: true, meta: { changes: Number(r.changes) } }; },
      async first() { D.ran.push(sql); if (D.down) throw new Error('D1_ERROR: made up'); return db.prepare(sql).get(...v) ?? null; } });
    return call([]);
  } };
  return D;
}
/** MFL's login and "my leagues", in the shapes its own pages show. people: who has an account. Turn one off with `revoked`. */
export function fakeMfl(people = [OWNER, SECOND, STRANGER]) {
  const M = { asked: [], down: false, revoked: new Set(), odd: null, league: '74598' };
  M.answer = async (address, init = {}) => {
    const u = new URL(address); M.asked.push({ method: init.method ?? 'GET', url: u.href, body: init.body ?? null, headers: { ...init.headers }, redirect: init.redirect });
    if (M.odd) { const r = M.odd(u, init); if (r) return r; }
    if (M.down) throw new Error('made up: no answer');
    if (/\/login$/.test(u.pathname)) {
      const f = new URLSearchParams(init.body), p = init.method === 'POST' && people.find((x) => x.username === f.get('USERNAME') && x.password === f.get('PASSWORD'));
      return new Response(p ? `<?xml version="1.0" encoding="utf-8"?>\n<status MFL_USER_ID="${p.id}">OK</status>` : '<?xml version="1.0" encoding="utf-8"?>\n<error status="Invalid Password">Invalid Password</error>', { status: 200 });
    }
    const id = decodeURIComponent(/MFL_USER_ID=([^;]*)/.exec(init.headers?.cookie ?? '')?.[1] ?? ''), p = !M.revoked.has(id) && people.find((x) => x.id === id);
    return new Response(JSON.stringify({ version: '1.0', leagues: p ? { league: [{ league_id: '10000', franchise_id: '0004', name: 'Another' }, ...(p.fid ? [{ league_id: M.league, franchise_id: p.fid, name: 'UPS' }] : [])] } : {} }), { status: 200 });
  };
  return M;
}
export const isMfl = (address) => /(^|\.)myfantasyleague\.com$/.test(new URL(address).hostname);
/** A browser's one cookie, taken from and given to the site's answers. */
export function jar() {
  const J = { cookie: '', set: null };
  J.take = (r) => { const s = r.headers.get('set-cookie'); if (s) { J.set = s; const [pair] = s.split(';'); J.cookie = /=$/.test(pair) ? '' : pair; } return r; };
  return J;
}
/** Signs people in at a relay once, before a test begins. -> { env, held: [{ cookie, 'x-ups-viewer' }], who: [...] }: what each one's page then sends. */
export async function signedIn(relay, people = [OWNER], site = SITE) {
  const env = { SIGN_IN_DB: database().d1, UPS_SESSION_KEY: KEY }, M = fakeMfl(people), real = globalThis.fetch, held = [];
  globalThis.fetch = M.answer;
  try {
    for (const p of people) {
      const J = jar(), r = J.take(await relay.fetch(new Request(`${site}/live/session`, { method: 'POST', headers: { origin: site, 'content-type': 'application/json' }, body: JSON.stringify({ username: p.username, password: p.password }) }), env));
      held.push({ cookie: J.cookie, 'x-ups-viewer': (await r.json()).who });
    }
  } finally { globalThis.fetch = real; }
  return { env, held, who: held.map((h) => h['x-ups-viewer']) };
}
/**
 * A door for the page's session where a made-up league answers who each sign-in is. The page's stand-in is then the made-up value itself, so the league can
 * tell from a request whose it was. ask(value) -> a team id or ''. D.now is who this browser is signed in as; change it and call D.other() for another tab.
 */
export function pageDoor(ask, value = '') {
  const D = { now: value, down: false, ended: false, listeners: {}, channel: { postMessage() {}, onmessage: null } };
  const who = async () => { if (D.down) return { state: 'unknown' }; if (!D.now) { const ended = D.ended; D.ended = false; return { state: 'out', ended }; } const fid = await ask(D.now); return fid === null ? { state: 'mfl_down' } : fid ? { state: 'in', fid, who: D.now } : { state: 'out', ended: true }; };
  D.door = { who, signIn: async (name) => { D.now = name; return who(); }, signOut: async () => { if (D.down) return false; D.now = ''; return true; } };
  D.other = (next) => { D.now = next; D.channel.onmessage?.({ data: 'changed' }); };
  return D;
}
/** Asks a made-up league who a value is, as the page's old question did: a team id, '' for nobody, null for no answer. */
export const askLeague = (connect, server = 'https://league.example') => async (value) => {
  try { const r = await connect(`${server}/api/me?L=74598&MFL_USER_ID=${encodeURIComponent(value)}`), b = r.ok ? JSON.parse(await r.text()) : null; return b ? (b.configured ? b.franchise_id : '') : null; } catch { return null; }
};
