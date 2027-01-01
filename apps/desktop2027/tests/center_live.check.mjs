// UPS Center as it is published now: what the private site's server lets through, how an issue it has never seen is read, and what stays on screen when the list can't be had.
// Every answer here is made up. No request leaves this file.
import suite from 'node:test';
import assert from 'node:assert/strict';
import relayModule from '../hosted-live/read_relay.js';
import { signedIn, OWNER, SECOND } from './lib/sign_in_world.mjs';
import { readPublished, checkIssue, nodeText } from '../src/data/center_words.js';
import { createLiveCenter, listOver, centerArticles, centerPicture, crestOf, forgetCenter } from '../src/data/center_now.js';
import { latestIssue, issueTitle } from '../src/components/standings/center_verified.js';
import { issueHref } from '../src/components/standings/center_reader.js';
import { setWhose, whoseChanged } from '../src/core/whose.js';

const SITE = 'https://private.example'; let ENV, HELD;
const row = (id, more = {}) => ({ id, status: 'live', season: 2026, week: 16, title: `UPS Center: Week 16 · Made-up Owner Wins`, kicker: 'The semifinals', dek: 'Made-up Owner is in.', publishedAt: '2026-12-29T15:00:00Z', updatedAt: '2026-12-29T15:00:00Z', path: `articles/${id.slice(0, 4)}/${id}.html`, readMinutes: 7, contentHash: 'aa', sections: [{ id: 'one', title: 'Made-up Owner' }], ...more });
const LIST = () => ({ schema: 1, heroImage: 'images/front.jpg', articles: [row('2026-wk16-ups-center'), row('2026-wk17-preview', { status: 'draft', title: 'SECRET DRAFT' }), row('2026-wk15-ups-center', { week: 15, contentHash: 'bb', publishedAt: '2026-12-24T12:32:00Z', updatedAt: '2026-12-24T12:32:00Z' }), row('2026-odd', { status: 'held' })] });
const PAGE = (body, mast = '') => `<html><body>\n<div class="wire-page"><div class="wire-wrap uc"><header class="wire-hero mast"><div class="wire-eyebrow">The semifinals</div><p class="show">At the desk</p><p class="wire-dek">Dek.</p>${mast}</header>${body}</div></div><script data-wire-runtime>x</script></body></html>`;
const SECTION = (inner, id = 'one', title = 'One') => `<section class="wire-sec" id="${id}" data-title="${title}"><div class="label"><span class="seg">1</span> ${title} <small>&mdash; a note</small></div>${inner}</section>`;
const real = globalThis.fetch; let asked, files;
const begin = () => { asked = []; files = { 'index.json': JSON.stringify(LIST()), 'articles/2026/2026-wk16-ups-center.html': PAGE(SECTION('<p>Words.</p><img src="data:image/jpeg;base64,AAAA" alt="HammerTime logo">')), 'articles/2026/2026-wk17-preview.html': 'SECRET', 'images/front.jpg': 'picture' };
  globalThis.fetch = async (url, init) => { const u = new URL(url); asked.push({ url: u, init }); const f = files[u.pathname.replace('/upsmflproduction/wire/', '')]; return f === undefined ? new Response('', { status: 404 }) : new Response(f, { status: 200 }); }; };
const end = () => { globalThis.fetch = real; setWhose(null); forgetCenter(); };
// set up inside each test, not with hooks: a hook here would also run around every other file's tests when all of them run together
const test = (name, body) => suite(name, async () => {
  if (!ENV) { const made = await signedIn(relayModule, [{ ...OWNER, fid: '0001' }, SECOND], SITE); ENV = made.env; HELD = made.held[0]; }   // not while the file loads: other files' tests may be running then
  begin(); try { await body(); } finally { end(); } });
const call = async (at, headers = {}) => { const r = await relayModule.fetch(new Request(SITE + at, { headers }), ENV); return { status: r.status, why: r.headers.get('x-relay-refused'), text: await r.text() }; };

test('the list names only published issues, and carries no title and no words', async () => {
  const r = await call('/live/center/issues'); assert.equal(r.status, 200);
  const b = JSON.parse(r.text); assert.deepEqual(b.issues.map((i) => i.id), ['2026-wk16-ups-center', '2026-wk15-ups-center']);
  assert.deepEqual(Object.keys(b.issues[0]).sort(), ['contentHash', 'id', 'publishedAt', 'readMinutes', 'season', 'sections', 'updatedAt', 'week']); assert.equal(b.issues[0].sections, 1);
  assert.doesNotMatch(r.text, /SECRET|draft|preview|held|Made-up|semifinals/);
});
test('an issue and the picture need a sign-in, and none is passed on', async () => {
  for (const at of ['/live/center/issue?id=2026-wk16-ups-center', '/live/center/picture']) { const r = await call(at); assert.equal(r.status, 401); assert.equal(asked.length, 0); }
  const r = await call('/live/center/issue?id=2026-wk16-ups-center', HELD); assert.equal(r.status, 200);
  const b = JSON.parse(r.text); assert.match(b.html, /Words\./); assert.doesNotMatch(b.html, /AAAA/); assert.equal(b.entry.dek, 'Made-up Owner is in.');
  assert.match(JSON.parse((await call('/live/center/picture', HELD)).text).picture, /^data:image\/jpeg;base64,/);
  for (const { url, init } of asked) { assert.equal(url.origin, 'https://keithcreelman.github.io'); assert.ok(url.pathname.startsWith('/upsmflproduction/wire/')); assert.equal(url.search, ''); assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.deepEqual(Object.keys(init.headers), ['accept']); }
});
test('a draft, an unknown issue and anything but the listed addresses are refused', async () => {
  for (const id of ['2026-wk17-preview', '2026-odd', '2026-wk99-ups-center']) { const r = await call(`/live/center/issue?id=${id}`, HELD); assert.equal(r.status, 404, id); assert.equal(r.why, 'not_published'); }
  assert.ok(asked.every((a) => a.url.pathname.endsWith('/index.json')), 'a draft’s own page is never asked for');
  for (const at of ['/live/center/issue?id=../x', '/live/center/issue', '/live/center/issue?id=2026-wk16-ups-center&x=1', '/live/center/issues?all=1', '/live/center/picture?name=x', '/live/center/drafts', '/live/center/']) assert.equal((await call(at, HELD)).status, 403, at);
  const r = await relayModule.fetch(new Request(SITE + '/live/center/issues', { method: 'POST', body: '{}' }), ENV); assert.equal(r.status, 405);
});
test('a list that can’t be read or trusted is refused, never passed on', async () => {
  for (const bad of ['<html>', '{}', JSON.stringify({ schema: 2, articles: [] }), JSON.stringify({ schema: 1, articles: [{ id: 'x' }] })]) { files['index.json'] = bad; assert.ok((await call('/live/center/issues')).status >= 500); }
  delete files['index.json']; assert.equal((await call('/live/center/issues')).status, 502);
  const odd = LIST(); odd.articles.push(row('2026-wk14-ups-center', { path: '../../private.html' })); files['index.json'] = JSON.stringify(odd); assert.doesNotMatch((await call('/live/center/issues')).text, /wk14/);
});
test('an issue with something new in it keeps every word, as text and nothing else', () => {
  const page = PAGE(SECTION(`<p>Kept &amp; read &zzz;.</p><marquee>New kind of <em>words</em></marquee><hr><figure role="img" aria-label="Points: Ours 10.5, Theirs 9.1"><i style="width:3px"></i></figure>
    <img src="data:" alt="HammerTime logo"><img src="https://example.invalid/x.png" alt="x"><iframe src="https://example.invalid"></iframe><p onclick="x()">See https://example.invalid/a now</p><script>alert(1)</script>`) + '<div class="new-box">Loose words</div>');
  const a = readPublished(page, row('2026-wk16-ups-center'), { crest: crestOf }); checkIssue(a);
  const text = a.sections[0].body.map(nodeText).join(' | ');
  for (const w of ['Kept & read', 'New kind of words', 'Points: Ours 10.5, Theirs 9.1', 'See (link) now', 'Loose words']) assert.ok(text.includes(w), w);
  assert.ok(JSON.stringify(a).includes('["crest","0005"]')); assert.doesNotMatch(JSON.stringify(a), /alert|example\.invalid|onclick/); assert.equal(a.left.pictures, 1);
  assert.equal(a.headline, 'Made-up Owner Wins'); assert.equal(a.sections[0].title, 'One'); assert.equal(a.sections[0].note, 'a note');
  assert.throws(() => readPublished('<html>nothing</html>', row('2026-wk16-ups-center')));
  assert.throws(() => readPublished(PAGE(SECTION('<p>write to someone@example.com</p>')), row('2026-wk16-ups-center')), 'an email address is never shown');
});

const BUILT = { snapshotDate: '2026-12-24', issues: [{ id: '2026-wk15-ups-center', kind: 'weekly', week: 15, playoffPreviewWeek: null, franchiseId: null, publishedOn: '2026-12-24', updatedOn: null, readMinutes: 27, sections: ['Four Champions. One Crown.'], sectionsWithheld: 2 }] };
const world = ({ who = '0001', kept = null } = {}) => {
  const w = { who, down: false, clock: Date.parse('2026-12-29T16:00:00Z'), kept, news: 0, issues: 0 }; setWhose(() => w.who);
  const send = async (at) => { if (w.down) return null; const r = await call('/live' + at, HELD.cookie && !/issues/.test(at) ? HELD : {}); return r.status === 200 ? JSON.parse(r.text) : r.status < 500 ? { ok: false } : null; };
  w.live = createLiveCenter({ built: BUILT, now: () => w.clock, onNew: () => { w.news++; }, keep: { get: () => w.kept, set: (v) => { w.kept = structuredClone(v); } }, ask: { list: () => send('/center/issues'), issue: (id) => { w.issues++; return send('/center/issue?id=' + id); }, picture: () => send('/center/picture') } });
  w.now = () => w.live.on({ center: BUILT }).center; return w;
};
test('a new issue shows with no new build, and the build’s own copy is not asked for again', async () => {
  const w = world(); assert.equal(latestIssue(w.now()).week, 15); await w.live.ask();
  const c = w.now(), i = latestIssue(c); assert.equal(i.week, 16); assert.equal(i.publishedOn, '2026-12-29'); assert.equal(c.feed, 'live'); assert.deepEqual(c.issues[1].sections, ['Four Champions. One Crown.']);
  assert.equal(w.issues, 1); assert.equal(centerArticles().issues[0].headline, 'Made-up Owner Wins'); assert.match(centerPicture(), /^data:image/); assert.ok(w.news >= 2);
  const n = asked.length; await w.live.ask(); assert.equal(asked.length, n, 'not asked again within ten minutes'); w.clock += 11 * 60000; await w.live.ask(); assert.equal(asked.length, n + 1); assert.equal(w.issues, 1);
});
test('signed out, the list is there and no issue’s words are', async () => {
  const w = world({ who: '' }); await w.live.ask(); assert.equal(latestIssue(w.now()).week, 16); assert.equal(w.issues, 0); assert.equal(centerArticles(), null); assert.equal(centerPicture(), null); assert.equal(w.kept, null);
  w.who = '0001'; whoseChanged(); await w.live.ask(); assert.equal(w.issues, 1); assert.ok(centerArticles()); w.who = ''; whoseChanged(); assert.equal(centerArticles(), null, 'gone as soon as they sign out');
});
test('when the feed is down the last list stays, and says how old it is', async () => {
  const w = world(); await w.live.ask(); const at = w.now().readAt; w.down = true; w.clock += 11 * 60000; await w.live.ask(); let c = w.now();
  assert.equal(c.feed, 'kept'); assert.equal(c.readAt, at); assert.equal(latestIssue(c).week, 16);
  forgetCenter(); const later = world({ kept: w.kept, who: '' }); later.down = true; await later.live.ask(); assert.equal(later.now().feed, 'built'); later.news = 0; later.who = '0001'; whoseChanged(); await later.live.ask(); assert.ok(later.news, 'the pages are told when a kept list is put back'); c = later.now(); assert.equal(c.feed, 'kept'); assert.equal(c.readAt, at); assert.equal(latestIssue(c).week, 16); assert.equal(centerArticles().issues[0].headline, 'Made-up Owner Wins');
  forgetCenter(); const first = world(); first.down = true; await first.live.ask(); c = first.now(); assert.equal(c.feed, 'built'); assert.equal(latestIssue(c).week, 15); first.down = false; first.clock += 11 * 60000; await first.live.ask(); assert.equal(first.now().feed, 'live');
});
test('an issue taken back or changed is followed, and a kept copy that was altered is not trusted', async () => {
  const w = world(); await w.live.ask(); const l = LIST(); l.articles[0].contentHash = 'cc'; files['index.json'] = JSON.stringify(l); w.clock += 11 * 60000; await w.live.ask(); assert.equal(w.issues, 2, 'read again after a correction');
  l.articles[0].status = 'draft'; files['index.json'] = JSON.stringify(l); w.clock += 11 * 60000; await w.live.ask(); assert.equal(latestIssue(w.now()).week, 15);
  forgetCenter(); const bad = world({ kept: { readAt: 1, list: 'x', read: [['2026-wk16-ups-center', 'aa', { id: 'x' }]] } }); bad.down = true; await bad.live.ask(); assert.equal(bad.now().feed, 'built');
});
test('a feature published between issues leads until the next issue, at its own address', () => {
  const at = (id, day, more) => ({ id, season: 2026, publishedAt: day + 'T15:00:00Z', updatedAt: day + 'T15:00:00Z', readMinutes: 5, sections: 3, ...more });
  const c = listOver(BUILT, [at('2026-wk16-ups-center', '2026-12-29', { week: 16 }), at('2026-wk17-title-preview', '2026-12-31', { week: 17 })], Date.parse('2026-12-31T16:00:00Z'));
  const i = latestIssue(c); assert.equal(i.kind, 'feature'); assert.equal(issueHref(i), '#/ups-center/2026-wk17-title-preview'); assert.equal(issueTitle(i), 'UPS Center feature');
  assert.equal(latestIssue(listOver(BUILT, [at('2026-wk17-ups-center', '2027-01-05', { week: 17 }), at('2026-wk17-title-preview', '2026-12-31', { week: 17 })], Date.parse('2027-01-05T16:00:00Z'))).kind, 'weekly');
  assert.equal(listOver(BUILT, [at('2026-wk17-title-preview', '2026-12-31')], 0), null, 'a list with no weekly issue is not believed');
});
