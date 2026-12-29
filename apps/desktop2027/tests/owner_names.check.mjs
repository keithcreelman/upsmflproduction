// Owners' names: held by the site's own server alone, given to a signed-in league member and nobody else, put on the right seasons in memory, and gone with the
// sign-in. Every name written here is made up; the real ones are read from the ownership register while the test runs and never printed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP, srcFiles, read as fileText } from './lib/files.mjs';
import { onPage, read } from './lib/planner_page.mjs';
import { signedIn, OWNER, SECOND } from './lib/sign_in_world.mjs';
import { relayFile, RELAY_SOURCE, SIGN_IN_SOURCE, NAMES_OWNERS } from '../scripts/lib/hosted_snapshot.mjs';
import { readOwnerNames as built, ownerNamesFrom, ownerMarks, filesNaming, withOwnerNames as intoServer } from '../scripts/lib/owner_names_snapshot.mjs';
import { readLeagueHistorySources, leagueHistoryFrom } from '../scripts/lib/league_history_snapshot.mjs';
import { NICKNAMES } from '../scripts/lib/owner_names.mjs';
import { createConnect, relayAddress } from '../src/live/connect.js';
import { PAST_SEASONS } from '../src/data/past_seasons.js';
import { readOwnerNames, useOwnerNames, askOwnerNames, forgetOwnerNames, withOwnerNames , ownerNameThen } from '../src/data/owner_names.js';
import { pastSeasons } from '../src/components/league/preview.js';
import { searchPeople } from '../src/components/league/past_names.js';
import { franchiseOwners, champions } from '../src/components/league/history_model.js';
import { hasNames } from '../src/components/league/people.js';
import { findAll } from '../src/components/header/site_search.js';
import { FranchiseProfile } from '../src/components/league/franchise.js';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { LeagueHistory } from '../src/components/league/history.js';

const SITE = 'https://private.example', AT = '/live/league/owner-names', source = relayFile(...[RELAY_SOURCE, SIGN_IN_SOURCE].map((p) => fs.readFileSync(path.join(APP, p), 'utf8')));
// "Made Upone", "Made Uptwo" and so on: one made-up person for each owner number, with the seasons this copy really gives that number
const seasonsOf = (id) => PAST_SEASONS.seasons.flatMap((s) => s.rows.filter((r) => r.owner === id).map((r) => [s.season, r.id]));
const letters = (i) => String.fromCharCode(97 + Math.floor(i / 26)) + String.fromCharCode(97 + (i % 26)), NAME = (i) => `Made Person${letters(i)}`;
const MADE_UP = () => ({ version: 1, through: PAST_SEASONS.through, season: PAST_SEASONS.season, owners: PAST_SEASONS.owners.map((o, i) => ({ id: o.id, name: NAME(i), search: [NAME(i), `Legal Name${letters(i)}`], seasons: seasonsOf(o.id) })) });
const ok = (body = MADE_UP()) => ({ status: 200, body });

test('the server gives the names to any signed-in league member, whole and never stored, and asks nobody else', async () => {
  const text = JSON.stringify(MADE_UP()), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ups-names-')), load = async (name, t) => { const f = path.join(dir, name); fs.writeFileSync(f, t); return (await import(pathToFileURL(f).href)).default; };
  let bare, server; try { bare = await load('without.mjs', source); server = await load('with.mjs', intoServer(source, { names: MADE_UP() })); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const { env, held: [ONE, TWO] } = await signedIn(server, [OWNER, SECOND], SITE), real = globalThis.fetch, asked = []; globalThis.fetch = async (u) => { asked.push(u); throw Error('nobody should be asked'); };
  const call = (init = {}, at = AT, on = server) => on.fetch(new Request(SITE + at, init), env), no = async (r, status, why) => { const said = await r.text(); assert.equal(r.status, status, why); assert.deepEqual(JSON.parse(said), { ok: false, relay: why }); assert.match(r.headers.get('cache-control'), /no-store/); };
  try {
    for (const who of [ONE, TWO]) { const r = await call({ headers: who }); assert.equal(r.status, 200); assert.equal(await r.text(), text); assert.equal(r.headers.get('cache-control'), 'private, no-store'); assert.equal(r.headers.get('etag'), null); }
    // got past the outer door, but not signed in to the league; half a sign-in; somebody else's
    await no(await call(), 401, 'signed_out'); await no(await call({ headers: { cookie: ONE.cookie } }), 401, 'signed_out'); await no(await call({ headers: { 'x-ups-viewer': ONE['x-ups-viewer'] } }), 401, 'signed_out');
    await no(await call({ headers: { 'x-ups-viewer': 'made-up', cookie: 'x=1' } }), 401, 'signed_out'); await no(await call({ headers: { cookie: TWO.cookie, 'x-ups-viewer': ONE['x-ups-viewer'] } }), 401, 'signed_out');
    await no(await call({ headers: { 'cf-access-jwt-assertion': 'made-up', 'cf-access-authenticated-user-email': 'x@example.com' } }), 401, 'signed_out');
    for (const method of ['POST', 'PUT', 'DELETE', 'HEAD']) assert.equal((await call({ method, headers: ONE })).status, 405, method);
    await no(await call({ headers: ONE }, `${AT}?L=74598`), 403, 'field_not_allowed'); await no(await call({ headers: ONE }, `${AT}/`), 403, 'not_offered'); await no(await call({ headers: { ...ONE, 'sec-fetch-site': 'cross-site' } }), 403, 'other_site');
    await no(await call({ headers: ONE }, AT, bare), 404, 'not_in_this_build'); await no(await call({}, AT, bare), 401, 'signed_out');
    const down = { ...env, SIGN_IN_DB: { prepare() { throw Error('down'); } } }, r = await server.fetch(new Request(SITE + AT, { headers: ONE }), down); assert.equal(r.status, 503, 'a sign-in that can’t be looked up is not a yes');
    assert.equal(asked.length, 0);
  } finally { globalThis.fetch = real; }
});
test('the public copy holds no names: the constant is empty, and the page asks with the sign-in and no fields', async () => {
  assert.match(fs.readFileSync(path.join(APP, RELAY_SOURCE), 'utf8'), /^const OWNER_NAMES = null;$/m); assert.throws(() => intoServer('no place', { names: {} }), /no place/);
  assert.deepEqual(relayAddress(`${SITE}/league/owner-names?L=74598&MFL_USER_ID=abc`, SITE), { path: AT, viewer: 'abc' });
  let seen; await createConnect({ server: SITE, ask: async (at, init) => { seen = [at, init]; return { status: 200 }; } })(`${SITE}/league/owner-names?MFL_USER_ID=abc`); assert.equal(seen[0], AT); assert.equal(seen[1].headers['X-UPS-Viewer'], 'abc'); assert.equal(seen[1].cache, 'no-store');
});
test('the names the build gives the server fit this copy’s seasons, one person each, with the league’s own way of naming two owners who share a surname', () => {
  const raw = readLeagueHistorySources(APP), { names, marks } = built(APP), alias = raw.register.owner_aliases, person = (n) => alias[n] ?? n, at = (y, id) => raw.register.rows.find((r) => r.season === y && r.franchise_id === id).owner;
  assert.equal(readOwnerNames(ok(JSON.parse(JSON.stringify(names)))).size, PAST_SEASONS.owners.length);
  const today = (id) => names.owners.find((o) => o.id === PAST_SEASONS.owners.find((p) => p.now === id).id), hammer = today('0005'), other = today('0007'), surname = person(at(2026, '0007')).split(' ').at(-1);
  assert.equal(hammer.name, 'Hammer'); assert.equal(other.name, surname); assert.ok(hammer.search.includes(person(at(2026, '0005'))) && other.search.includes(person(at(2026, '0007'))), 'the full names still find them');
  assert.deepEqual(names.owners.filter((o) => !o.name.includes(' ')).map((o) => o.name).sort(), ['Hammer', surname].sort(), 'nobody else is shortened');
  for (const o of names.owners) for (const [y, id] of o.seasons) assert.ok(o.search.map(person).includes(person(at(y, id))) || o.id.startsWith('j'), 'that season’s own owner');
  const won = PAST_SEASONS.seasons.find((s) => s.season === 2010).rows.find((r) => r.finish === 1); assert.equal(won.id, '0008'); assert.notEqual(won.owner, PAST_SEASONS.owners.find((o) => o.now === '0008').id, '2010 belongs to that year’s owner');
  assert.ok(names.owners.find((o) => o.id === won.owner).search.includes(at(2010, '0008'))); assert.ok(names.owners.find((o) => o.id.startsWith('j')).search.length >= 2, 'either of the pair finds the pair');
  // a nickname whose owner isn't in the register, or two people with one name, stops the build
  const history = leagueHistoryFrom(raw, 2026), lost = structuredClone(raw.register); lost.rows = lost.rows.filter((r) => r.franchise_id !== '0005'); assert.throws(() => ownerNamesFrom(lost, { ...history, owners: [], seasons: [] }), /nickname/);
  assert.throws(() => ownerNamesFrom(raw.register, { ...history, owners: history.owners.map((o) => ({ ...o, name: 'Same Name' })) }), /two owners/); assert.equal(NICKNAMES.length, 2); assert.ok(marks.length >= 26);
});
test('no file a page can load holds an owner’s full name, however it is written, and the build says which file does', () => {
  const marks = ownerMarks(readLeagueHistorySources(APP).register), files = ['.js', '.css', '.html', '.json'].flatMap(srcFiles).map((f) => [f, Buffer.from(fileText(f))]); assert.ok(files.length > 100); assert.deepEqual(filesNaming(files, marks), []);
  assert.deepEqual(NAMES_OWNERS, ['js/data/center_articles.js'], 'the published issues, which are public; anything else is refused');
  const some = ownerMarks({ rows: [{ owner: 'Pat Example' }, { owner: 'Sam Other, Kim Third' }], owner_aliases: { 'Patrick Example': 'Pat Example' } }); assert.deepEqual(some.sort(), ['kim third', 'pat example', 'patrick example', 'sam other']);
  for (const t of ['by Pat Example.', 'PAT  EXAMPLE', '"Pat\\u0020Example"', 'Pat&nbsp;Example', 'pat_example', 'Kim Third']) assert.deepEqual(filesNaming([['a.js', Buffer.from(t)]], some), ['a.js'], t);
  for (const t of ['Pat’s example', 'Spat examples', 'Pat']) assert.deepEqual(filesNaming([['a.js', Buffer.from(t)]], some), [], t);
});
test('an answer that isn’t whole, or puts a person on a season they didn’t have, gives no names at all', () => {
  assert.equal(readOwnerNames(ok()).size, PAST_SEASONS.owners.length);
  const bad = (change) => { const b = MADE_UP(); change(b); return readOwnerNames(ok(b)); };
  for (const [why, change] of Object.entries({ 'one missing': (b) => b.owners.pop(), 'no name': (b) => { b.owners[3].name = ''; }, 'one twice': (b) => { b.owners[1] = b.owners[0]; }, 'an unknown owner': (b) => { b.owners[0].id = 'o99'; }, 'a season moved': (b) => { b.owners[0].seasons[0][1] = '0099'; }, 'a season left out': (b) => b.owners[0].seasons.pop(), 'two people one name': (b) => { b.owners[1].name = b.owners[0].name; }, markup: (b) => { b.owners[0].name = '<b>x</b>'; }, 'another year': (b) => { b.through = 2024; }, 'another version': (b) => { b.version = 2; }, 'no list': (b) => { b.owners = null; } })) assert.equal(bad(change), null, why);
  for (const r of [null, undefined, {}, { status: 401, body: MADE_UP() }, { status: 503, body: null }, { status: 200, body: null }, { status: 200, body: 'x' }]) assert.equal(readOwnerNames(r), null);
});
test('names are on the pages only while a league member is signed in: put on in memory, dropped at sign-out, and a late answer is thrown away', async () => {
  let give, told = 0, calls = 0; const snapshot = { season: 2026, rosters: { rows: [] }, playerScores: { throughWeek: 14, rows: [] }, throughWeek: 14, contracts: { snapshotDate: '2026-12-20', rows: [] } };
  try {
    assert.equal(pastSeasons(), PAST_SEASONS, 'before anything is asked, exactly what the file holds'); assert.deepEqual(searchPeople(NAME(3)), []);
    useOwnerNames(() => { calls++; return new Promise((r) => { give = r; }); }, () => { told++; }); const first = askOwnerNames(); askOwnerNames(); assert.equal(calls, 1, 'one question at a time'); give(ok()); await first;
    assert.equal(told, 1); const now = pastSeasons(); assert.ok(hasNames(now)); assert.equal(pastSeasons(), now, 'the same object, so what pages work out once is kept'); assert.ok(!hasNames(PAST_SEASONS), 'the file’s own copy is never written on'); await askOwnerNames(); assert.equal(calls, 1);
    assert.equal(champions(now).at(-1).season, 2010); assert.equal(champions(now).at(-1).owner.name, NAME(PAST_SEASONS.owners.findIndex((o) => o.id === PAST_SEASONS.seasons[0].rows.find((r) => r.finish === 1).owner)));
    onPage(() => { document.documentElement = { classList: { contains: () => false }, dataset: {} }; assert.ok(read(LeagueHistory({ history: now, view: 'Champions', me: '0008', state: {}, set() {}, next: 'In progress' })).includes('Made Person')); });
    assert.equal(ownerNameThen(2010, '0008'), champions(now).at(-1).owner.name, 'the season’s own owner, never today’s'); assert.equal(ownerNameThen(1999, '0008'), null);
    assert.equal(findAll(NAME(3), { snapshot, index: { players: [], byId: new Map() }, pages: [], me: '0008' })[0].key, 'owners');
    assert.equal(forgetOwnerNames(), true); assert.equal(ownerNameThen(2010, '0008'), null); assert.equal(pastSeasons(), PAST_SEASONS); assert.deepEqual(searchPeople(NAME(3)), []); assert.equal(forgetOwnerNames(), false);
    const late = askOwnerNames(); forgetOwnerNames(); give(ok()); await late; assert.equal(pastSeasons(), PAST_SEASONS, 'an answer to a sign-in that ended'); assert.equal(told, 1);
    // no answer is asked for again; a copy without names isn't
    let a = askOwnerNames(); give({ status: 503, body: null }); await a; const before = calls; a = askOwnerNames(); assert.equal(calls, before + 1); give({ status: 404, body: null }); await a; await askOwnerNames(); assert.equal(calls, before + 1); assert.equal(pastSeasons(), PAST_SEASONS);
  } finally { useOwnerNames(null); }
});
test('Search finds an owner by a shown name, another recorded name or one word of it, and says which team and which seasons', () => {
  const names = readOwnerNames(ok()), history = { ...PAST_SEASONS, owners: PAST_SEASONS.owners.map((o) => ({ ...o, ...names.get(o.id) })) }, find = (q) => searchPeople(q, history);
  PAST_SEASONS.owners.forEach((o, i) => { for (const q of [NAME(i), `Legal Name${letters(i)}`, `Name${letters(i)}`.toUpperCase()]) { const [x] = find(q); assert.equal(x.title, NAME(i), q); assert.equal(x.exact, true); assert.match(x.note, o.now ? /^Owner of .* since \d{4}$/ : o.joint ? /^Joint owners, / : /^Former owner, \d{4}/); assert.match(x.href, o.joint ? /season-archive\/2018$/ : new RegExp(`owner-careers/${o.id}$`)); } });
  assert.equal(find('perso').length, PAST_SEASONS.owners.length); assert.equal(find('perso')[0].exact, false); assert.deepEqual(find('er'), [], 'two letters inside a name are not a match'); assert.deepEqual(find('nobody'), []);
  // the runs a franchise page lists: each season under the owner who had it
  for (const f of franchiseOwners(history)) for (const r of f.runs) for (let y = r.from; y <= r.to; y++) assert.equal(PAST_SEASONS.seasons.find((s) => s.season === y).rows.find((x) => x.id === f.id).owner, r.owner);
});
test('a franchise’s page lists everyone who has owned it, each under their own seasons and team names; without names it is as it was', () => {
  const S = readPinnedProjection(APP), names = readOwnerNames(ok()), history = { ...PAST_SEASONS, owners: PAST_SEASONS.owners.map((o) => ({ ...o, ...names.get(o.id) })) };
  const draw = (id, view, h) => onPage(() => { document.documentElement = { classList: { contains: () => false }, dataset: {} }; return read(FranchiseProfile(S, id, view, () => {}, { history: h })); });
  for (const f of franchiseOwners(history)) {
    const text = draw(f.id, 'History', history), part = text.slice(text.indexOf('Who has owned this franchise'), text.indexOf('Titles and records stay')); assert.ok(part.length > 40, f.id);
    for (const r of f.runs) assert.ok(part.includes(history.owners.find((o) => o.id === r.owner).name) && part.includes(String(r.from)), `${f.id} ${r.from}`); assert.equal(part.split('present').length, 2, 'one owner today');
    assert.match(draw(f.id, 'Overview', history), /owner Made Person\w+ since \d{4}/); assert.doesNotMatch(draw(f.id, 'History', PAST_SEASONS), /Who has owned|Made Person/);
  }
});
