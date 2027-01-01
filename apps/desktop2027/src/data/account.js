// Keeps an owner's plans, scenarios, watch list, columns and settings on their own account as well as in this browser.
// The browser's copy is always the one being worked on, so with the account off or out of reach everything works as it does without one.
//
// For each thing it remembers the version it last agreed on with the account and a mark of what was in it then. That is enough to tell who changed it:
//   only here       it is saved            only there    the newer one is brought in, and that is said
//   both            nothing is replaced; the owner sees both and chooses            deleted there   the owner is asked before it goes here too
// A thing that is merely missing here is never taken for a deletion (storage can be cleared or damaged). Only a deletion someone made here is passed on.
// Only the signed-in owner's own team is kept. Plans they make while looking at another team stay in this browser.
import { planBook, untouched, newId, firstOf, unusedName, MOST_PLANS, MOST_SCENARIOS } from './plans.js';
import { ownPlace, personal } from '../core/whose.js';
import { forServer, fromServer } from './alert_choices.js';

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v), PART = { plan: 'list', scenario: 'saved', check: 'checks' }, KIND_OF = { list: 'plan', saved: 'scenario', checks: 'check' };
const COLUMNS = ['roster', 'league'].flatMap((k) => [`office.columns.${k}`, `office.layout.${k}`, `office.set.${k}`, `office.sets.${k}`, `office.sets.${k}.moved`]).concat('office.compact.roster', 'office.form.amount', 'office.form.figures', 'office.form.small', 'office.matchups', 'office.next.depth', 'office.roster.closed', 'players.views', 'players.presets', 'players.columns', 'players.leaders'), SETTINGS = ['prefs', 'home', 'gameday.remaining', 'player.tablePhotos'];
/** The views an owner named on two other pages, each a list of its own. Trades and bids being put together, and mock drafts, stay in the browser they were made in. */
const VIEWS_AT = Object.freeze({ views: 'statsViews', market: 'market.views' });
export const NAMES = Object.freeze({ plan: 'Plan', scenario: 'Saved version', check: 'Check', watchlist: 'Watchlist', columns: 'Columns and saved views', settings: 'Settings', alerts: 'Alert choices' });
const inOrder = (v) => (Array.isArray(v) ? v.map(inOrder) : isObject(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, inOrder(v[k])])) : v);
/** A short mark of some contents, the same whatever order its fields are in. */
export function markOf(name, data) {
  const t = JSON.stringify([name ?? '', inOrder(data)]); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${t.length.toString(36)}.${(b >>> 0).toString(36)}.${(a >>> 0).toString(36)}`;
}
const marks = new WeakMap(), markFor = (x, name, data) => { let m = marks.get(x); if (!m || m.name !== name) { m = { name, mark: markOf(name, data()) }; marks.set(x, m); } return m.mark; };
export const keyOf = (i) => (PART[i.kind] ? [i.kind, i.for_season, ...(i.of ? [i.of] : []), i.id].join(':') : i.kind);
/** How many moves or players it has, or null when that isn't how it's counted. */
const holds = (kind, v) => { const l = kind === 'plan' ? v?.moves : kind === 'scenario' ? v?.snap?.moves : kind === 'watchlist' ? v?.ids : null; return Array.isArray(l) ? l.length : null; };
const parsed = (item) => { try { const v = JSON.parse(item.data); return isObject(v) ? v : null; } catch { return null; } };
/** The version an item starts from when the account has never had it. */
const NEW = 0;
const WAIT = 1500, BETWEEN = 150, FEW = 3, HERE = ', this device', cutTo = (n, most, among) => unusedName(among, firstOf(n, most - HERE.length) + HERE, null, most);

/**
 * client: src/live/saved_items.js. store: this browser's. who(): the signed-in owner's own team, or ''. seasons: the ones the account takes.
 * heard(text): something to tell the owner. redraw(what): 'columns' or 'settings' or 'watchlist' came in from the account.
 */
export function createAccount({ client, store, who, seasons, now = Date.now, later = (fn, ms) => setTimeout(fn, ms), heard = () => {}, redraw = () => {}, alerts = false }) {
  let phase = 'checking', me = '', busy = null, again = false, timer = null, there = new Map(), left = 0, asked = ''; const said = new Set(), stuck = new Map(), choices = new Map(), minding = new Set();
  const tell = () => said.forEach((fn) => fn());
  const recordKey = () => `account.${me}`;
  /** Read again each time: another tab of this browser may have saved since. */
  const record = () => { const r = store.get(recordKey(), null); return { v: 1, on: r?.on, items: isObject(r?.items) ? r.items : {}, gone: isObject(r?.gone) ? r.gone : {}, at: isObject(r?.at) ? r.at : {} }; };
  const note = (fn) => { const r = record(); fn(r); store.set(recordKey(), r); return r; };
  const agree = (key, version, mark) => { note((r) => { r.items[key] = { v: version, m: mark }; delete r.gone[key]; delete r.at[key]; }); stuck.delete(key); choices.delete(key); };
  const own = () => personal(store), place = () => ownPlace(store);

  // ---------- what is in this browser ----------
  const book = (season) => { const b = planBook(store, me, Number(season)); if (!minding.has(b)) { minding.add(b); b.watchDeleted((gone) => { if (b === planBook(store, me, Number(season))) deleted(season, gone); }); } return b; };
  const kept = (season, r) => store.keys().some((k) => k === `plans.${me}.${season}` || k === `plan.${me}.${season}`) || Object.keys(r.items).some((k) => k.split(':')[1] === season);
  const single = (kind) => {
    if (kind === 'watchlist') { const ids = place().store.get(place().key(`watchlist.${me}`), null); return Array.isArray(ids) ? { ids } : null; }
    if (kind === 'alerts') return forServer(store.get(`alertChoices.by.${me}`, null));
    const pick = (keys) => Object.fromEntries(keys.map((k) => [k, own().chosen(k)]).filter(([, v]) => v !== undefined));
    if (kind === 'settings') { const v = pick(SETTINGS); return Object.keys(v).length ? v : null; }
    const v = pick(COLUMNS), named = Object.fromEntries(Object.entries(VIEWS_AT).map(([part, at]) => [part, place().store.get(place().key(`${at}.${me}`), null)]).filter(([, list]) => Array.isArray(list))); return Object.keys(v).length || Object.keys(named).length ? { ...v, ...named } : null;
  };
  /** Everything here that belongs on the account: key -> { kind, for_season, id, of, name, mark, data() }. */
  function here(r = record()) {
    const out = new Map(), put = (u) => out.set(keyOf(u), { ...u, key: keyOf(u) });
    for (const season of seasons) if (kept(season, r)) {
      const b = book(season), unit = (kind, x, name, data, more) => ({ kind, for_season: season, id: x.id, ...(name === undefined ? {} : { name }), ...more, mark: markFor(x, name, data), data });
      for (const p of b.plans) if (!untouched(p) || r.items[`plan:${season}:${p.id}`]) put(unit('plan', p, p.n, () => ({ moves: p.moves, pk: p.pk, buys: p.buys, cap: p.cap, ...(p.go?.length ? { go: p.go } : {}) })));
      for (const s of b.saved) put(unit('scenario', s, s.n || 'Not named', () => ({ at: s.at, from: s.from, snap: s.snap, txt: s.txt, pk: s.pk })));
      for (const c of b.checks) put(unit('check', c, undefined, () => { const { id, of, ...rest } = c; void id; void of; return rest; }, { of: c.of }));
    }
    for (const kind of ['watchlist', 'columns', 'settings', ...(alerts ? ['alerts'] : [])]) { const v = single(kind); if (v && (r.items[kind] || kind !== 'watchlist' || v.ids.length)) put({ kind, mark: markOf('', v), data: () => v }); }
    return out;
  }
  /** Puts what came from the account into this browser. entries: [{ item, data }] -> the keys that went in. */
  function bring(entries, drop = []) {
    const by = new Map(), at = (season) => { if (!by.has(season)) by.set(season, { put: { list: [], saved: [], checks: [] }, drop: { list: [], saved: [], checks: [] } }); return by.get(season); }, singles = [];
    for (const { item, data } of entries) if (PART[item.kind]) at(item.for_season).put[PART[item.kind]].push({ ...data, id: item.id, ...(item.of ? { of: item.of } : { n: item.name }) }); else singles.push([item.kind, data]);
    for (const u of drop) if (PART[u.kind]) at(u.for_season).drop[PART[u.kind]].push(u.id);
    for (const [season, change] of by) { change.put.saved.sort((a, b) => b.at - a.at); change.put.checks.sort((a, b) => b.at - a.at); book(season).fromAccount(change); }
    for (const [kind, data] of singles) {
      if (kind === 'watchlist') place().store.set(place().key(`watchlist.${me}`), (Array.isArray(data.ids) ? data.ids : []).filter((x) => typeof x === 'string'));
      else if (kind === 'alerts') store.set(`alertChoices.by.${me}`, fromServer(store.get(`alertChoices.by.${me}`, null), data));
      else for (const k of kind === 'settings' ? SETTINGS : COLUMNS) if (Object.hasOwn(data, k)) own().set(k, data[k]); else own().remove(k);
      if (kind === 'columns') for (const [part, at] of Object.entries(VIEWS_AT)) { const p = place(), k = p.key(`${at}.${me}`); if (Array.isArray(data[part])) p.store.set(k, data[part]); else p.store.remove(k); }
      redraw(kind);
    }
    if (entries.length) note((r) => { for (const { item } of entries) r.items[keyOf(item)] = { v: item.version, m: '' }; });   // agreed, whatever it holds; the mark follows
    const after = here(); for (const { item } of entries) { const key = keyOf(item), u = after.get(key); if (u) agree(key, item.version, u.mark); }
  }
  /** Someone deleted these here: that is passed on. */
  function deleted(season, gone) {
    const r = record(); if (r.on !== true) return;
    note((x) => { for (const g of gone) { const key = keyOf({ kind: KIND_OF[g.part], for_season: season, id: g.id, of: g.of }); if (x.items[key]) x.gone[key] = x.items[key].v; } }); soon();
  }

  // ---------- one change at a time ----------
  const still = (fid) => who() === fid && me === fid, pause = () => new Promise((done) => { later(done, BETWEEN); });
  const stopped = (r) => { phase = r.state === 'off' ? 'off' : 'unreachable'; };
  const nameOf = (u) => u.name ?? NAMES[u.kind].toLowerCase();
  /** Both were changed, or one was deleted: kept for the owner to decide. mine: here, or null. item: on the account, or null. */
  function ask(key, why, mine, item) {
    choices.set(key, { key, why, kind: (mine ?? item).kind, name: mine?.name ?? item?.name ?? NAMES[(mine ?? item).kind], mine: mine ? { name: mine.name, at: record().at[key]?.t ?? null, holds: holds(mine.kind, mine.data()) } : null, theirs: item ? { name: item.name, at: item.version, holds: holds(item.kind, parsed(item)) } : null, item });
  }
  async function send(u, base) {
    const r = await client.save({ ...u, data: JSON.stringify(u.data()) }, base);
    if (r.state === 'saved') { agree(u.key, r.item.version, u.mark); there.set(u.key, r.item); return true; }
    if (r.state === 'conflict') {
      const item = r.current && typeof r.current.data === 'string' ? r.current : null, data = item && parsed(item); if (item) there.set(u.key, item);
      if (item && data && markOf(item.name, data) === markOf(u.name, u.data())) agree(u.key, item.version, u.mark); else if (r.current && !data) stuck.set(u.key, { mark: u.mark, sure: false, text: '' }); else ask(u.key, item ? 'both' : 'deleted', u, item);
      return true;
    }
    if (r.state === 'refused' || r.state === 'unconfirmed') { stuck.set(u.key, { mark: u.mark, sure: r.state === 'refused', reason: r.reason, text: r.text }); return true; }
    stopped(r); return false;
  }
  /** Saves what changed here and passes on what was deleted here. */
  async function push(fid) {
    for (const [key, version] of Object.entries(record().gone)) {
      if (choices.has(key)) continue; const [kind, for_season, ...ids] = key.split(':'), item = { kind, for_season, id: ids.at(-1), ...(ids.length > 1 ? { of: ids[0] } : {}) };
      if (kind === 'check' && record().gone[`scenario:${for_season}:${ids[0]}`]) { note((r) => { delete r.gone[key]; delete r.items[key]; }); continue; }   // the account deletes a scenario's checks with it
      const r = await client.remove(item, version); if (!still(fid)) return false;
      if (r.state === 'removed') { note((x) => { delete x.gone[key]; delete x.items[key]; }); there.delete(key); }
      else if (r.state === 'conflict' && r.current?.data !== undefined) ask(key, 'deletedHere', null, r.current); else if (r.state === 'unconfirmed') stuck.set(key, { mark: '', sure: false, text: r.text }); else if (r.state === 'refused') note((x) => { delete x.gone[key]; }); else { stopped(r); return false; }
    }
    const r = record(), wanted = [...here(r).values()].filter((u) => { const s = stuck.get(u.key); return r.items[u.key]?.m !== u.mark && !choices.has(u.key) && !(u.of && choices.has(`scenario:${u.for_season}:${u.of}`)) && !(s?.sure && s.mark === u.mark); });
    left = wanted.length; if (left) tell();
    for (const [i, u] of wanted.entries()) {
      if (u.of && !record().items[`scenario:${u.for_season}:${u.of}`]) { left--; continue; }   // its scenario isn't on the account, so it can't be either
      if (i) await pause(); if (!still(fid)) return false; const had = record().items[u.key]; if (!(await send(u, had ? had.v : NEW))) return false; if (!still(fid)) return false; left--; if (i % 5 === 4) tell();
    }
    return true;
  }
  const save = async (fid) => { if (await push(fid)) phase = 'on'; };
  /** Looks at everything on the account and brings this browser and it together. */
  async function look(fid) {
    const r = await client.list(); if (!still(fid)) return;
    if (r.state !== 'ok') return stopped(r);
    there = new Map(r.items.filter((i) => alerts || i.kind !== 'alerts').map((i) => [keyOf(i), i])); const rec = record(), mine = here(rec);
    if (rec.on === false) { phase = 'browser'; return; }
    if (rec.on === undefined) { if (mine.size) { phase = 'asking'; return; } note((x) => { x.on = true; }); }
    phase = 'on'; choices.clear(); stuck.clear();
    const get = [], known = record().items;
    for (const [key, item] of there) {
      const s = known[key], u = mine.get(key); if (PART[item.kind] && !seasons.includes(item.for_season)) continue;
      if (rec.gone[key] !== undefined) continue;   // deleted here: push asks for that, and the account refuses if it has changed since
      if (!s || s.v !== item.version || !u) get.push({ item, u });
    }
    for (const key of Object.keys(known)) if (!there.has(key)) {
      const u = mine.get(key); if (!u || rec.gone[key] !== undefined || (u.kind === 'check' && there.has(`scenario:${u.for_season}:${u.of}`))) { note((x) => { delete x.items[key]; delete x.gone[key]; }); continue; }
      if (u.kind === 'check') continue; ask(key, 'deleted', u, null);   // its checks wait for the same answer
    }
    let whole = null; if (get.length > FEW) { const a = await client.all(); if (!still(fid)) return; if (a.state !== 'ok') return stopped(a); whole = new Map(a.items.map((i) => [keyOf(i), i])); }
    const come = [];
    for (const { item: brief, u } of get) {
      const key = keyOf(brief), a = whole ? null : await client.open(brief); if (!still(fid)) return; if (a && !['ok', 'missing'].includes(a.state)) return stopped(a);
      const item = whole ? whole.get(key) : a.item, data = item && parsed(item); if (!item) continue;
      if (!data || typeof item.data !== 'string') { stuck.set(key, { mark: u?.mark ?? '', sure: true, text: 'What is on your account couldn’t be read.' }); continue; }
      if (u && markOf(item.name, data) === markOf(u.name, u.data())) agree(key, item.version, u.mark);
      else if (u && known[key]?.m !== u.mark) ask(key, 'both', u, item); else come.push({ item, data, changed: !!u });
    }
    // The very same plan or scenario already on the account under another number (it was copied from two browsers): one of them is enough.
    const twins = [...mine.values()].filter((u) => !known[u.key] && !there.has(u.key) && ['plan', 'scenario'].includes(u.kind) && !(u.kind === 'scenario' && [...mine.values()].some((c) => c.of === u.id)) && come.some(({ item, data, changed }) => !changed && item.kind === u.kind && item.for_season === u.for_season && markOf(item.name, data) === markOf(u.name, u.data())));
    if (come.length) { bring(come, twins); const told = come.filter((c) => c.item.kind !== 'check'), list = told.slice(0, FEW).map((c) => (c.item.name ? `“${c.item.name}”` : NAMES[c.item.kind].toLowerCase())); if (told.length) heard(`${told.some((c) => c.changed) ? 'Changed on another device, so now the same here' : 'Brought in from your account'}: ${list.join(', ')}${told.length > FEW ? ` and ${told.length - FEW} more` : ''}.`); }
    if (await push(fid)) phase = 'on';
    const open = choices.size, which = [...choices.keys()].join(); if (open && which !== asked) heard(open === 1 ? `${[...choices.values()][0].name}: this one needs you to choose. It was changed in two places.` : `${open} things were changed in two places and need you to choose.`); asked = which;
  }
  /** Runs one thing at a time. A look asked for meanwhile runs after it. */
  function run(what) {
    if (busy) { if (what === look) again = true; else soon(); return busy; }
    const fid = me; if (!fid) return Promise.resolve();
    busy = Promise.resolve().then(() => what(fid)).catch(() => { if (me === fid) phase = 'unreachable'; }).then(() => { busy = null; left = 0; tell(); if (again && me) { again = false; return run(look); } return undefined; }); tell(); return busy;
  }
  const soon = () => { if (record().on !== true || !me) return; if (timer) return; timer = later(() => { timer = null; if (me && who() === me && record().on === true) run(phase === 'on' ? save : look); }, WAIT); };
  /** When each thing was last changed here, for the owner to compare with the account's own time. */
  const stamp = () => { const r = record(); if (r.on !== true) return; const late = [...here(r).values()].filter((u) => r.items[u.key]?.m !== u.mark && r.at[u.key]?.m !== u.mark); if (late.length) note((x) => { for (const u of late) x.at[u.key] = { m: u.mark, t: now() }; }); };
  store.onSet?.((key) => { if (me && who() === me && !key.startsWith('account.') && (key === `plans.${me}.${seasons[0]}` || key === `plans.${me}.${seasons[1]}` || key === `watchlist.${me}.by.${me}` || Object.values(VIEWS_AT).some((at) => key === `${at}.${me}.by.${me}`) || (alerts && key === `alertChoices.by.${me}`) || [...COLUMNS, ...SETTINGS].some((k) => key === `${k}.by.${me}`))) { stamp(); tell(); soon(); } });

  // ---------- what the owner chose ----------
  async function choose(key, choice) {
    const c = choices.get(key); if (!c || !me || (!c.item && !['keep', 'drop'].includes(choice))) return false; const u = here().get(key), { item } = c, entry = item && { item, data: parsed(item) };
    if (choice === 'theirs') bring([entry]);
    else if (choice === 'copy') { const b = book(item.for_season), most = c.kind === 'plan' ? [b.plans, MOST_PLANS, 40] : [b.saved, MOST_SCENARIOS, 48]; if (most[0].length >= most[1]) return false; const n = cutTo(u.name, most[2], [...most[0], { n: item.name }]), data = u.data(); bring([entry]); b.fromAccount({ put: { [PART[c.kind]]: [{ ...data, id: newId(), n }] } }); }
    else if (choice === 'mine') { note((r) => { r.items[key] = { v: item.version, m: '' }; }); choices.delete(key); }
    else if (choice === 'together') { const ids = [...new Set([...(entry.data.ids ?? []), ...u.data().ids])]; bring([{ item, data: { ids } }]); note((r) => { r.items[key] = { v: item.version, m: '' }; }); }
    else if (choice === 'keep') { note((r) => { for (const k of Object.keys(r.items)) if (k === key || (c.kind === 'scenario' && k.startsWith(`check:${u.for_season}:${u.id}:`))) delete r.items[k]; }); choices.delete(key); }
    else if (choice === 'drop') { if (c.why === 'deletedHere') note((r) => { r.gone[key] = item.version; }); else { if (PART[c.kind]) bring([], [u]); else forgetSingle(c.kind); note((r) => { for (const k of Object.keys(r.items)) if (k === key || (c.kind === 'scenario' && k.startsWith(`check:${u.for_season}:${u.id}:`))) delete r.items[k]; }); } choices.delete(key); }
    else return false;
    choices.delete(key); tell(); await run(save); return true;
  }
  const forgetSingle = (kind) => { if (kind === 'watchlist') place().store.remove(place().key(`watchlist.${me}`)); else { for (const k of kind === 'settings' ? SETTINGS : COLUMNS) own().remove(k); if (kind === 'columns') for (const at of Object.values(VIEWS_AT)) place().store.remove(place().key(`${at}.${me}`)); } redraw(kind); };

  return Object.freeze({
    /** Asked after every sign-in and sign-out. */
    person() { const fid = who(); if (fid === me) return Promise.resolve(); me = fid; phase = 'checking'; there = new Map(); left = 0; again = false; stuck.clear(); choices.clear(); tell(); return me ? (busy ? busy.then(() => run(look)) : run(look)) : Promise.resolve(); },
    look: () => run(look), get phase() { return me ? phase : 'signed_out'; }, get busy() { return !!busy; }, get left() { return left; },
    watch(fn) { said.add(fn); return () => said.delete(fn); },
    /** What waits for the owner: [{ key, why: 'both' | 'deleted' | 'deletedHere', kind, name, mine: { name, at }, theirs: { name, at } }] */
    get choices() { return [...choices.values()]; }, choose,
    /** Room for a copy of this one? */
    canCopy: (key) => { const c = choices.get(key), b = c?.item && PART[c.kind] && book(c.item.for_season); return !!b && (c.kind === 'plan' ? b.plans.length < MOST_PLANS : c.kind === 'scenario' && b.saved.length < MOST_SCENARIOS); },
    /** What the first sign-in would copy, counted by kind. */
    get offer() { const n = {}; if (me) for (const u of here().values()) n[u.kind] = u.kind in n ? n[u.kind] + 1 : 1; return n; }, get already() { return [...there.values()].filter((i) => i.kind !== 'check').length; },
    /** The owner's answer to the offer. No is remembered, and Settings can still turn it on. */
    turn(on) { if (!me) return Promise.resolve(); note((r) => { r.on = on === true; }); if (on) return run(look); choices.clear(); stuck.clear(); phase = 'browser'; tell(); return Promise.resolve(); },
    /** How some things stand: { state, text }. which(unit) picks them. Only 'saved' means the account said so. */
    status(which = () => true) {
      if (!me || phase === 'off' || phase === 'checking' || phase === 'asking' || phase === 'browser') return { state: 'browser', text: '' };
      const r = record(), units = [...here(r).values()].filter(which), waits = units.filter((u) => choices.has(u.key)), bad = units.filter((u) => r.items[u.key]?.m !== u.mark), hard = bad.map((u) => stuck.get(u.key)).filter(Boolean);
      if (waits.length) return { state: 'choose', text: 'Changed in two places. Choose which to keep.' };
      if (!bad.length) return units.length ? { state: 'saved', text: '' } : { state: 'browser', text: '' };
      if (phase === 'unreachable') return { state: 'unreachable', text: 'Your account can’t be reached right now.' };
      const unsure = hard.some((s) => !s.sure), no = hard.find((s) => s.sure); if (unsure && !busy) return { state: 'unconfirmed', text: 'We couldn’t confirm it was saved to your account.' };
      return no && hard.length === bad.length ? { state: 'refused', text: no.text } : { state: 'saving', text: '' };
    },
    /** Everything on the account, newest first. */
    get list() { return [...there.values()].filter((i) => i.kind !== 'check').sort((a, b) => b.version - a.version); },
    /** Deletes one from the account and from this browser. The account goes first: if that isn't sure, nothing here changes. */
    async remove(key) {
      const item = there.get(key), fid = me; if (!item) return { state: 'refused', text: 'It isn’t on your account anymore.' };
      const r = await client.remove(item, item.version); if (!still(fid) || r.state !== 'removed') { if (r.state === 'conflict') run(look); return r; }
      const u = here().get(key); there.delete(key); if (u) { if (PART[u.kind]) bring([], [u]); else forgetSingle(u.kind); }
      note((x) => { for (const k of Object.keys(x.items)) if (k === key || (item.kind === 'scenario' && k.startsWith(`check:${item.for_season}:${item.id}:`))) delete x.items[k]; delete x.gone[key]; }); choices.delete(key); stuck.delete(key); tell(); return r;
    },
    /** Deletes everything from the account. What is in this browser stays, and saving to the account is turned off so it isn't put straight back. */
    async removeEverything() { const fid = me, r = await client.removeEverything(); if (r.state === 'removed' && still(fid)) { note((x) => { Object.assign(x, { on: false, items: {}, gone: {}, at: {} }); }); there = new Map(); choices.clear(); stuck.clear(); phase = 'browser'; tell(); } return r; },
    /** For a file: everything on the account, or, when it can't be read, what is in this browser, and which of the two it is. */
    async file() {
      const a = phase === 'browser' && !there.size ? { state: 'off' } : await client.all(), from = a.state === 'ok' ? 'account' : 'browser';
      const items = from === 'account' ? a.items.map((i) => ({ ...i, data: parsed(i) ?? i.data })) : [...here().values()].map(({ key, mark, data, ...u }) => { void key; void mark; return { ...u, data: data() }; });
      return { from, count: items.length, text: JSON.stringify({ format: 'ups-saved-file/1', from, made_at: new Date(now()).toISOString(), items }, null, 1) };
    },
  });
}
