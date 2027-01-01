// May a team cut right now? The league server keeps the one answer (GET /api/cut-window) and this app repeats it: cuts close when Week 17's last game is final and reopen
// only when the commissioner confirms contract rollover (Keith, December 31, 2026). Planning a cut never depends on it.
//   open: nothing to say.   closed or unknown: the server's own title and message, in place of the ways to cut now.
//   A failed read, or a server without the route: the app doesn't block, and the server decides.
//   A copy that reads nothing live can't ask, so once its last finished week is Week 17 it says cuts are closed and never offers one from old data.
import {leagueWide,leagueConnected} from './league_answers.js';
export const OLD_COPY='Cuts are closed. The season in this copy is over, and this copy can’t tell whether cuts have reopened. You can still plan cuts.';
/** The server's answer as this app keeps it: {state, sentence}. Throws when any of it doesn't read as it should. */
export function readCutWindow(b){
 if(!b||typeof b!=='object'||b.ok!==true||!['open','closed','unknown'].includes(b.state))throw new Error('Unexpected answer');
 const title=String(b.title??'').trim(),message=String(b.message??'').trim();
 if(b.state!=='open'&&(!title||!message))throw new Error('Unexpected answer');
 return Object.freeze({state:b.state,sentence:b.state==='open'?'':title+'. '+message});
}
/** Why no cut can be made now, or null. seasonOver: the last finished week in this copy is the season's last. */
export function cutStop(seasonOver=false){
 const said=leagueWide('cutWindow');
 if(said)return said.state==='open'?null:said.sentence;
 return !leagueConnected()&&seasonOver?OLD_COPY:null;
}
