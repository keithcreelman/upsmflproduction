// The approved contract history, for the private build only. Two files made by scripts/contract_history_private.py from the approved v3.2 package:
//   owner_book.txt            every player's contracts, for the player page (src/data/contract_history_book.js). No owner's name, no open case.
//   commissioner_review.json  open questions, evidence and rulings. It goes into the server file and nowhere else (hosted-live/read_relay.js).
// Each is held to its exact digest, so the build stops when either has changed. They are kept outside this public repository.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {CONTRACT_HISTORY_PIN} from './contract_history_pin.mjs';
import {proveSalarySources} from './salary_sources.mjs';
export const CONTRACT_HISTORY_PATH='js/data/contract_history_book.js';
const refuse=why=>{throw Error('Contract history refused: '+why);},sha=b=>createHash('sha256').update(b).digest('hex');
/** dir: the private folder that holds both files, and the evidence for where each salary comes from. -> {book, review}, as text. */
export function readContractHistory(dir,pin=CONTRACT_HISTORY_PIN){
 if(!dir)refuse('the private folder is required; use UPS_CONTRACT_HISTORY');
 const read=(name,want)=>{let b;try{b=fs.readFileSync(path.join(dir,name));}catch{refuse(name+' isn’t there');}if(sha(b)!==want)refuse(name+' isn’t the approved one');return b.toString('utf8');};
 const book=read('owner_book.txt',pin.book),review=read('commissioner_review.json',pin.review);
 if(JSON.parse(book.slice(0,book.indexOf('\n'))).version!==pin.version||JSON.parse(review).version!==pin.version)refuse('version');
 proveSalarySources(dir,book,pin.evidence);      // every salary credits the record that states it, or nothing is built
 return {book,review};
}
/** Text inside single quotes: nothing in it can end the string or the line. */
export const quoted=t=>"'"+t.replace(/[\\'\n\r\u2028\u2029]/g,c=>c==='\\'||c==="'"?'\\'+c:c==='\n'?'\\n':'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))+"'";
export const contractHistoryModule=({book})=>'export const CONTRACT_HISTORY_TEXT = '+quoted(book)+';\n';
const EMPTY='const CONTRACT_REVIEW = null;\n';
/** The server file with the review in it. Refused unless its one empty place is there. */
export function withReview(server,{review}){if(server.split(EMPTY).length!==2)refuse('the server file has no place for the review');return server.replace(EMPTY,()=>'const CONTRACT_REVIEW = '+quoted(review)+';\n');}
/** A few long pieces of the review, to prove no file a page can load holds any of it. */
export const reviewMarks=({review})=>{const r=JSON.parse(review);return [...r.items.map(i=>'"'+i.id+'"'),...r.errors.map(e=>'"'+e.id+'"'),...r.tags.flatMap(t=>['"'+t.id+'"',t.why.slice(0,60)]),...Object.keys(r.rulings).map(k=>'"'+k+'"'),...Object.values(r.rulings).map(x=>x.text.slice(0,60))].filter(t=>t.length>7);};
/**
 * Does this history fit the season being played? facts: the text of src/data/contract_facts.js, which names the log the player page reads. log: that log's own text, or null.
 * -> {refuse, notes}. refuse: it would show something wrong, so nothing is built. notes: something isn't there yet. The page says so itself (the season reads "Not yet
 * reviewed", from MFL's own record), so an unfinished review never holds up the rest of the site. See CONTRACT_HISTORY_CLOSEOUT.md
 */
export function historyFit(book,season,facts,log){
 const {last}=JSON.parse(book.split('\n',1)[0]),notes=[];
 if(!Number.isInteger(last)||last>=season)return {refuse:'the contract history claims the '+season+' season, which is still being played',notes};
 if(last<season-1)notes.push((last+1===season-1?'The '+(season-1)+' season hasn’t':'The '+(last+1)+' to '+(season-1)+' seasons haven’t')+' been reviewed into the contract history yet. The player page marks what is missing.');
 if(log===null||!log.includes('CONTRACT_LOG=Object.freeze({season:'+season+',')||!facts.includes("'./contract_log_"+season+".js'"))notes.push('The player page doesn’t have the '+season+' contract log yet, so it can’t list what was changed this season.');
 return {refuse:null,notes};
}
