// How many chances a rate needs before it is ranked: so many a week over the weeks shown, up to a ceiling. The one place for these numbers. Approved December 30, 2026 as adjustable,
// provisional defaults, so a ceiling may change. A rate is what this covers: completion rate, yards a throw, a run or a target, catch rate, EPA, success. PPG and shares keep half the weeks.
// A running back's targets, field goals and punts haven't been ruled on; theirs stay beside those statistics (player_stats.js).
export const RATE_LEAST = Object.freeze({
  QB: Object.freeze({ field: 'pass_att', unit: 'throws', week: 15, most: 210 }), RB: Object.freeze({ field: 'rush_att', unit: 'rushes', week: 7, most: 98 }),
  WR: Object.freeze({ field: 'targets', unit: 'targets', week: 3.5, most: 49 }), TE: Object.freeze({ field: 'targets', unit: 'targets', week: 2.5, most: 35 }),
});
/** The least for a position over so many weeks. part: the share of it an owner chose; 0 is any number. null for a position without one. */
export const rateLeast = (pos, weeks, part = 1) => { const r = RATE_LEAST[pos]; return r ? Math.ceil(Math.min(r.week * weeks, r.most) * part) : null; };
/** What an owner can choose: all of it, or less. */
export const RATE_PARTS = Object.freeze([1, 0.75, 0.5, 0.25, 0]);
