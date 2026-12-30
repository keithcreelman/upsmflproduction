// Activity & History: this owner's own moves first, from the list League › Transactions uses for every team. What was sent on this visit is above it (outcomes.js).
import { h } from '../../lib/dom.js';
import { StatePanel } from '../state/state.js';
import { MoveList, startMoves } from '../moves/move_list.js';
import { Go } from './desk.js';
import { sectionHref } from '../kit/kit.js';

export function ActivityTab(d) {
  if (!d.snapshot.transactions) return [StatePanel({ kind: 'unavailable', title: 'This season’s moves aren’t available right now' })];
  const { node, note } = MoveList(d, { view: (d.view.activity ??= startMoves(d.me)), home: d.me });
  return [node, note, h('p', null, Go('Every team’s moves in League', sectionHref('league', 'Transactions')))];
}
