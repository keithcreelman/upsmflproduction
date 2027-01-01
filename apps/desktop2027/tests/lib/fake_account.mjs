// A made-up league server for saved items, in memory, with the answers worker/src/owner_store.js gives (branch claude/owner-saved-items). Tests only.
// It is written from that file's header and rules, so a page test here is a test against those rules and not against the page's own idea of them.
const KINDS = { plan: { seasonal: 1, most: 8, bytes: 40000, named: 1 }, scenario: { seasonal: 1, most: 30, bytes: 120000, named: 1, fixed: 1 }, check: { seasonal: 1, most: 200, bytes: 40000, fixed: 1, of: 1 }, alerts: { bytes: 1000 }, watchlist: { bytes: 20000 }, columns: { bytes: 40000 }, settings: { bytes: 20000 } };
const PARTS = ['moves', 'pk', 'buys', 'cap', 'team', 'other', 'held', 'season', 'lim', 'booked', 'room', 'res'];
export function fakeAccount({ people, season = '2026', clock = () => Date.now(), on = true } = {}) {
  const rows = new Map(), log = [], S = { on, down: false, lose: 0, rows, log, tamper: null, at: 0 };
  const key = (fid, b) => [fid, b.kind, b.for_season ?? '', b.of ?? '', b.id ?? 'main'].join('|'), view = (r, data) => ({ kind: r.kind, ...(r.for_season ? { for_season: r.for_season } : {}), ...(KINDS[r.kind].seasonal ? { id: r.id } : {}), ...(r.of ? { of: r.of } : {}), ...(KINDS[r.kind].named ? { name: r.name } : {}), version: r.version, saved_at_utc: new Date(r.version).toISOString(), first_saved_at_utc: r.first, bytes: r.data.length, ...(r.kind === 'scenario' ? { needs_check: true } : {}), ...(data ? { data: r.data } : {}) });
  const no = (status, reason, more = {}) => [status, { ok: false, status: status === 503 ? 'unavailable' : 'refused', reason, saved: false, message: `Made-up refusal: ${reason}.`, ...more }];
  const mine = (fid) => [...rows.entries()].filter(([k]) => k.startsWith(fid + '|')).map(([, r]) => r);
  function save(fid, b) {
    const k = KINDS[b.kind]; if (!k || typeof b.data !== 'string') return no(400, 'bad_request'); if (b.data.length > k.bytes) return no(413, 'too_large'); if (k.seasonal && ![0, 1].includes(b.for_season - season)) return no(400, 'wrong_season'); if (k.named && !b.name) return no(400, 'bad_request');
    if (b.kind === 'alerts' && !Object.entries(JSON.parse(b.data)).every(([c, x]) => ['injury', 'outbid'].includes(c) && typeof x === 'boolean')) return no(400, 'bad_contents');
    if (b.kind === 'scenario') { const v = JSON.parse(b.data); if (!Number.isFinite(v.at) || PARTS.some((p) => !(p in (v.snap ?? {})))) return no(400, 'bad_contents'); }
    const id = key(fid, b), had = rows.get(id), done = (r, changed) => [200, { ok: true, status: 'saved', saved: true, changed, item: view(r) }];
    if (had && had.data === b.data && had.name === (b.name ?? '')) return done(had, false); if (had && k.fixed) return no(409, 'never_changes', { current: view(had, true) });
    if ((had?.version ?? 0) !== (b.base_version ?? 0)) return no(409, had ? 'changed_elsewhere' : 'deleted_elsewhere', { current: had ? view(had, true) : null });
    if (k.of && !rows.has(key(fid, { kind: 'scenario', for_season: b.for_season, id: b.of }))) return no(409, 'scenario_missing'); if (!had && mine(fid).filter((r) => r.kind === b.kind && r.for_season === b.for_season).length >= (k.most ?? 1)) return no(409, 'full');
    S.at = Math.max(S.at + 1, clock()); const r = { kind: b.kind, for_season: b.for_season, id: b.id, of: b.of, name: b.name ?? '', data: b.data, version: S.at, first: had?.first ?? new Date(S.at).toISOString() }; rows.set(id, r); return done(r, true);
  }
  function remove(fid, b) {
    if (b.everything) { if (b.confirm !== 'delete everything I saved') return no(400, 'not_confirmed'); const all = [...rows.keys()].filter((k) => k.startsWith(fid + '|')); all.forEach((k) => rows.delete(k)); return [200, { ok: true, status: 'removed', removed: all.length, already: !all.length }]; }
    const id = key(fid, b), had = rows.get(id); if (!had) return [200, { ok: true, status: 'removed', removed: 0, already: true }]; if (had.version !== b.base_version) return no(409, 'changed_elsewhere', { current: view(had, true) });
    rows.delete(id); if (b.kind === 'scenario') for (const k of rows.keys()) if (k.startsWith([fid, 'check', b.for_season, b.id].join('|') + '|')) rows.delete(k); return [200, { ok: true, status: 'removed', removed: 1, already: false }];
  }
  /** -> [status, body], or null for no answer. */
  S.answer = (method, path, query, signIn, body) => {
    const fid = people[signIn]; log.push({ method, path, fid, kind: body?.kind ?? query.kind ?? '', body }); if (S.down) return null; if (!fid) return no(401, 'unauthenticated');
    if (path === '/api/read/saved') {
      if (!S.on) return [200, { ok: true, enabled: false, status: 'not_enabled' }]; const head = { ok: true, enabled: true, status: 'ok', format: 'ups-saved/1', league_id: '74598', franchise_id: fid, season, kinds: Object.keys(KINDS) };
      if (query.id) { const r = rows.get(key(fid, query)); return r ? [200, { ...head, item: view(r, true) }] : no(404, 'not_found'); }
      return [200, { ...head, items: mine(fid).filter((r) => (!query.kind || r.kind === query.kind) && (!query.for_season || r.for_season === query.for_season)).map((r) => view(r, query.data === '1')) }];
    }
    if (!S.on) return no(403, 'not_enabled'); const out = path === '/api/saved/save' ? save(fid, body) : remove(fid, body); if (S.lose > 0) { S.lose--; return null; } return S.tamper ? S.tamper(out) : out;
  };
  /** The same as a door (src/live/connect.js), for tests with no page and no relay. */
  S.door = () => { const give = async (r) => { if (!r) throw new Error('No answer from the league server.'); return new Response(JSON.stringify(r[1]), { status: r[0] }); }; return { read: (f, t) => give(S.answer('GET', '/api/read/saved', f, t)), write: (p, b, t) => give(S.answer('POST', p, {}, t, JSON.parse(JSON.stringify(b)))) }; };
  return S;
}
