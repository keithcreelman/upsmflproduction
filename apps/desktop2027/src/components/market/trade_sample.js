// The example trade an empty builder opens with, and a plan as a link. No page code, nothing here is sent.
//
// The example is picked by one plain rule, the same for every team, so it can't read as advice: each team sends its highest-paid active player who could be traded
// now. The first team also sends its earliest pick and the most traded salary allowed. It is never saved, and it goes away with the first thing an owner adds.
import { newDraft, put, putSalary, putExtension, salaryLimit, tradeWindow, legs, SALARY_STEP } from '../../data/trade_core.js';
import { heldPicks } from './trade_math.js';

export function sampleTrade(snapshot, teams) {
  const { ahead, money } = tradeWindow(snapshot), rows = snapshot.contracts?.rows ?? [], next = snapshot.season + 1;
  const best = (t) => rows.filter((r) => r.franchiseId === t && r.rosterStatus === 'ROSTER' && Number.isFinite(r.currentSalary) && (!ahead || r.remainingYears > 1)).sort((a, b) => b.currentSalary - a.currentSalary || a.playerId.localeCompare(b.playerId))[0];
  const chosen = teams.map(best); if (chosen.some((r) => !r)) return null;
  let d = newDraft(teams);
  // in a ring: the first sends to the second, the second to the third, the last back to the first
  teams.forEach((t, i) => { d = put(d, t, 'players', chosen[i].playerId, teams[(i + 1) % teams.length]); });
  const pick = heldPicks(snapshot, teams[0])?.find((p) => Number(p.slice(1).split('-')[0]) <= next), most = salaryLimit(snapshot, [chosen[0].playerId], money);
  if (pick) d = put(d, teams[0], 'picks', pick, teams[1]);
  return most ? putSalary(d, teams[0], teams[1], most) : d;
}

// ---------- a plan as a link ----------
// Numbers only: teams, players, picks, traded salary and extensions. The note is never in it.
export const SHARED = '#/market/trade-war-room/shared/';
export const shareCode = (draft) => [draft.teams.join('.'), ...legs(draft).map((l) => [l.from, l.to, ...l.players.map((p) => `p${p}`), ...l.picks, ...(l.salary ? [`s${l.salary}`] : [])].join('.')), ...Object.entries(draft.ext).map(([id, years]) => `x.${id}.${years}`)].join('~');
/** The draft in an address, or null when there is none or any part of it can't be read: half a plan is never shown as the whole one. known: every franchise id. */
export function readShared(hash, known) {
  const code = hash?.startsWith(SHARED) ? hash.slice(SHARED.length) : ''; if (!/^[0-9a-z.~-]{9,2000}$/.test(code)) return null;
  const [head, ...rest] = code.split('~'), teams = head.split('.');
  if (![2, 3].includes(teams.length) || new Set(teams).size !== teams.length || !teams.every((t) => known.includes(t))) return null;
  let d = newDraft(teams);
  for (const part of rest) {
    const [a, b, ...things] = part.split('.');
    if (a === 'x') { if (!/^\d+$/.test(b) || !/^[12]$/.test(things[0] ?? '') || things.length !== 1 || !teams.some((t) => b in d.gives[t].players)) return null; d = putExtension(d, b, Number(things[0])); continue; }
    if (a === b || !teams.includes(a) || !teams.includes(b) || !things.length) return null;
    for (const x of things) {
      if (/^p\d{1,8}$/.test(x)) d = put(d, a, 'players', x.slice(1), b);
      else if (/^f\d{4}-[1-6]-\d{4}$/.test(x) && known.includes(x.slice(-4))) d = put(d, a, 'picks', x, b);
      else if (/^s\d{4,7}$/.test(x) && Number(x.slice(1)) % SALARY_STEP === 0) d = putSalary(d, a, b, Number(x.slice(1)));
      else return null;
    }
  }
  return d;
}
/** The same plan with this owner's team first, or null when the team isn't in it. */
export function asMine(draft, me) {
  if (!draft.teams.includes(me)) return null;
  const teams = [me, ...draft.teams.filter((t) => t !== me)]; return { ...draft, teams, gives: Object.fromEntries(teams.map((t) => [t, draft.gives[t]])) };
}
