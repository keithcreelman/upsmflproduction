// Where an owner's own things are saved, said in plain words, and the choices only they can make about them. Everything here draws itself again when the
// account changes, so a page is never redrawn under someone who is typing. With no account (the switch in src/live/saved_switch.js is off) every line reads
// as it always has: this browser.
import { h, $, uid } from '../../lib/dom.js';
import { keepPlace } from '../../lib/keep_place.js';
import { announce, releaseAnnouncement } from '../../core/announcer.js';
import { openDialog, dialogsOpen } from '../dialog/dialog.js';
import { toast } from '../toast/toast.js';
import { Card } from '../card/card.js';
import { askSignIn } from './act.js';
import { NAMES } from '../../data/account.js';
import { dateTimeLabel, plural } from '../../format/index.js';

let account = null, was = ''; const parts = new WeakMap(), MARK = 'data-saved-part';
export const savedAccount = () => account;
/** a: src/data/account.js. Called once, when the page opens. */
export function useAccount(a) {
  account = a; if (!a) return;
  a.watch(() => {
    for (const n of document.querySelectorAll(`[${MARK}]`)) parts.get(n)?.();
    const { state, text } = a.status(); if (state !== was && ['unconfirmed', 'refused'].includes(state)) { releaseAnnouncement('saved-state'); announce('saved-state', `${text} It is saved in this browser.`); } was = state;
    offer();
  });
}
/** The shared window, with buttons big enough for a thumb on a phone. */
const openWindow = (o) => { const w = openDialog(o); w.dialog.classList.add('saved-window'); return w; };
/** A node that draws itself again whenever the account changes. */
const part = (node, draw) => { node.setAttribute(MARK, ''); parts.set(node, draw); draw(); return node; };
const button = (label, run, { variant, fk, name } = {}) => h('button', { type: 'button', class: `ubtn${variant ? ` ${variant}` : ''}`, 'data-fk': fk ?? null, 'aria-label': name ?? null, on: { click: (e) => run(e.currentTarget) } }, label);
const quoted = (n) => `“${n}”`, titleOf = (c) => (['plan', 'scenario'].includes(c.kind) ? quoted(c.name) : NAMES[c.kind]), time = (t) => (Number.isFinite(t) ? dateTimeLabel(new Date(t)) : 'time not known');

// ---------- one line ----------
/** Where something is saved. here: what it says when it is only in this browser. which(unit): the things the line is about. */
export function SavedLine(here, which) {
  if (!account) return here;
  const node = h('span', { class: 'saved-line' });
  return part(node, () => {
    const { state, text } = account.status(which);
    node.dataset.state = state;
    node.textContent = { browser: here, saving: `${here} Saving to your account…`, saved: 'Saved to your account.', choose: `${here} ${text}`, unreachable: `${here} ${text}`, unconfirmed: `${here} ${text}`, refused: `${here} It isn’t on your account: ${text}` }[state];
  });
}

// ---------- changed in two places ----------
const WHY = { both: 'Changed here and on another device.', deleted: 'Deleted on another device, and still in this browser.', deletedHere: 'Deleted here, but changed on another device since.' };
/** What waits for the owner to choose, and what couldn't be confirmed, about the things which(unit) picks. Empty when nothing does. */
export function Elsewhere(which = () => true) {
  if (!account) return null;
  const node = h('div', { class: 'saved-notes' });
  return part(node, () => keepPlace(node, null, () => {
    const list = account.choices.filter((c) => which({ kind: c.kind, for_season: c.key.split(':')[1] })), { state, text } = account.status(which);
    node.replaceChildren(...[
      list.length ? h('div', { class: 'fo-check' }, h('b', null, 'You need to choose'), h('ul', { class: 'saved-choices' }, list.map((c) => h('li', null, h('span', null, `${titleOf(c)}: ${WHY[c.why]} `), button(c.why === 'both' ? 'See both' : 'Choose', (e) => openChoice(c.key, e), { fk: `saved-${c.key}`, name: `${c.why === 'both' ? 'See both' : 'Choose'}: ${titleOf(c)}` }))))) : null,
      state === 'unconfirmed' ? h('div', { class: 'fo-check' }, h('b', null, 'Not confirmed'), h('p', null, `${text} It is saved in this browser.`), button('Check again', () => account.look(), { fk: 'saved-again' })) : null].filter(Boolean));
  }, () => $('#ups-h1')));
}
const side = (label, s, kind) => h('div', null, h('h3', null, label), s ? h('dl', { class: 'ukv' }, ...[s.name ? ['Name', s.name] : null, ['Changed', time(s.at)], s.holds !== null && s.holds !== undefined ? [kind === 'watchlist' ? 'Players' : 'Moves', String(s.holds)] : null].filter(Boolean).flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])) : h('p', null, 'Deleted'));
/** Both versions, with name and time. Nothing is replaced until one of the buttons is used. */
export function openChoice(key, opener) {
  const c = account.choices.find((x) => x.key === key); if (!c) return null;
  const pick = (label, choice, more = {}) => ({ label, onClick: () => { account.choose(key, choice); toast({ title: titleOf(c), body: DONE[choice], kind: 'ok' }); }, ...more }), copies = ['plan', 'scenario'].includes(c.kind), room = !copies || c.why !== 'both' || account.canCopy(key);
  const actions = c.why === 'deleted' ? [pick('Delete it here too', 'drop'), pick('Keep it', 'keep', { variant: 'pri' })] : c.why === 'deletedHere' ? [pick('Delete it anyway', 'drop'), pick('Bring it back', 'theirs', { variant: 'pri' })]
    : copies ? [pick('Open the other one', 'theirs'), pick('Keep mine as a new copy', 'copy', { variant: 'pri', disabled: !room })] : [pick('Use the other one', 'theirs'), c.kind === 'watchlist' ? pick('Put both together', 'together', { variant: 'pri' }) : pick('Keep the ones here', 'mine', { variant: 'pri' })];
  const under = { both: copies ? 'Keeping yours as a new copy leaves you with both. Opening the other one drops the version in this browser.' : 'Nothing changes until you choose.', deleted: 'Keeping it saves it to your account again.', deletedHere: 'Bringing it back puts the changed version in this browser.' }[c.why];
  return openWindow({ title: `${titleOf(c)}: which one?`, returnFocus: opener, size: 'large', actions: [{ label: 'Not now', reason: 'cancel' }, ...actions],
    body: [h('p', null, WHY[c.why]), h('div', { class: 'saved-both' }, side('In this browser', c.mine, c.kind), side('On your account', c.theirs, c.kind)), h('p', { class: 'muted' }, under), room ? null : h('p', { class: 'muted' }, `There is no room for a copy. Delete a ${c.kind} first to keep both.`)] });
}
const DONE = { theirs: 'The one from your other device is here now.', copy: 'Both are kept. Yours has “this device” in its name.', mine: 'The ones in this browser are kept.', together: 'Both lists are together now.', keep: 'Kept.', drop: 'Deleted.' };

// ---------- the first time ----------
const MANY = { plan: 'scenario', scenario: 'saved version', check: 'check' };
const counted = (n) => Object.entries(n).filter(([k]) => k !== 'check').map(([k, v]) => (MANY[k] ? plural(v, MANY[k]) : `your ${NAMES[k].toLowerCase()}`));
const listed = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
let asked = false, waiting = null;
/** Asks once in a visit, when no other window is open. Closing it without an answer asks again next time. */
function offer() {
  if (account.phase !== 'asking') { if (account.phase === 'signed_out') asked = false; return; }
  if (asked || waiting) return; if (dialogsOpen()) { waiting = setTimeout(() => { waiting = null; offer(); }, 1000); return; }
  asked = true; openCopy(null);
}
export function openCopy(opener) {
  const all = counted(account.offer), what = listed(all), one = all.length === 1 && !/^([2-9]|\d\d)/.test(what), n = account.already;
  return openWindow({ title: 'Save your work to your account?', returnFocus: opener ?? undefined, actions: [{ label: 'Not now', reason: 'no', onClick: () => account.turn(false) }, { label: 'Copy to my account', variant: 'pri', onClick: () => { account.turn(true); } }],
    body: [h('p', null, what ? `This browser has ${what}. Copy ${one ? 'it' : 'them'} to your account, and ${one ? 'it’ll' : 'they’ll'} be there on your other devices when you sign in.` : 'What you make here will be saved to your account, so it’s there on your other devices when you sign in.'), n ? h('p', null, `Your account already has ${plural(n, 'thing')}. ${n === 1 ? 'It comes' : 'They come'} to this browser too, and nothing is saved twice.`) : null, h('p', { class: 'muted' }, 'Nothing is removed from this browser. You can turn this off in Settings.')] });
}

// ---------- in Settings ----------
const PHASE = { checking: 'Checking your account…', off: 'Saving to your account isn’t available right now. Everything is saved in this browser.', unreachable: 'Your account can’t be reached right now. Everything is saved in this browser and will be saved to your account later.' };
function removeOne(item, opener) {
  const key = ['plan', 'scenario'].includes(item.kind) ? `${item.kind}:${item.for_season}:${item.id}` : item.kind, name = item.name ? quoted(item.name) : NAMES[item.kind], extra = item.kind === 'scenario' ? ' Its checks go too.' : ['columns', 'settings'].includes(item.kind) ? ' The site goes back to its usual ones.' : '';
  return ask({ title: `Delete ${name}?`, body: [h('p', null, `This deletes it from your account and from this browser.${extra} It can’t be undone. Your other devices ask before they delete their copy.`)], confirm: 'Delete', opener, run: () => account.remove(key), done: `${name} deleted.` });
}
/** A window that stays until the answer is in, and says what the answer was. ready(): false keeps it open. */
function ask({ title, body, confirm, opener, run, done, ready = () => true, initial }) {
  const said = h('p', { role: 'status' });
  return openWindow({ title, returnFocus: opener, initial, body: [...body, said], actions: [{ label: 'Cancel', reason: 'cancel' }, { label: confirm, variant: 'pri', keepOpen: true, onClick: async (api) => {
    if (api.busy || !ready(said)) return; api.setBusy(true); said.textContent = 'Deleting…'; const r = await run(); api.setBusy(false);
    if (r.state === 'removed') { api.close('done'); toast({ title: 'Deleted', body: done, kind: 'ok' }); if (!document.activeElement || document.activeElement === document.body) $('#ups-h1')?.focus(); return; }
    said.textContent = r.state === 'unconfirmed' ? 'We couldn’t confirm it was deleted. Nothing in this browser was changed. Try again.' : r.state === 'conflict' ? 'It was changed on another device just now, so it wasn’t deleted. Close this and look again.' : `It wasn’t deleted. ${r.text}`;
  } }] });
}
const WORD = 'delete';
function removeAll(opener) {
  const id = uid('saved-word'), field = h('input', { id, class: 'field', type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'data-no-record': '' });
  return ask({ title: 'Delete everything on your account?', opener, initial: `#${id}`, confirm: 'Delete everything', run: () => account.removeEverything(), done: 'Everything on your account was deleted. This browser still has its copy.',
    body: [h('p', null, 'This deletes every scenario, saved version, watchlist, column set and setting saved to your account. It can’t be undone. What is in this browser stays, and saving to your account is turned off.'), h('p', null, 'To keep a copy, close this and save a file first.'), h('label', { class: 'fo-field', for: id }, `Type ${WORD} to go on`, field)],
    ready: (said) => { if (field.value.trim().toLowerCase() === WORD) return true; said.textContent = `Type ${WORD} first.`; field.focus(); return false; } });
}
async function saveFile() {
  const f = await account.file(), url = URL.createObjectURL(new Blob([f.text], { type: 'application/json' })), a = h('a', { href: url, download: 'ups-saved-work.json' });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast({ title: 'File saved', body: `ups-saved-work.json has ${plural(f.count, 'thing')} from ${f.from === 'account' ? 'your account' : 'this browser. Your account wasn’t read'}. Nothing was sent to anyone.`, kind: 'ok' });
}
/** Only when this copy can save to an account; otherwise there is no such card. */
export function AccountCard() {
  if (!account) return null;
  const node = h('div', { class: 'saved-card' });
  part(node, () => keepPlace(node, null, () => {
    const { phase } = account, { state, text } = account.status(), list = account.list, on = ['on', 'unreachable'].includes(phase);
    const line = phase === 'signed_out' ? 'Sign in to save your scenarios, saved versions, watchlist, columns and settings to your account.' : phase === 'asking' || phase === 'browser' ? 'Saved in this browser only. Nothing here is being saved to your account.'
      : PHASE[phase] ?? { saving: account.left > 1 ? `Saving to your account: ${plural(account.left, 'thing')} to go…` : 'Saving to your account…', saved: 'Everything is saved to your account, and in this browser.', browser: 'Nothing to save yet. What you make is saved to your account.', choose: 'Some things were changed in two places.', refused: `Something isn’t on your account: ${text}`, unconfirmed: text }[state];
    node.replaceChildren(...[h('p', { class: 'saved-now', 'data-state': phase === 'on' ? state : phase }, line), Elsewhere(),
      phase === 'signed_out' ? button('Sign in with MFL', (e) => askSignIn(e), { variant: 'pri', fk: 'saved-in' }) : null,
      phase === 'asking' || phase === 'browser' ? button('Save to my account', (e) => openCopy(e), { variant: 'pri', fk: 'saved-on' }) : null,
      list.length ? h('ul', { class: 'ulist saved-list' }, list.map((i) => h('li', null, h('span', null, i.name ?? NAMES[i.kind], h('small', null, `${i.name ? `${NAMES[i.kind]} for ${i.for_season}. ` : ''}Saved ${time(i.version)}`)), button('Delete', (e) => removeOne(i, e), { fk: `saved-x-${i.kind}-${i.id ?? ''}`, name: `Delete ${i.name ?? NAMES[i.kind]}` })))) : null,
      phase === 'signed_out' || phase === 'checking' ? null : h('div', { class: 'fo-row saved-do' }, button('Save a file', () => saveFile(), { fk: 'saved-file' }), on ? button('Check again', () => account.look(), { fk: 'saved-look' }) : null, on ? button('Stop saving to my account', () => account.turn(false), { fk: 'saved-stop' }) : null, list.length ? button('Delete everything on my account', (e) => removeAll(e), { fk: 'saved-all' }) : null)].filter(Boolean));
  }, () => $('#ups-h1')));
  return Card({ id: 'set-account', title: 'Saved to your account', children: [node] });
}
