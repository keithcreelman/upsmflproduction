// Facts and research are kept apart on Draft Night. A fact is on record: a pick, a trade, a score, a count. A research metric is worked out by a rule somebody
// chose, so it says so wherever it's shown, says how much it's based on, and gives way to "Not enough history" below its minimum.
import { RANK_WEEKS } from '../../data/pick_ranks.js';

export const RESEARCH = Object.freeze({ name: 'UPS research metric', status: 'definition pending Advanced Analytics validation', few: 'Not enough history' });
/** The least each metric needs. rank: scoring weeks in the three seasons. record: finished picks behind any one line, the owner's or the league's. */
export const MINIMUM = Object.freeze({ rank: RANK_WEEKS, record: 5 });
