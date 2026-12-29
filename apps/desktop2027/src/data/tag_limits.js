// Whether a player is under a tag's limits: he can't be tagged again, extended or given an MYM or a preseason multi-year deal until he has gone through the Free Agent
// Auction (league_context_v1.md C8). A trade, a cut, a new pickup and a new season change nothing, so the word "Tag" on a contract doesn't show all of them.
// The league server keeps the one answer (GET /api/tag-locks) and this page repeats it. Nothing here works a tag out from past contracts: history is only for reading.
// Three rules: a contract that says "Tag" is always limited; a player the server is unsure about isn't offered anything; and no answer never means no limits.
// While there is no answer, anyone the league's own contract record has as tagged this season is held for the commissioner, unless MFL's log shows he went through the
// Free Agent Auction after his tag. Going through it is what counts, sold or unsold (ruled 2026-12-28).
import {leagueWide} from './league_answers.js';
import {LEAGUE,BUILT_LEAGUE} from './league_now.js';
import {etDay} from '../live/when.js';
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
export const tagLimit=(id,status,season,league=LEAGUE)=>limitNow(tagAnswer(season),id,status,season,league);
/** limitFrom, and what the contract record says when there is no answer. */
export function limitNow(answer,id,status,season,league=LEAGUE){
 const said=limitFrom(answer,id,status);if(said||answer||season<CONTRACT_SEASON)return said;
 const tag=changesThisSeason(idOf(id)).filter(r=>r.kind==='tag').sort((a,b)=>b.at-a.at)[0];
 return !tag||wentThroughAuction(league,idOf(id),tag.at)?null:{state:'check',why:UNSURE,tagged:false};
}
const POOL=['freeAgent','blindBid','commissioner','expiredRookieAuction','freeAgentAuction'];   // a drop of one of these kinds puts him in the pool; a trade, injured reserve and taxi don't
/**
 * Is there evidence about this player that he went through a Free Agent Auction after his tag? A bid isn't needed. A date that has passed, or the word "FAA" on a contract, is
 * not evidence about him (ruled 2026-12-28). Each copy speaks for its own season's auction: the newest, and the one this build was made with, which keeps last season's moves.
 */
export const wentThroughAuction=(league,id,taggedAt)=>[...new Set([league,BUILT_LEAGUE])].some(copy=>copy&&copy.season>=CONTRACT_SEASON&&showsAuction(copy,id,taggedAt));
/**
 *   won     MFL's log has him won there after the tag
 *   unsold  his last move before the opening day put him in the pool, nothing of his is on that day (its hour isn't kept), and the auction is over
 * false = it doesn't show it, or it can't be told.
 */
function showsAuction(league,id,taggedAt){
 const row=key=>league.calendar?.rows?.find(r=>r.season===league.season&&r.key===key)??null,auction=row('freeAgentAuction'),opens=auction?.start,ends=auction?.end??row('contractDeadline')?.start,read=league.transactions?.snapshotDate;   // read: the day MFL's log was read
 const his=(league.transactions?.rows??[]).flatMap(r=>[r.added?.includes('p'+id)?{at:r.at,kind:r.kind,on:true}:null,r.removed?.includes('p'+id)?{at:r.at,kind:r.kind,on:false}:null]).filter(m=>m&&m.at>taggedAt&&!['ir','taxi'].includes(m.kind));
 if(his.some(m=>m.on&&m.kind==='freeAgentAuction'))return true;
 if(!opens||!ends||ends<opens||!read||read<=ends)return false;
 const day=m=>etDay(m.at*1000);if(his.some(m=>day(m)===opens))return false;
 const last=his.filter(m=>day(m)<opens).sort((a,b)=>a.at-b.at||Number(a.on)-Number(b.on)).at(-1);   // off and on in one second: on
 return Boolean(last&&!last.on&&POOL.includes(last.kind));
}
/** Who is held under one answer, and why, as one string: two answers that hold the same players for the same reasons read the same on every page. */
export const heldBy=answer=>JSON.stringify([...new Set([...Object.keys(answer?.players??{}),...taggedThisSeason()])].sort().map(id=>[id,limitNow(answer,id,null,CONTRACT_SEASON)]).filter(([,l])=>l));
/** Why he can't be extended, or tagged, in the words each page already uses for a contract that says "Tag". */
export const noExtension=l=>l.why;
export const noTag=l=>l.tagged?AGAIN:l.why;
/** Two or three words for a table: 'Auction only' or that the commissioner has to look. */
export const limitWord=l=>l.state==='locked'?'Auction only':CHECK;
