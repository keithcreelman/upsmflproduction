// Small pieces every trade view shares: a team, a player or pick in words, the way to MFL, and starting an action.
import { h } from '../../lib/dom.js';
import { FranchiseCell } from '../cell/cell.js';
import { icon } from '../icons.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { playerName } from '../../data/player_index.js';
import { LEAGUE_LINKS } from '../../data/league_links.js';
import { moneyExact } from '../../format/index.js';
import { openPlayerProfile } from '../player/profile.js';
import { PlayerButton } from '../player/parts.js';
import { pickLabel } from '../standings/transactions_verified.js';
import { startAction, canSend } from '../kit/act.js';

export const team = (id) => FranchiseCell({ franchise: franchiseById(id) });
export const nameOf = (id) => franchiseById(id)?.name ?? 'Another team';
/** A future pick, taken apart: { year, round, original }. */
export const pickParts = (ref) => { const [year, round, original] = ref.slice(1).split('-'); return { year, round, original }; };
export const none = (text) => h('span', { class: 'muted' }, text);
export const mflLink = (label = 'Open MFL') => h('a', { class: 'ubtn', href: LEAGUE_LINKS.classic.href, target: '_blank', rel: 'noopener noreferrer' }, label, ' ', icon('external'), h('span', { class: 'sr-only' }, ' (opens outside Desktop 2.0)'));
/** The page a trade view is drawn on: { snapshot, index, me }, with the words and the profile link that need them. */
export const wordsFor = ({ snapshot, index }) => {
  const names = new Map((snapshot.transactions?.players ?? []).map((p) => [p.playerId, p.name])), who = (id) => { const p = index.byId.get(String(id)); return p ? playerName(p) : names.get(String(id)) ?? `MFL player ${id}`; };
  const open = (p, opener) => openPlayerProfile(p.id, opener, { snapshot });
  const ref = (r) => (r[0] === 'p' ? who(r.slice(1)) : r[0] === 'm' ? `${moneyExact(Number(r.slice(1)))} in traded salary` : pickLabel(r));
  /** One player, pick or amount in a list. pay: also says the player's salary now. injury: also shows MFL's listing. */
  const item = (r, { pay = true, injury = true } = {}) => { const p = r[0] === 'p' ? index.byId.get(r.slice(1)) : null; return p ? [PlayerButton({ ...p, rawPos: null, ...(injury ? {} : { injury: null }) }, open, { pos: true }), pay ? [' ', none(p.contract ? moneyExact(p.contract.currentSalary) : p.franchiseId ? 'Salary not on file' : 'Free agent')] : null] : ref(r); };
  return { who, open, ref, item, list: (title, refs, opts) => h('div', null, h('h6', null, title), refs.length ? h('ul', null, refs.map((r) => h('li', null, item(r, opts)))) : h('p', { class: 'muted' }, 'Nothing listed')) };
};
/** Runs `after(reason)` once the action's dialog is closed. reason 'left': the reader had already gone to another page. Only a build that can send has anything new to read. */
export async function start(action, after) {
  const dialog = await startAction({ ...action, restart: (again) => start(again, after) });
  if (!dialog || !canSend()) return;
  const close = dialog.close; dialog.close = (reason) => { close(reason); if (reason !== 'go') after?.(reason); };
}
