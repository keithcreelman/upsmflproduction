// Whether a player is under a tag's limits: he can't be tagged again, extended or given an MYM or a preseason multi-year deal until he has gone through the Free Agent
// Auction (league_context_v1.md C8). A trade, a cut, a new pickup and a new season change nothing, so the word "Tag" on a contract doesn't show all of them.
// The league server keeps the one answer (GET /api/tag-locks) and this page repeats it. Nothing here works a tag out from past contracts: history is only for reading.
// Three rules: a contract that says "Tag" is always limited; a player the server is unsure about isn't offered anything; and no answer never means no limits.
// While there is no answer, anyone the league's own contract record has as tagged this season is held for the commissioner, unless he was won at auction since.
import {leagueWide} from './league_answers.js';
import {changesThisSeason,taggedThisSeason} from './contract_facts.js';
import {CONTRACT_SEASON} from './contract_log.js';
export const CHECK='Needs a commissioner check';
const KEEP='A tagged player can’t be extended.',AGAIN='He was tagged last time, so he goes to the auction.',UNSURE=CHECK+'. The league can’t tell whether his tag limits still apply.';
export const idOf=v=>String(v??'').replace(/^0+(?=\d)/,'');
/**
 * The server's answer as this site keeps it: {season, players: {id: {state: 'locked'|'check', why}}}. Throws when any of it doesn't read as it should.
 * unclear and unreadable are one thing to an owner: somebody has to look. Which tags the league never recorded is the commissioner's business and isn't kept.
 */
export function readTagLocks(b,season){
 const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 if(!object(b)||b.ok!==true||Number(b.season)!==Number(season)||!object(b.players))throw new Error('Unexpected answer');
 return {season:Number(b.season),players:Object.fromEntries(Object.entries(b.players).map(([id,p])=>{
  if(!/^\d{1,7}$/.test(id)||!object(p)||!['locked','unclear','unreadable'].includes(p.state))throw new Error('Unexpected answer');
  const why=String(p.reason??'').replace(/\s*\(§[^)]*\)/g,'').replace(/'/g,'’').replace(/\ba Mid-Year Multi\b/g,"an MYM").replace(/Mid-Year Multi/g,"MYM").trim();
  return [idOf(id),p.state==='locked'?{state:'locked',why:why||KEEP}:{state:'check',why:UNSURE}];}))};
}
/** One player against one answer. status: his contract's type, or null. -> null when nothing limits him, or {state: 'locked'|'check', why, tagged}. tagged: his contract itself says so. */
export function limitFrom(answer,id,status){
 if(/^tag$/i.test(String(status??'').trim()))return {state:'locked',why:KEEP,tagged:true};
 const p=answer?.players[idOf(id)];return p?{...p,tagged:false}:null;
}
/** The same, by what the league last said. An answer about another season isn't used. */
export const tagAnswer=season=>{const d=leagueWide('tagLocks');return d&&(season===undefined||d.season===season)?d:null;};
export const tagLimit=(id,status,season)=>limitNow(tagAnswer(season),id,status,season);
/** limitFrom, and what the contract record says when there is no answer. A contract won at the Free Agent Auction ("FAA") is after his tag, so it clears him. */
export const limitNow=(answer,id,status,season)=>limitFrom(answer,id,status)??(!answer&&season>=CONTRACT_SEASON&&!/\bFAA\b/.test(String(status??''))&&changesThisSeason(idOf(id)).some(r=>r.kind==='tag')?{state:'check',why:UNSURE,tagged:false}:null);
/** Who is held under one answer, and why, as one string: two answers that hold the same players for the same reasons read the same on every page. */
export const heldBy=answer=>JSON.stringify([...new Set([...Object.keys(answer?.players??{}),...taggedThisSeason()])].sort().map(id=>[id,limitNow(answer,id,null,CONTRACT_SEASON)]).filter(([,l])=>l));
/** Why he can't be extended, or tagged, in the words each page already uses for a contract that says "Tag". */
export const noExtension=l=>l.why;
export const noTag=l=>l.tagged?AGAIN:l.why;
/** Two or three words for a table: 'Auction only' or that the commissioner has to look. */
export const limitWord=l=>l.state==='locked'?'Auction only':CHECK;
