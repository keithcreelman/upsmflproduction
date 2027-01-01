// The weeks MFL gave a player 0.0 although he never got on the field: he dressed and had no snap on offense, defense or special teams. MFL shows 0.0 for that and for
// a game he played without scoring, so a zero alone doesn't say which it was. Every 0.0 in the weeks below was compared with the NFL snap counts the league already
// keeps (read December 27, 2026: 2,587 zeros, 2,585 with a snap, 1 without one, 1 with no snap count to check). Pure data. A week after `through` hasn't been checked.
export const NO_SNAPS = Object.freeze({
  2026: Object.freeze({ through: 14, zeros: 2587, played: 2585, none: Object.freeze({ '9064': Object.freeze([1]) }), unknown: Object.freeze({ '17765': Object.freeze([13]) }) }),
});
/** Whether a 0.0 is confirmed as a game he never entered. */
export const neverPlayed = (season, id, week) => Boolean(NO_SNAPS[season]?.none[id]?.includes(week));
