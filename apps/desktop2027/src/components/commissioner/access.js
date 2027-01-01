// The one gate in front of every commissioner page, count, window and answer. Closed unless src/live/commissioner.js says the person signed in is the
// commissioner right now. When that stops being true everything opened or read behind the gate is closed and forgotten before anything else is drawn.
import {resetEvents} from '../../core/events.js';
let source=null;const told=new Set(),windows=new Set(),forget=new Set();
export const isCommissioner=()=>{try{return source?.proven()===true;}catch{return false;}};
/** c: from createCommissioner, or null in a copy that has no sign-in. */
export function useCommissioner(c){
 source=c;
 c?.subscribe(()=>{if(!isCommissioner())shut();told.forEach(fn=>fn(isCommissioner()));});
 if(!isCommissioner())shut();
}
function shut(){for(const w of [...windows]){windows.delete(w);w.setBusy(false);w.close('signed_out');}forget.forEach(fn=>fn());resetEvents();}
export const onCommissioner=fn=>{told.add(fn);return ()=>told.delete(fn);};
/** A window opened here closes with the sign-in. open() -> what openDialog gives back. Nothing opens for anyone else. */
export function windowFor(open){if(!isCommissioner())return null;const w=open();if(w){windows.add(w);for(const x of windows)if(!x.layer.isConnected)windows.delete(x);}return w;}
/** Something kept in memory for the commissioner: forgotten with the sign-in. */
export const forgetWith=fn=>{forget.add(fn);};
