// Which optional alerts an owner wants. A choice only: nothing here sends, stops or changes an alert.
// The league server has a place for two of them, injuries and being outbid (ALERT_CHOICES in worker/src/owner_store.js). The other four stay in this browser.
// Signed in, the choices belong to that owner; they are out of sight once that owner signs out.
import { ownThings } from '../core/whose.js';

/** this site's name -> the server's */
export const ON_SERVER = Object.freeze({ news: 'injury', auction: 'outbid' });
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const clean = (v) => (isObject(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'boolean')) : {});
export const alertChoices = (store) => ({ get: () => clean(ownThings(store).get('alertChoices')), set: (key, on) => { ownThings(store).set('alertChoices', { ...clean(ownThings(store).get('alertChoices')), [key]: on === true }); } });
/** What the server would keep of them: only what the owner chose, only what it has a place for. null when there is nothing. */
export function forServer(choices) { const v = clean(choices), out = Object.fromEntries(Object.entries(ON_SERVER).filter(([k]) => k in v).map(([k, name]) => [name, v[k]])); return Object.keys(out).length ? out : null; }
/** The choices with the server's two put in. */
export function fromServer(choices, data) { const v = clean(choices), got = clean(data); for (const [k, name] of Object.entries(ON_SERVER)) if (name in got) v[k] = got[name]; else delete v[k]; return v; }
