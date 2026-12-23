// Accessibility regression (Chromium): axe on every page in all three themes, plus the interactive states (panels, menus, dialogs, toast).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadTools, startServer, stopServer, openPage, runAxe, ROUTES, THEMES, SCENARIOS, BASE } from './harness.mjs';

const tools = loadTools();
const skip = tools ? false : 'Playwright/axe-core not found: set UPS_PLAYWRIGHT_DIR to a node_modules folder that has playwright-core and axe-core';
let browser;
before(async () => { if (!tools) return; await startServer(); browser = await tools.pw.chromium.launch(); });
after(async () => { if (browser) await browser.close(); await stopServer(); });

const fmt = (v) => v.map((x) => `${x.id} (${x.impact}): ${x.nodes.join(' || ')}`).join('\n');
for (const route of ROUTES) for (const theme of THEMES) {
  test(`axe: #/${route} in ${theme}`, { skip }, async () => {
    const p = await openPage(browser, { theme, route });
    try { const v = await runAxe(p.page, tools.axeSource); assert.deepEqual(p.errors, [], 'no page errors'); assert.equal(v.length, 0, fmt(v)); } finally { await p.close(); }
  });
}
for (const sc of SCENARIOS.filter((s) => s !== 'week')) for (const theme of THEMES) {
  test(`axe: Home, scenario "${sc}" in ${theme}`, { skip }, async () => {
    const p = await openPage(browser, { theme, scenario: sc });
    try { const v = await runAxe(p.page, tools.axeSource); assert.equal(v.length, 0, fmt(v)); } finally { await p.close(); }
  });
}
for (const theme of THEMES) {
  test(`axe: static pages /phases/ and /build/ in ${theme}`, { skip }, async () => {
    for (const path of ['phases/', 'build/']) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      await page.addInitScript((t) => localStorage.setItem('ups2.f0.prefs', JSON.stringify({ theme: t })), theme);
      await page.goto(`${BASE}/${path}`);
      const v = await runAxe(page, tools.axeSource); await ctx.close();
      assert.equal(v.length, 0, `${path}\n${fmt(v)}`);
    }
  });
  test(`axe: open states (Alerts panel, More, account, dialogs, search, messages, toast, collapsed card) in ${theme}`, { skip }, async () => {
    for (const scenario of ['week', 'unavailable', 'clear']) {
      const p = await openPage(browser, { theme, scenario });
      try {
        await p.page.click('[data-key="alerts"]'); await p.page.waitForSelector('.upop .upn');
        let v = await runAxe(p.page, tools.axeSource); assert.equal(v.length, 0, `alerts panel ${scenario}\n${fmt(v)}`);
        await p.page.keyboard.press('Escape');
      } finally { await p.close(); }
    }
    const p = await openPage(browser, { theme });
    try {
      const check = async (label, fn) => { await fn(); const v = await runAxe(p.page, tools.axeSource); assert.equal(v.length, 0, `${label}\n${fmt(v)}`); };
      await check('More menu', async () => { await p.page.click('[data-key="more"]'); await p.page.waitForSelector('.upop .umenu'); });
      await p.page.keyboard.press('Escape');
      await check('account menu', async () => { await p.page.click('[data-key="acct"]'); await p.page.waitForSelector('.upop .umenu'); });
      await p.page.keyboard.press('Escape');
      await check('franchise picker', async () => { await p.page.click('.uvab button'); await p.page.waitForSelector('.udlg'); });
      await p.page.keyboard.press('Escape');
      await check('report dialog', async () => { await p.page.click('#ups-report-issue'); await p.page.waitForSelector('#rep-note'); });
      await p.page.keyboard.press('Escape');
      await check('search dialog', async () => { await p.page.click('[data-key="search"]'); await p.page.waitForSelector('#srch-q'); });
      await p.page.keyboard.press('Escape');
      await check('collapsed My snapshot', async () => { await p.page.click('[data-fk="home-snapshot-toggle"]'); });
      await p.page.goto(`${BASE}/#/library`); await p.page.waitForSelector('#lib-feedback');
      await check('toast shown', async () => { await p.page.click('text=Show a toast'); await p.page.waitForSelector('.utoast'); });
      await check('messages dialog', async () => { await p.page.click('#ups-messages'); await p.page.waitForSelector('.udlg'); });
    } finally { await p.close(); }
  });
}

for (const theme of THEMES) test('axe: Front Office detail and cap plan in '+theme, { skip }, async () => {
  const p = await openPage(browser, { route:'front-office', theme });
  try {
    await p.page.locator('.fo-player').first().click();
    let v = await runAxe(p.page, tools.axeSource); assert.equal(v.length,0,fmt(v));
    await p.page.keyboard.press('Escape');
    await p.page.getByRole('button',{name:'Cap Plan',exact:true}).click();
    v = await runAxe(p.page,tools.axeSource); assert.equal(v.length,0,fmt(v));
    for (const tab of ['Contract Actions','Draft Picks','Adjustments & Penalties','Activity & History']) {
      await p.page.getByRole('button',{name:tab,exact:true}).click();
      v = await runAxe(p.page,tools.axeSource); assert.equal(v.length,0,fmt(v));
    }
    assert.deepEqual(p.errors,[]);
  } finally { await p.close(); }
});

for(const theme of THEMES)test('axe: Players sections and profile in '+theme,{skip},async()=>{
  const p=await openPage(browser,{route:'players',theme});
  try{
    await p.page.locator('#players-region .fo-player').first().click();
    let v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
    await p.page.keyboard.press('Escape');
    for(const section of ['Compare','Watchlist','Injuries']){
      await p.page.getByRole('link',{name:section,exact:true}).click();await p.page.waitForFunction(n=>document.querySelector('.kit-tabs [aria-current=page]')?.textContent===n,section);
      v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
    }
    assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
});

for(const theme of THEMES)test('axe: Statistics research and methods in '+theme,{skip},async()=>{
  const p=await openPage(browser,{route:'statistics',theme});
  try{
    for(const section of ['Weekly finishes','Movers','Opportunity','Waiver','Escalation','Value','Consistency','Records','Methods']){
      await p.page.getByRole('button',{name:section,exact:true}).click();
      const v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
    }
    assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
});

for(const theme of THEMES)test('axe: Market private draft, trade and results in '+theme,{skip},async()=>{
  const p=await openPage(browser,{route:'market',theme});
  try{
    await p.page.getByRole('button',{name:'All players',exact:true}).click();
    await p.page.getByRole('button',{name:'Bid',exact:true}).first().click();
    let v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
    await p.page.keyboard.press('Escape');
    for(const section of ['My bids','Trade war room','Results']){
      await p.page.getByRole('link',{name:section,exact:true}).click();await p.page.waitForFunction(n=>document.querySelector('.kit-tabs [aria-current=page]')?.textContent===n,section);
      v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
    }
    assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
});

for(const theme of THEMES)test('axe: Game Day sample lineup and scoreboard in '+theme,{skip},async()=>{
 const p=await openPage(browser,{route:'game-day',theme,scenario:'week'});
 try{
  await p.page.getByRole('button',{name:'Fill Def flex',exact:true}).click();
  let v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  await p.page.keyboard.press('Escape');
  for(const section of ['Lineup','Scoreboard','Playoffs']){
   await p.page.getByRole('navigation',{name:'Game Day sections'}).getByRole('link',{name:section,exact:true}).click();
   await p.page.waitForFunction(name=>document.querySelector('.kit-tabs a[aria-current]')?.textContent===name,section);
   v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  }
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
});

for(const theme of THEMES)test('axe: Rookie Draft preparation, board and mock in '+theme,{skip},async()=>{
 const p=await openPage(browser,{route:'rookie-draft',theme,scenario:'quiet'});
 try{
  for(const section of ['Prospects','My board','Mock draft']){
   await p.page.getByRole('button',{name:section,exact:true}).click();
   const v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  }
  await p.page.getByRole('button',{name:'Practice Round 6',exact:true}).click();
  let v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  for(const section of ['Draft Room','Results','History']){
   await p.page.getByRole('button',{name:section,exact:true}).click();
   v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  }
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
});

for(const theme of THEMES)test('axe: Auctions rehearsal, proxy and results in '+theme,{skip},async()=>{
 const p=await openPage(browser,{route:'auctions',theme,scenario:'quiet'});
 try{
  let v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  await p.page.getByRole('button',{name:'Room',exact:true}).click();
  await p.page.getByRole('button',{name:/^Raise max ·/}).first().click();
  v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  await p.page.keyboard.press('Escape');
  for(const section of ['Results','History']){
   await p.page.getByRole('button',{name:section,exact:true}).click();
   v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  }
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
});

for(const theme of THEMES)test('axe: League standings, brackets, reports and UPS Center in '+theme,{skip},async()=>{
 const p=await openPage(browser,{route:'league',theme,scenario:'quiet'});
 try{
  for(const section of ['Brackets','Scores & Schedule','Franchises','Transactions','History','Reports Library','Calendar']){
   // sections are links with their own address; the views inside a section are buttons
   if(['Brackets','Reports Library'].includes(section))await p.page.getByRole('button',{name:section,exact:true}).click();
   else{await p.page.getByRole('navigation',{name:'League sections'}).getByRole('link',{name:section,exact:true}).click();await p.page.waitForFunction(name=>document.querySelector('.kit-tabs a[aria-current]')?.textContent===name,section);}
   const v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  }
  await p.page.evaluate(()=>location.hash='#/ups-center');
  await p.page.getByRole('button',{name:'Read sample issue',exact:true}).click();
  const v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
});

for(const theme of THEMES)test('axe: Rules & Help, commissioner rehearsal and privacy in '+theme,{skip},async()=>{
 const p=await openPage(browser,{route:'rules-help',theme,scenario:'quiet'});
 try{
  for(const section of ['Proposals and changes','Where did everything go?','Glossary','Rulebook']){
   await p.page.getByRole('button',{name:section,exact:true}).click();
   const v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  }
  await p.page.evaluate(()=>location.hash='#/commissioner');
  await p.page.getByRole('button',{name:'Start commissioner rehearsal'}).click();
  await p.page.getByRole('button',{name:'View sample franchise'}).click();
  let v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  await p.page.keyboard.press('Escape');
  await p.page.evaluate(()=>location.hash='#/settings-privacy');
  await p.page.getByRole('heading',{name:'Access history',exact:true}).waitFor();
  v=await runAxe(p.page,tools.axeSource);assert.equal(v.length,0,fmt(v));
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
});
