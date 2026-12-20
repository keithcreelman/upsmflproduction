// Cells: position chip, player cell, franchise cell. NFL teams use NFL standard codes and are NEVER styled as UPS franchises (XA-6, CR-A6).
// Source records are never rewritten: an unrecognized position reads "Not verified" and the caller may add the raw value on an
// "As recorded by MFL" line (XA-7).
// PositionChip(raw)  PlayerCell({ name, pos, team, href? })  FranchiseCell({ franchise, slot?, href? })
import { h } from '../../lib/dom.js';
import { position, positionGroup, nflTeam, STATE } from '../../format/index.js';
import { Identity } from '../identity/identity.js';

export function PositionChip(raw) {
  const p = position(raw);
  if (!p) return h('span', { class: 'state not-verified' }, STATE.NOT_VERIFIED);
  return h('span', { class: `pos ${positionGroup(raw)}` }, p);
}
export function PlayerCell({ name, pos, team, href }) {
  const body = [PositionChip(pos), h('span', { class: 'nm' }, name || 'Player not identified'), team ? h('span', { class: 'nfl' }, nflTeam(team)) : null];
  return href ? h('a', { class: 'pc', href }, body) : h('span', { class: 'pc' }, body);
}
export function FranchiseCell({ franchise, slot = 'tableCell', href }) {
  const name = (franchise && franchise.name) || STATE.NOT_AVAILABLE;
  const body = [Identity({ franchise, slot }), h('span', { class: 'fname' }, name)];
  return href ? h('a', { class: 'fc', href }, body) : h('span', { class: 'fc' }, body);
}
