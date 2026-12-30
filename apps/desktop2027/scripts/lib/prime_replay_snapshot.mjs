// The finished week the Prime Time demonstration plays back, for the private build only (src/data/prime_replay.js). captures/prime_replay.json is checked against its pinned digest.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PRIME_REPLAY_PIN} from './prime_replay_pin.mjs';
export const PRIME_REPLAY_PATH='js/data/prime_replay.js';
export function readPrimeReplay(pin=PRIME_REPLAY_PIN){
 const bytes=readFileSync(new URL('../../captures/prime_replay.json',import.meta.url));if(createHash('sha256').update(bytes).digest('hex')!==pin.sha256)throw Error('Prime Time replay refused: the saved week differs from the pinned one');
 const book=JSON.parse(bytes.toString('utf8'));if(book.schema!==1||book.week!==pin.week||Object.keys(book.games).length<1)throw Error('Prime Time replay refused: format');return book;
}
/** Text, so the browser reads it only when the demonstration or a play-by-play breakdown is opened. */
export const primeReplayModule=book=>"export const PRIME_REPLAY_TEXT = '"+JSON.stringify(book).replace(/[\\'\u2028\u2029]/g,c=>c==='\\'||c==="'"?'\\'+c:'\\u'+c.charCodeAt(0).toString(16))+"';\n";
