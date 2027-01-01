// A trade block that changed on MFL while its owner was editing: nothing another screen added is lost, and nothing goes back that was taken off there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { blockChange, changeCount, mergeBlock, copyBlock } from '../src/data/block_plan.js';
const L = (players, lookingFor = '', notes = {}, picks = []) => ({ players, picks, lookingFor, notes });
test('what a change does: added, taken off, and words', () => {
  const d = blockChange(L(['1', '2'], 'Picks', { 1: 'a' }), L(['2', '3'], 'Picks', { 3: 'new' }, ['f2027-1-0003'])); assert.deepEqual(d, { add: { players: ['3'], picks: ['f2027-1-0003'] }, remove: { players: ['1'], picks: [] }, words: false }); assert.deepEqual(changeCount(d), [2, 1]);
  assert.equal(blockChange(L(['1'], 'x'), L(['1'], 'y')).words, true); assert.equal(blockChange(L(['1'], 'x'), L(['1'], ' x ')).words, false); assert.equal(blockChange(L(['1'], '', { 1: 'a' }), L(['1'], '', { 1: 'b' })).words, true);
});
test('the approved example: one player added on another screen, mine still goes on, nothing is removed', () => {
  const from = L(['1', '2']), { next, clash } = mergeBlock(from, L(['1', '2', '9'], 'A safety'), L(['1', '2', '3'])); assert.deepEqual([next.players, next.lookingFor, clash], [['1', '2', '9', '3'], 'A safety', false]); assert.deepEqual(from.players, ['1', '2']);
});
test('taken off there stays off, taken off here stays off, and both adding one player lists him once', () => {
  assert.deepEqual(mergeBlock(L(['1', '2']), L(['2', '5']), L(['1', '5'])).next.players, ['5']);
  const both = mergeBlock(L(['1'], 'a', { 1: 'x' }), L(['1'], 'b', { 1: 'y' }), L(['1'], 'c', { 1: 'x' })); assert.deepEqual([both.next.lookingFor, both.next.notes, both.clash], ['c', { 1: 'y' }, true]);
  assert.deepEqual(mergeBlock(L(['1'], '', { 1: 'x' }), L([]), L(['1'], '', { 1: 'z' })).next, L([]), 'a note goes with its player'); assert.notEqual(copyBlock(both.next).notes, both.next.notes);
});
