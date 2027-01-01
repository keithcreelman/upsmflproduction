// May a team cut right now? The league server keeps the one answer (GET /api/cut-window) and this app repeats it: cuts close when Week 17's last game is final and reopen
// only when the commissioner confirms contract rollover (ruled December 31, 2026). Planning a cut never depends on it.
//   open: nothing to say.   closed or unknown: the server's own title and message, in place of the ways to cut now.
//   No answer (not read yet, a failed read, or a server without the route): a connected page puts cuts on hold and says why. It never offers a cut it can't check.
//   An "open" answer whose latest re-read failed is no answer. A "closed" or "on hold" answer stays in force until a newer one arrives.
//   A copy that reads nothing live can't ask, so once its season's last week is finished it says cuts are closed and never offers one from old data.
import {leagueWide,leagueConnected} from './league_answers.js';
export const OLD_COPY='Cuts are closed. The season in this copy is over, and this copy can’t tell whether cuts have reopened. You can still plan cuts.';
export const CHECKING='Cuts are on hold while this page checks whether they’re open. You can still plan cuts.';
export const NO_ANSWER='Cuts are on hold. This page can’t check whether they’re open. You can still plan cuts.';
/** The server's answer as this app keeps it: {state, sentence}. Throws when any of it doesn't read as it should. */
export function readCutWindow(b){
 if(!b||typeof b!=='object'||b.ok!==true||!['open','closed','unknown'].includes(b.state))throw new Error('Unexpected answer');
 const title=String(b.title??'').trim(),message=String(b.message??'').trim();
 if(b.state!=='open'&&(!title||!message))throw new Error('Unexpected answer');
 return Object.freeze({state:b.state,sentence:b.state==='open'?'':title+'. '+message});
}
let standing=null;
/** f() -> how the read of the cut status stands now: {state, failed}. The page's live session supplies it (components/kit/act.js). */
export const setCutReading=f=>{standing=f;};
/** Why no cut can be made now, or null. seasonOver: this copy's season is finished (row.seasonOver from the team), used only when nothing live can be read. */
export function cutStop(seasonOver=false){
 const said=leagueWide('cutWindow');
 if(said&&said.state!=='open')return said.sentence;
 if(!leagueConnected())return said?null:seasonOver?OLD_COPY:null;
 const read=standing?.()??null;
 if(said&&!read?.failed)return null;
 return !read||read.state==='loading'?CHECKING:NO_ANSWER;
}
