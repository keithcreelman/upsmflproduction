// Sign-in, one panel everywhere: who you are, how to sign in, how to sign out. The password is read from its field once, handed to this site's own server
// and cleared; it is never put anywhere else on the page, in the address or in this browser's storage.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { toast } from '../toast/toast.js';
import { announce } from '../../core/announcer.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { MFL_PAGES } from '../../data/league_links.js';

export const teamName = (fid) => SIM_FRANCHISES.find((f) => f.id === fid)?.name || null;
export function sessionLine(s) {
  if (s.state === 'signed_in') return `Signed in as ${teamName(s.fid) || 'your team'}`;
  return s.why || 'Not signed in.';
}
/** What stopped a sign-in, in the owner's words. A wrong name and a wrong password read the same. */
export function signInProblem(r) {
  if (r?.state === 'too_many') return `Too many tries. Wait ${r.minutes === 1 ? 'a minute' : `${r.minutes || 15} minutes`}, then try again.`;
  return { wrong: 'MFL didn’t accept that username and password.', no_team: 'That MFL account has no team in UPS.', mfl_down: 'MFL isn’t answering, so we couldn’t check. Try again in a minute.',
    unclear: 'MFL didn’t sign you in. Check your username and password. If they’re right, try again in a few minutes.',
    not_ready: 'Sign-in isn’t set up on this site yet.', unreadable: 'Check the username and password, then try again.' }[r?.state] ?? 'We couldn’t sign you in. Reload the page and try again.';
}
/** Signs out, and says so only when it happened. */
export async function signOutOf(live) {
  if (await live.session.signOut()) { announce('signed-out:' + Date.now(), 'Signed out.'); return true; }
  toast({ title: 'You’re still signed in', body: 'We couldn’t sign you out. Try again.', kind: 'warn' }); return false;
}

export function openSignIn({ live, opener }) {
  const s = live.session.current();
  if (!live.connected) return openDialog({ title: 'Sign in with MFL', returnFocus: opener, body: h('p', null, 'This page isn’t connected to the league, so there is nothing to sign in to.'), actions: [{ label: 'Close', reason: 'cancel' }] });
  if (s.signedIn) return openDialog({ title: 'Your sign-in', returnFocus: opener, body: [h('p', null, sessionLine(s) + '.'), h('p', { class: 'muted' }, 'Lineups, bids and trades can’t be sent from here yet.')],
    actions: [{ label: 'Sign out', onClick: () => signOutOf(live) }, { label: 'Close', reason: 'cancel' }] });

  const said = h('p', { class: 'signin-said', role: 'alert' }, ['ended', 'check_failed'].includes(s.state) ? sessionLine(s) : '');
  const name = h('input', { class: 'ufield-input', id: 'signin-name', name: 'username', type: 'text', autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next', 'data-no-record': '' });
  const word = h('input', { class: 'ufield-input', id: 'signin-password', name: 'password', type: 'password', autocomplete: 'current-password', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', 'data-no-record': '' });
  const show = h('button', { type: 'button', class: 'ubtn', 'aria-pressed': 'false', 'aria-controls': 'signin-password', on: { click: () => { const on = word.type === 'password'; word.type = on ? 'text' : 'password'; show.setAttribute('aria-pressed', String(on)); show.textContent = on ? 'Hide password' : 'Show password'; } } }, 'Show password');
  const go = h('button', { type: 'submit', class: 'ubtn pri' }, 'Sign in'), cancel = h('button', { type: 'button', class: 'ubtn', on: { click: () => dlg.close('cancel') } }, 'Cancel');
  const stop = (text, at) => { said.textContent = text; for (const f of [name, word]) { if (f === at) f.setAttribute('aria-invalid', 'true'); else f.removeAttribute('aria-invalid'); } at?.focus(); };
  async function submit(e) {
    e.preventDefault(); if (dlg.busy) return;
    if (!name.value.trim()) return stop('Enter your MFL username or email address.', name);
    if (!word.value) return stop('Enter your MFL password.', word);
    stop(''); if (word.type === 'text') show.click();   // hidden again, so a browser recognizes it as a password to save
    dlg.setBusy(true); go.disabled = cancel.disabled = true; go.setAttribute('aria-busy', 'true'); go.textContent = 'Signing in…';
    const r = await live.session.signIn(name.value, word.value);
    dlg.setBusy(false); go.disabled = cancel.disabled = false; go.removeAttribute('aria-busy'); go.textContent = 'Sign in';
    if (r?.state === 'in') { dlg.close('signed_in'); word.value = ''; return; }
    if (r?.state === 'wrong' || r?.state === 'no_team') word.value = '';
    stop(signInProblem(r), r?.state === 'wrong' ? word : null); if (r?.state !== 'wrong') go.focus();
  }
  // a real form, so a browser or a password manager fills it and offers to save it. Its own send is refused by the site's policy; submit() above does the work
  const form = h('form', { class: 'signin', method: 'post', action: '/', novalidate: '', on: { submit } },
    said, h('label', { class: 'ufield', for: 'signin-name' }, h('span', null, 'MFL username or email address'), name), h('label', { class: 'ufield', for: 'signin-password' }, h('span', null, 'MFL password'), word),
    h('div', { class: 'signin-do' }, show, h('span', { class: 'signin-end' }, cancel, go)),
    h('p', { class: 'muted' }, 'Your team is found for you. UPS passes your password to MFL once and never keeps it.'),
    h('p', null, h('a', { href: MFL_PAGES.signIn.href, target: '_blank', rel: 'noopener noreferrer' }, 'Forgot your password? Use the form at the bottom of MFL’s sign-in page')));
  const dlg = openDialog({ title: 'Sign in with MFL', returnFocus: opener, body: form, initial: '#signin-name' });
  return dlg;
}
