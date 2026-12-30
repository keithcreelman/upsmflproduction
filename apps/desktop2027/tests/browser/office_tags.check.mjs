// Tags on the decisions page and the dates page in a real browser: plan one, change it, take it out, with sending off; the league's list of tags, with no trace of a plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, runAxe } from './harness.mjs';
import { fileURLToPath } from 'node:url';
import { createLocalPreview } from '../../scripts/preview_standings.mjs';
import { readPinnedProjection } from '../../scripts/lib/hosted_snapshot.mjs';
const tools = loadTools(), APP = fileURLToPath(new URL('../../', import.meta.url));

test('tags: a private plan, one for each side, a tracker with no trace of it, and nothing sent', { skip: !tools, timeout: 110000 }, async () => {
  const server = createLocalPreview(readPinnedProjection(APP), { reviewZip: null }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, errors = [], sent = []; let browser;
  try {
    browser = await tools.pw.chromium.launch();
    for (const [width, theme] of [[1440, 'light'], [1024, 'dark'], [375, 'light'], [320, 'dark']]) {
      const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(e.message)); page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
      await page.addInitScript((t) => { localStorage.setItem('ups2.f0.viewingAs', '"0008"'); localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t })); }, theme); await page.goto(`${base}/`); await page.waitForFunction(() => window.__upsReady);
      // The size rule only: an element fails it when a floating bar happens to cover part of it. It is let off only while a bar really covers it, and then
      // it must be whole, uncovered and tall enough once it is scrolled to. Anything else that is too small fails here.
      const smallOnly = async (at, width) => { await page.evaluate(tools.axeSource); const { bad, covered } = await page.evaluate(async () => {
        const found = (await window.axe.run(document, { runOnly: ['target-size'] })).violations.flatMap((v) => v.nodes.map((n) => document.querySelector(n.target[0]))), was = scrollY;
        const over = (el) => { const r = el.getBoundingClientRect(); return [...document.querySelectorAll('.fo-bar,.fo-bottom,.fo-say')].some((b) => { const q = b.getBoundingClientRect(); return !b.contains(el) && ['sticky', 'fixed'].includes(getComputedStyle(b).position) && q.width && q.height && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top; }); };
        const name = (el) => (el.getAttribute('aria-label') ?? el.textContent).trim(), bad = found.filter((el) => !over(el)).map(name), covered = found.filter(over).map((el) => {
          el.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = el.getBoundingClientRect(), hit = [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]].every(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e === el || el.contains(e) || e.contains(el)); });
          return { name: name(el), whole: hit && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && !over(el), high: Math.round(r.height) }; });
        scrollTo({ top: was, behavior: 'instant' }); return { bad, covered }; }); assert.deepEqual(bad, [], `too small: ${at} at ${width}`); return covered; };
      const to = async (at) => { await page.evaluate((r) => { location.hash = `#/front-office/${r}`; }, at); await page.locator('.fo-body').waitFor(); await page.waitForTimeout(150); }, main = page.locator('.fo-body'), fits = async (at) => { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${at} at ${width}`); const covered = await smallOnly(at, width); assert.deepEqual((await runAxe(page, tools.axeSource)).filter((v) => v.id !== 'target-size'), [], `${at} at ${width}, ${theme}`); for (const c of covered) assert.deepEqual([c.whole, c.high >= (width < 700 ? 44 : 24)], [true, true], `${c.name}: ${at} at ${width}`); };
      // on a phone: the date and the time left on one line, the decision under them, no column name repeated, and nothing left out
      const guideFits = async (width) => { const rows = await main.locator('.fo-guide .fo-t tbody tr').evaluateAll((trs) => trs.map((tr) => { const [state, when, what, left] = tr.children, box = (e) => e.getBoundingClientRect(), a = box(when.querySelector('.gd-block')), b = box(left.firstElementChild ?? left), c = box(what);
        return { labels: [...tr.children].map((e) => getComputedStyle(e, '::before').content).filter((x) => !['none', 'normal'].includes(x)), line: Math.abs(a.top - b.top) < 6 && a.right <= b.left, under: c.top >= Math.max(a.bottom, b.bottom) - 1, shown: [state.firstElementChild, ...when.querySelectorAll('.gd-block,.fo-tag,[class*=tag],[class*=chip]'), ...what.querySelectorAll('strong,small'), left, ...tr.querySelectorAll('a')].filter(Boolean).every((e) => box(e).width > 0 && box(e).height > 0) }; }));
        assert.equal(rows.length, 9); for (const [i, r] of rows.entries()) { assert.ok(r.shown, `row ${i} at ${width}`); if (width < 700) assert.deepEqual([r.labels, r.line, r.under], [[], true, true], `row ${i} at ${width}`); } };
      const PLAN = 'decisions-and-cap-plan', row = (name) => main.locator('.dc-row').filter({ hasText: name }), open = async (name) => { await row(name).locator('[data-fk$="-tag"]').first().click(); return main.locator('.dc-row.is-open'); };
      // the plan stands beside the page, or on a phone behind the line along the bottom
      const plan = async (read) => { const wide = width >= 1024; if (!wide) await page.locator('.fo-bottom').click(); const box = wide ? main.locator('.fo-mine') : page.locator('.fo-sheet'); await box.waitFor(); const got = await read(box); if (!wide) await page.keyboard.press('Escape'); return got; }, planText = () => plan((box) => box.innerText());
      await to(`${PLAN}/tags`); const room = await main.locator('.dc-note').first().innerText(); assert.match(room, /2027: one tag for offense \(12 players could use it\), one tag for defense, a kicker or a punter \(6 players could use it\)\. Prices are estimates\./, 'who can be tagged and how many are allowed'); assert.doesNotMatch(await main.innerText(), /[Aa]waiting review|[Ll]ocking opens/, 'no place for a ruling nobody waits on');
      // a tag can be planned long before it can be made, and why it can't be made yet is said
      const murray = await open('Kyler Murray'); assert.ok(await murray.locator('[data-fk$="-tag-go"]').isDisabled(), 'tags aren’t turned on'); assert.match(await murray.innerText(), /The 2027 offseason opens Fri Jan 8, 8:00 PM ET\./); assert.match(await murray.innerText(), /Offense tag, 2027: 1 of 1 \(now 0\)/); await fits('an open tag choice');
      await murray.locator('[data-fk$="-tag-plan"]').click(); assert.match(await planText(), /Planned, waiting for its window[\s\S]*Kyler Murray/);
      // one tag for each side: a second on the same side is refused by the plan's own limit, and said
      const lamb = await open('CeeDee Lamb'); await lamb.locator('[data-fk$="-tag-plan"]').click(); assert.match(await planText(), /This can’t stand as it is\s*This plan uses 2 offense tags\. A team gets one\./);
      await plan((box) => box.getByRole('button', { name: /^Remove from plan: .*Kyler Murray/ }).click()); assert.doesNotMatch(await planText(), /Kyler Murray/);
      assert.match(await planText(), /CeeDee Lamb\s*Tag, estimate \$71,000/); await fits('tags'); await page.reload(); await page.waitForFunction(() => window.__upsReady); await to(`${PLAN}/tags`); assert.match(await planText(), /CeeDee Lamb/, 'kept in this browser');
      await to(`${PLAN}/dates`); assert.match(await main.innerText(), /Offense: CeeDee Lamb planned/); await guideFits(width); await fits('dates');
      // the league's own list of tags: every team, with no trace of what this owner plans
      await to('contract-actions/tags/league').catch(() => {}); await page.waitForFunction(() => location.hash.startsWith('#/players/contracts/tags')); const body = page.locator('main'); await body.locator('#fo-tt-team').waitFor(); assert.doesNotMatch(await body.innerText(), /[Pp]lanned|undefined|NaN/); assert.match(await body.innerText(), /217 players/); await fits('league tags');
      await page.locator('#fo-tt-team').selectOption('0008'); await page.locator('#fo-tt-side').focus(); await page.locator('#fo-tt-side').selectOption('offense'); assert.doesNotMatch(await body.innerText(), /217 players/); assert.ok(await page.evaluate(() => document.activeElement?.id === 'fo-tt-side'), 'the filter keeps the focus');
      await page.locator('#fo-tt-team').selectOption(''); await page.locator('#fo-tt-side').selectOption(''); await page.locator('#fo-tt-season').selectOption('2023'); assert.match(await body.innerText(), /Tyreek Hill[\s\S]*\$51,000/); await page.locator('#fo-tt-season').selectOption('2020'); assert.match(await body.innerText(), /Tags in 2020[\s\S]*Austin Ekeler[\s\S]*\$42,000[\s\S]*tag requests and MFL’s auction results/);
      // until the league sets the prices, every total that rests on one says it is an estimate
      const TOTALS = /Tag prices are estimates until the league sets them for 2027, so these totals are too\./; await to(PLAN); assert.match(await planText(), TOTALS); await fits('the plan with a tag'); await to(`${PLAN}/compare`); assert.match(await main.innerText(), TOTALS); assert.match(await main.innerText(), /Tag, estimate \$71,000/); await fits('compare');
      if (width >= 1024) { assert.match(await page.locator('.fo-bar').innerText(), /with your plan, tag estimated/, 'said without opening the breakdown'); await page.locator('[data-fk="fo-more"]').click(); { const cap = await page.locator('#fo-cap').textContent(); assert.match(cap, /2027 cap, already committed/); assert.doesNotMatch(cap, /CeeDee Lamb|71,000/, 'what is committed never counts a plan'); } await page.locator('[data-fk="fo-more"]').click(); } else { await to(PLAN); assert.match(await page.locator('.fo-bottom').innerText(), /tag estimated/); }
      await to(PLAN); await plan((box) => box.getByRole('button', { name: /^Remove from plan: .*CeeDee Lamb/ }).click()); assert.match(await planText(), /No planned moves/); await page.close();
    }
    assert.deepEqual([errors, sent], [[], []]);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
});
