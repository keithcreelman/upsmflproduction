// Contract moves in Activity & History: extensions, tags, restructures, MYMs and auction contracts, as the league recorded them.
// The league's own answer is used when this copy can ask for it; otherwise the copy kept with this version, with the day it was read.
import { h } from '../../lib/dom.js';
import { CONTRACT_LOG } from '../../data/contract_log_2026.js';
import { KINDS, CONTRACT_SEASON, unpackRow, nowDiffers } from '../../data/contract_log.js';
import { easternDay } from '../../data/cap_team.js';
import { day } from '../../data/planner.js';
import { heldRead } from '../kit/act.js';
import { typeWords } from './deals.js';
import { small, usd } from './desk.js';

const kept = CONTRACT_LOG.rows.map(unpackRow);
/** What to ask the league's record for: the site's own season unless contracts here are for a later one. */
export const logArgs = (d, season = d.team.season) => (season > CONTRACT_LOG.season ? { season } : {});
/** {season, rows, readAt, live} for the season contracts are in, or for the one asked, or null when there is no record of it for the league on screen. */
export function contractLog(d, season = d.team.season) {
  const live = heldRead('contractLog', logArgs(d, season))?.data, said = live?.season === season ? { season, rows: live.rows, readAt: live.readAt, live: true } : null;
  const log = said ?? (CONTRACT_LOG.season === season ? { season, rows: kept, readAt: Date.parse(CONTRACT_LOG.readAt), live: false } : null);
  return log && log.rows.some((r) => d.player(r.player)) ? log : null;   // a league none of these players is in has no record here
}
const years = (list, season) => list.map((v, i) => `${usd(v)} in ${season + i}`).join(', ');
const terms = (c, season) => (c ? `${c.type ? `${c.type === 'WW' ? 'Waiver pickup' : typeWords(c.type)}. ` : ''}${years(c.years, season)}` : 'Not recorded');
/** The entries, in the shape the list of moves uses. */
export const contractMoves = (log) => log.rows.map((r) => ({ at: r.at, kind: r.kind, franchiseId: r.team, added: [`p${r.player}`], removed: [], contract: r, log }));
/** His contract as MFL shows it now, for an entry of the season contracts are in: an entry is read in the season it was made in. */
const mflNow = (d, r, log) => (log.season === d.team.season ? d.snapshot.contracts?.rows?.find((c) => c.playerId === r.player) ?? null : null);
/** One entry in one line: who, and what the contract pays after it. */
export const contractLine = (d, r, log, name) => [h('span', null, name, ': ', years(r.now.years, log.season)), nowDiffers(r, log.rows, mflNow(d, r, log)) ? small('MFL shows other terms now') : null];
export function contractWords(d, r, log, name) {
  const { season } = log, now = mflNow(d, r, log);
  return [h('div', null, name), h('dl', { class: 'fo-was' }, h('div', null, h('dt', null, 'Before'), h('dd', null, terms(r.was, season))), h('div', null, h('dt', null, 'After'), h('dd', null, terms(r.now, season)))),
    r.more?.first ? small(`Corrected afterward. First sent in as ${years(r.more.first, season)}.`) : null, r.more?.added ? small('From the league’s records. It was made before the contract log began.') : null,
    r.void ? h('div', null, h('b', null, 'Taken back.'), ' This never took effect.') : null,
    nowDiffers(r, log.rows, now) ? small(`MFL shows ${years(now.salarySchedule.slice(0, now.remainingYears), season)} now. The two don’t match.`) : null];
}
export function logNote(d, log) {
  const { season } = d.team; if (!log) return `${season} extensions, tags, restructures and MYMs aren’t in this list: the league’s contract record isn’t available here. A player’s History shows what is known.`;
  return `Contract moves are from the league’s record, read ${day(easternDay(log.readAt / 1000))}${log.live ? '' : '. Newer ones aren’t here yet: this page isn’t connected to that record'}. ${season === CONTRACT_SEASON ? `${d.teamOf('0008')}’s practice entries from before June 6 are left out. ` : ''}Contract moves before ${CONTRACT_SEASON} aren’t listed here.`;
}
export const CONTRACT_KINDS = KINDS;
