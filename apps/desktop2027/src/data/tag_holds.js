// Players whose tag waits on a commissioner ruling: { player id: why, in words an owner can read }. None since December 27, 2026, when it was ruled that an extension made
// by another team doesn't by itself keep a player from being tagged (league_context_v1.md T3.5: only one by the same owner in the year he is tagged does). The seven it was
// asked about were checked against every other condition first. While the list is empty, no page has a place for a player awaiting review.
export const TAG_HOLDS = Object.freeze({});
export const ANY_HELD = Object.keys(TAG_HOLDS).length > 0;
/** Why his tag is waiting, or null. */
export const tagHold = (row) => TAG_HOLDS[row.id] ?? null;
