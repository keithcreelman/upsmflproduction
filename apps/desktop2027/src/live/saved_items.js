// What an owner keeps on their own UPS account, asked for and changed through the one narrow door in connect.js. It knows the answers, not the pages.
// Every change ends as exactly one of these, and only 'saved' and 'removed' mean the league server said so:
//   saved · removed        done, and the answer names the very item that was sent
//   conflict               another device got there first; nothing was overwritten. `current` is what is there now, or null
//   refused                it can't be saved as it is; `text` says why. Nothing was changed
//   unconfirmed            no answer, or one that can't be trusted: it may or may not be there. Never shown as saved
//   unavailable · off · signed_out   nothing was asked, or nothing can be right now. Nothing was changed
import { SAVED_READ, SAVED_WRITES } from './connect.js';

const [SAVE, REMOVE] = SAVED_WRITES, FORMAT = 'ups-saved/1', EVERYTHING = 'delete everything I saved', SINGLE = ['watchlist', 'columns', 'settings', 'alerts'];
const TEXT = { unconfirmed: 'We couldn’t confirm it.', unavailable: 'Your account can’t be reached right now.', off: 'Saving to your account isn’t on.', signed_out: 'Not signed in.' };
const say = (state, more = {}) => Object.freeze({ state, text: TEXT[state] ?? '', ...more });
const object = (v) => !!v && typeof v === 'object' && !Array.isArray(v), version = (v) => Number.isSafeInteger(v) && v > 0;
const names = ({ kind, for_season, id, of }) => ({ kind, ...(for_season ? { for_season: String(for_season) } : {}), ...(id ? { id } : {}), ...(of ? { of } : {}) });
const isItem = (i) => object(i) && typeof i.kind === 'string' && version(i.version) && (SINGLE.includes(i.kind) || typeof i.id === 'string') && (i.data === undefined || typeof i.data === 'string');
const isThat = (i, asked) => isItem(i) && ['kind', 'for_season', 'id', 'of'].every((k) => (i[k] ?? '') === (names(asked)[k] ?? ''));

/** door: createSavedDoor(...) or null. token: () -> the sign-in. team: () -> the signed-in owner's own team. */
export function createSavedItems({ door, token, team }) {
  if (!door) return null;
  /** -> { status, body, relay } or { local } or null when nothing that can be read came back. */
  async function ask(run) {
    try { const r = await run(token()); let body = null; try { body = JSON.parse(await r.text()); } catch { /* not JSON */ } return { status: r.status, body: object(body) ? body : null, relay: r.headers.get('x-relay-refused') }; }
    catch (e) { return e?.local ? { local: e.code } : null; }
  }
  const early = (r) => (r.local === 'saves_off' ? say('off') : r.local === 'signed_out' || r.status === 401 ? say('signed_out') : r.local === 'too_large' ? say('refused', { reason: 'too_large', text: 'That is more than one item can hold.' }) : r.local ? say('unavailable') : null);
  const notHere = (r) => ['not_offered', 'read_only'].includes(r.relay) || (r.status === 403 && r.body?.reason === 'not_enabled') || (r.status === 404 && r.body?.reason !== 'not_found');   // a league server without this feature, or with it switched off

  async function read(fields) {
    const mine = team(), r = await ask((t) => door.read(fields, t)); if (!r) return say('unavailable');
    const stop = early(r); if (stop) return stop; const b = r.body;
    if (notHere(r) || (r.status === 200 && b?.ok === true && b.enabled === false)) return say('off');
    if (r.status === 404) return say(fields.id ? 'missing' : 'off');
    // an answer about another team, or one that doesn't say whose it is, is no answer
    if (r.status !== 200 || b?.ok !== true || b.format !== FORMAT || !mine || b.franchise_id !== mine || team() !== mine) return say('unavailable');
    if (fields.id || SINGLE.includes(fields.kind)) { const item = b.item ?? (Array.isArray(b.items) ? b.items[0] : null); return !item && !fields.id ? say('missing') : isItem(item) && typeof item.data === 'string' ? say('ok', { item }) : say('unavailable'); }
    return Array.isArray(b.items) && b.items.every(isItem) ? say('ok', { items: b.items, kinds: Array.isArray(b.kinds) ? b.kinds : [] }) : say('unavailable');
  }
  async function change(path, asked, done) {
    const r = await ask((t) => door.write(path, asked, t)); if (!r) return say('unconfirmed');
    const stop = early(r); if (stop) return stop; const b = r.body, reason = b?.reason ?? r.relay ?? '';
    if (r.status === 200) return (b?.ok === true && done(b)) || say('unconfirmed');
    if (notHere(r) || r.status === 404) return say('off');
    if (r.status === 409 && ['changed_elsewhere', 'deleted_elsewhere', 'never_changes'].includes(reason)) return b.current === null || isThat(b.current, asked) ? say('conflict', { reason, current: b.current }) : say('unconfirmed');
    if (r.status === 503 && ['store_closed', 'store_unavailable', 'season_unresolved'].includes(reason)) return say('unavailable');
    // the relay's own refusals, and the server's, both come before anything is written
    if (r.status >= 400 && r.status < 500) return say('refused', { reason, text: typeof b?.message === 'string' ? b.message : 'It wasn’t accepted.' });
    return say('unconfirmed');
  }
  return Object.freeze({
    /** What is saved, without the contents. -> { state: 'ok', items, kinds } */
    list: () => read({}),
    /** Everything with its contents: for a new device, and for a file. */
    all: () => read({ data: '1' }),
    open: (item) => read({ ...names(item), data: '1' }),
    /** item: { kind, for_season?, id?, of?, name?, data (text) }. base: the version it was made from, 0 for a new one. */
    save: (item, base = 0) => change(SAVE, { ...names(item), ...(item.name ? { name: item.name } : {}), base_version: base, data: item.data },
      (b) => (b.saved === true && isThat(b.item, item) ? say('saved', { changed: b.changed === true, item: b.item }) : null)),
    remove: (item, base) => change(REMOVE, { ...names(item), base_version: base }, (b) => (b.status === 'removed' ? say('removed', { already: b.already === true }) : null)),
    removeEverything: () => change(REMOVE, { everything: true, confirm: EVERYTHING }, (b) => (b.status === 'removed' ? say('removed', { count: b.removed }) : null)),
  });
}
