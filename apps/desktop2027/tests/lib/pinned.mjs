// The league files a test reads are the pinned ones in this repository's git history. Everything is read before the first test starts, and a copy without that
// history (an archive, a shallow clone) stops at once and says why, instead of passing its tests and failing after they end.
import {readRooms} from '../../scripts/lib/live_rooms_snapshot.mjs';
import {readPinnedProjection} from '../../scripts/lib/hosted_snapshot.mjs';
const why=e=>Error('The pinned league files can’t be read, so nothing in this file was tested. They come from this repository’s git history: run it in a full git checkout, not an exported copy. '+(String(e?.stderr??'').trim()||e.message));
/** {rooms, league}: the 2026 auctions and draft, and the season's own snapshot. */
export async function pinned(app,{league=false}={}){
 try{return {rooms:readRooms(app),league:league?await readPinnedProjection(app):null};}catch(e){throw why(e);}
}
