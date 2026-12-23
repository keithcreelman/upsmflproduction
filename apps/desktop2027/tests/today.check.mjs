// Dates that open and close things follow today's date on the connected site, and the copy's own date everywhere else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nowOr, todayOr } from '../src/data/today.js';
import { calendarGroups } from '../src/components/standings/calendar_verified.js';
const at = (iso, connected, run) => { const real = Date.now, was = globalThis.__UPS_BUILD__; Date.now = () => Date.parse(iso); globalThis.__UPS_BUILD__ = connected ? { network: 'read-only' } : undefined; try { return run(); } finally { Date.now = real; if (was === undefined) delete globalThis.__UPS_BUILD__; else globalThis.__UPS_BUILD__ = was; } };
test('a dated copy is judged on its own date; the connected site on today, never earlier than its data', () => {
  const data = Date.parse('2026-12-22T15:00:00Z');
  assert.equal(at('2026-12-28T15:00:00Z', false, () => todayOr('2026-12-22')), '2026-12-22'); assert.equal(at('2026-12-28T15:00:00Z', false, () => nowOr(data)), data);
  assert.equal(at('2026-12-28T15:00:00Z', true, () => todayOr('2026-12-22')), '2026-12-28'); assert.equal(at('2026-12-28T15:00:00Z', true, () => nowOr(data)), Date.parse('2026-12-28T15:00:00Z'));
  assert.equal(at('2026-12-28T04:30:00Z', true, () => todayOr('2026-12-22')), '2026-12-27', 'Eastern, not UTC'); assert.equal(at('2026-12-20T15:00:00Z', true, () => todayOr('2026-12-22')), '2026-12-22', 'a wrong computer clock never moves back');
});
test('a date that has passed leaves "coming up"', () => {
  const c = { snapshotDate: '2026-12-22', rows: [{ key: 'playoffs2', start: '2026-12-24' }, { key: 'finals', start: '2026-12-31' }] };
  assert.equal(at('2026-12-29T15:00:00Z', true, () => calendarGroups(c).next[0].key), 'finals'); assert.equal(calendarGroups(c).next[0].key, 'playoffs2');
});
