/* Rookie salary schedule (C1-Q1; canon league_context_v1 §A1), copied from Gate 1C format.js v0.1.3.
   F0 renders no rookie figure. This is a canon copy, not a source of truth: Gate 2 phase 3/4 replaces it with the server's schedule
   (GC-1, OPEN_QUESTIONS Q-3). Kept here only so the 71 approved format tests still run unchanged. */
import { STATE } from './format.js';

// ---------- rookie salary schedule (C1-Q1; canon league_context_v1 §A1) ----------
/* 1.01 $15K, falling $1K a slot to 1.10 $6K; 1.11, 1.12 and all of Round 2 $5K; Rounds 3–5 $2K; Round 6 $1K.
   Flat for all three contract years. Round 1 carries a 4th-year team option (option salary = Year 3 + $5,000). */
export const ROOKIE_SCHEDULE = Object.freeze({
  rounds: 6, picksPerRound: 12, years: 3,
  round1Top: 15000, round1Step: 1000, round1Floor: 5000,
  round2: 5000, rounds3to5: 2000, round6: 1000, optionRaise: 5000
});
/** Parse "1.04", "R1.04", "1-04" or {round, pick} -> {round, pick}, or null when the slot is not a real slot. */
export function rookieSlot(slot) {
  let r, p;
  if (slot && typeof slot === 'object') { r = slot.round; p = slot.pick; }
  else {
    const m = String(slot == null ? '' : slot).trim().match(/^R?(\d)[.\-](\d{1,2})$/i);
    if (!m) return null;
    r = +m[1]; p = +m[2];
  }
  if (!Number.isInteger(r) || !Number.isInteger(p)) return null;
  if (r < 1 || r > ROOKIE_SCHEDULE.rounds || p < 1 || p > ROOKIE_SCHEDULE.picksPerRound) return null;
  return { round: r, pick: p };
}
/** "1.04" display form. */
export function rookieSlotLabel(slot) {
  const s = rookieSlot(slot);
  return s ? `${s.round}.${String(s.pick).padStart(2, '0')}` : STATE.NOT_AVAILABLE;
}
/** Annual salary for a UPS Rookie Draft slot, in whole dollars (the same each of the three years).
    rookieSalary('1.04') === 12000. Not a real slot -> null (the caller shows "Not available", never $0). */
export function rookieSalary(slot) {
  const s = rookieSlot(slot);
  if (!s) return null;
  const S = ROOKIE_SCHEDULE;
  if (s.round === 1) return Math.max(S.round1Floor, S.round1Top - (s.pick - 1) * S.round1Step);
  if (s.round === 2) return S.round2;
  if (s.round <= 5) return S.rounds3to5;
  return S.round6;
}
/** Lowest and highest annual salary in a round: Round 1 -> {min: 5000, max: 15000}. */
export function rookieSalaryRange(round) {
  const vals = [];
  for (let p = 1; p <= ROOKIE_SCHEDULE.picksPerRound; p++) { const v = rookieSalary({ round, pick: p }); if (v != null) vals.push(v); }
  return vals.length ? { min: Math.min(...vals), max: Math.max(...vals) } : null;
}
/** The whole rookie contract for a slot: three flat years, TCV, and the Round 1 option year. */
export function rookieContract(slot) {
  const s = rookieSlot(slot); const sal = rookieSalary(slot);
  if (!s || sal == null) return null;
  const y = ROOKIE_SCHEDULE.years;
  return { slot: rookieSlotLabel(s), round: s.round, pick: s.pick, salary: sal, years: y, yearly: Array(y).fill(sal), tcv: sal * y,
    option: s.round === 1 ? { year: y + 1, salary: sal + ROOKIE_SCHEDULE.optionRaise } : null };
}
