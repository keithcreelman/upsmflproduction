// A trade block being changed: what was added and taken off, and the same change put on a list that has moved on MFL since. Pure data, no page code.
// A list is { players: [id], picks: [ref], lookingFor, notes: { id: text } }.
export const copyBlock = (r) => ({ players: [...r.players], picks: [...r.picks], lookingFor: r.lookingFor, notes: { ...r.notes } });
const less = (a, b) => a.filter((x) => !b.includes(x)), lists = ['players', 'picks'];
/** What `next` does to `from`: { add, remove, words }. add and remove hold players and picks; words: the note or what the team is looking for changes. */
export function blockChange(from, next) {
  const said = (r) => JSON.stringify([r.lookingFor.trim(), Object.entries(r.notes).filter(([id, v]) => v.trim() && next.players.includes(id) && from.players.includes(id)).sort(([a], [b]) => a.localeCompare(b))]);
  return { add: Object.fromEntries(lists.map((k) => [k, less(next[k], from[k])])), remove: Object.fromEntries(lists.map((k) => [k, less(from[k], next[k])])), words: said(from) !== said(next) };
}
export const changeCount = ({ add, remove }) => [add.players.length + add.picks.length, remove.players.length + remove.picks.length];
/**
 * This owner's change on MFL's newer list. Only what they added, took off or wrote moves over; everything else is as MFL has it now.
 * A text both changed stays theirs, and `clash` is true so the page can say so.
 */
export function mergeBlock(from, now, next) {
  const { add, remove } = blockChange(from, next), out = copyBlock(now); let clash = false;
  for (const k of lists) out[k] = [...less(now[k], remove[k]), ...less(add[k], now[k])];
  const pick = (a, b, c) => { if (c === a) return b; if (b !== a && b !== c) clash = true; return c; };
  out.lookingFor = pick(from.lookingFor, now.lookingFor, next.lookingFor);
  out.notes = Object.fromEntries(out.players.map((id) => [id, pick(from.notes[id] ?? '', now.notes[id] ?? '', next.notes[id] ?? '')]).filter(([, v]) => v));
  return { next: out, clash };
}
