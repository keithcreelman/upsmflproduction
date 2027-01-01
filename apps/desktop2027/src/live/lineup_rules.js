// Lineup rules for Game Day, all in one import. Pure: no page, no network, nothing saved, nothing sent.
//   lineup_core.js     the spots and limits of every season, and the best legal set of players
//   lineup_check.js    what is wrong with a lineup, who is locked, Optimal Lineup
//   lineup_changes.js  the suggestion as changes to accept or decline, and what any choice adds up to
//   lineup_draft.js    the one draft both lineup views share, checking it again, and the last check before sending
//   lineup_weeks.js    Weeks Ahead coverage, and the best lineup of a finished week
// The shared input, ctx: {players, games, week, currentWeek, now, submitted, projected(id), injury(id), injuriesKnown, rules}.
//   players: the whole roster, taxi squad and injured reserve included: [{id, name, pos, status: 'active' | 'taxi' | 'ir', nflTeam, bye}]
//   games: {NFL team: {status, kickoff in seconds}}, or null when they didn't load. submitted: the ids MFL has as starters now.
export { rulesFor, rulesFromSettings, CURRENT_RULES, groupOf, positionsFit, arrangeByKickoff } from './lineup_core.js';
export { checkLineup, optimalLineup, playerLock, projectedOf, unlikelyToPlay, listedOut, listingText } from './lineup_check.js';
export { noticeDeadline, noticeOf, outViolation, listingRule } from './lineup_notice.js';
export { suggestionChanges, applyChanges } from './lineup_changes.js';
export { createDrafts, startDraft, stage, undo, canUndo, discard, compareDraft, countChanges, clearUnlocked, putPlayer, choicesForSlot, swapsForSlot, heldFromSlot, slotChanges, changePairs, undoChange, revalidate, rebase, copyLineup, readyToSend } from './lineup_draft.js';
export { weekCoverage, weeksAhead, laterListing, hindsight } from './lineup_weeks.js';
