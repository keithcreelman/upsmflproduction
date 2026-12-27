// Why a cut price isn't shown: still loading, under review by the league, or not available. A missing price never reads as free. A price that was read a while
// ago is still shown, and the line under the table says when it was read.
import { heldRead } from '../kit/act.js';
import { leagueAnswer } from '../../data/league_answers.js';
import { timeLabel } from '../../format/index.js';
/** The word that stands in for a missing price, or null when there is one. A price that turns on the week under way gives both answers (cut.either). */
export function cutState(franchiseId, row, read = heldRead('cutPrices'), said = leagueAnswer(franchiseId, 'cutPrices')) {
  if (row.cut.cost !== null && row.cut.cost !== undefined) return null;
  const mine = row.franchiseId === franchiseId; if (mine && said?.players?.[row.id]?.price === null) return 'Under review';
  if (row.cut.either) return `Free or $${row.cut.either.toLocaleString('en-US')}`;
  return mine && !said && read?.state === 'loading' ? 'Loading' : 'Not available';
}
/** Said once, when the league's prices on screen are older than they should be. */
export const oldPrices = (franchiseId, read = heldRead('cutPrices')) => (read?.state === 'stale' && read.data?.franchiseId === franchiseId ? `The league’s cut prices were read at ${timeLabel(read.readAt)} and may be out of date.` : null);
