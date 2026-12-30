// App state: the one place that knows who is being viewed, which simulated scenario runs, and what the person dismissed.
// Everything persisted goes through core/store.js (localStorage only). Subscribers are told after every change.
import { store } from './store.js';
import { keysHere } from './whose.js';
import { unsettledIn } from '../live/pending.js';
import { loadPrefs, savePrefs, applyPrefs, loadHome, saveHome, resetHome, loadAlertPrefs, saveAlertPrefs } from './prefs.js';
import { SIM_FRANCHISES, franchiseById, DEFAULT_VIEWING_AS } from '../data/sim_franchises.js';
import { DEFAULT_SCENARIO, scenarioById } from '../data/sim_scenarios.js';
import { buildAlerts, headerCount } from '../data/alerts_service.js';
import { isConnectedBuild } from '../live/config.js';

const listeners = new Set();
export const state = {
  prefs: loadPrefs(), home: loadHome(), alertPrefs: loadAlertPrefs(),
  franchiseId: (franchiseById(store.get('viewingAs')) || { id: DEFAULT_VIEWING_AS }).id,
  // true only when a person chose a team to look at. The connected site never remembers one from an earlier visit, so nobody opens it as a team they didn't pick
  looking: !isConnectedBuild(globalThis.__UPS_BUILD__) && !!franchiseById(store.get('viewingAs')),
  scenarioId: scenarioById(store.get('scenario')).id,
  dismissed: new Set(Array.isArray(store.get('dismissed')) ? store.get('dismissed') : []),
  attempt: 0,                     // "Check again" count in this session (a failed check recovers on the first retry in the simulation)
  alertsReady: false,             // false until the simulated check "finishes": the header shows a pending count, never zero
  route: 'home', build: { short: 'dev', dateLabel: 'dev build', id: 'dev' },
};
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const notify = () => listeners.forEach((fn) => fn(state));
export const franchise = () => franchiseById(state.franchiseId) || SIM_FRANCHISES[0];
export const scenario = () => scenarioById(state.scenarioId);
export const alertsView = () => (state.alertsReady ? buildAlerts({ scenario: scenario(), prefs: state.alertPrefs, dismissed: state.dismissed, attempt: state.attempt }) : null);
export const alertsHeader = () => headerCount(alertsView());

export function setPrefs(patch) { state.prefs = savePrefs({ ...state.prefs, ...patch }); applyPrefs(state.prefs); notify(); }
/** The appearance and Home layout of whoever is signed in now, or the newer ones from their account. */
export function reloadPersonal() { state.prefs = loadPrefs(); state.home = loadHome(); applyPrefs(state.prefs); }
export function setHome(patch) { state.home = saveHome({ ...state.home, ...patch }); notify(); }
export function resetHomeLayout() { state.home = resetHome(); notify(); }
/** A person chose this team to look at. */
export function setFranchise(id) { if (!franchiseById(id)) return; state.franchiseId = id; state.looking = true; store.set('viewingAs', id); notify(); }
/** Back to the signed-in owner's own team, or, with no sign-in, to nobody's. Nothing is remembered as a choice. */
export function stopLooking(own = '') { state.franchiseId = franchiseById(own) ? own : DEFAULT_VIEWING_AS; state.looking = false; store.remove('viewingAs'); notify(); }
export function setScenario(id) { state.scenarioId = scenarioById(id).id; store.set('scenario', state.scenarioId); state.attempt = 0; state.alertsReady = false; notify(); settleAlerts(); }
export function setAlertPrefs(p) { state.alertPrefs = saveAlertPrefs(p); notify(); }
export function dismissAlert(key) { state.dismissed.add(key); store.set('dismissed', [...state.dismissed]); notify(); }
export function resetDismissed() { state.dismissed = new Set(); store.remove('dismissed'); notify(); }
export function recheck() { state.attempt += 1; notify(); }
/** The simulated alert check takes a moment; until it ends the header says "checking", never zero (NA12). */
export function settleAlerts(ms = 350) { setTimeout(() => { state.alertsReady = true; notify(); }, ms); }
/** What this browser keeps for the person here now, and what is nobody's: the Settings list, and all that "Clear everything" clears. */
export const localKeys = () => keysHere(store);
/** A move MFL hasn't confirmed stays: without its record the same move could be sent twice. */
export function clearLocal(keys) { keys.forEach((k) => { const open = unsettledIn(store, k); if (open) store.set(k, open); else store.remove(k); }); }
export const keepsMoves = () => localKeys().some((k) => unsettledIn(store, k));
