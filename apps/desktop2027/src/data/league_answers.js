// What the league itself said about the signed-in owner's team, when this copy could ask it. The page's live session supplies it (components/kit/act.js);
// without one, and for every other team, the answer is null and this site's own figures stand.
let source=null;
/** f(name, args) -> the data already read under that name in src/live/reads.js, or null. Nothing is asked here. */
export const setLeagueAnswers=f=>{source=f;};
/** Whether this page can ask the league anything at all. A copy that can't is only as new as the day it was made. */
export const leagueConnected=()=>source!==null;
/** One answer, only when it is about this team. */
export const leagueAnswer=(franchiseId,name,args={})=>{const d=source?.(name,args)??null;return d&&d.franchiseId===franchiseId?d:null;};
/** An answer about the whole league or one player, whichever team is on screen. */
export const leagueWide=(name,args={})=>source?.(name,args)??null;
/**
 * What a season's cap is already charged, as the league has it for the signed-in owner's own team: {id, total, complete, waiting, unpriced[], held[], rows[]}, or null when
 * nobody here can know (not read yet, signed out, or another team: the league shows each owner only their own). One place, so every page subtracts the same charges.
 */
export const chargesFor=(franchiseId,season)=>{const d=leagueAnswer(franchiseId,'nextSeason');return d?.season===season?d.teams?.find(t=>t.id===franchiseId)??null:null;};
/** Whether every charge so far has an amount. Without that a total is only the least it can be. */
export const chargesSettled=c=>Number.isFinite(c?.total)&&c.complete===true&&!c.waiting;
const dollars=n=>'$'+n.toLocaleString('en-US');
/** Whose number is shown: '' for this site's own, otherwise that it is the league's, and what this site had when the two differ. */
export const priceNote=(league,own,each='')=>'This is the league’s price.'+(own===null||own===undefined||own===league?'':' This site had worked out '+dollars(own)+each+'.');
/** A cut price: the league's when it has one. `own` keeps this site's figure. A price the league hasn't settled is not known, whatever this site worked out. */
export function leagueCut(own,said){
 if(!said)return own;
 if(said.price===null)return {...own,cost:null,own:own.cost,why:'The league hasn’t confirmed this price yet.'+(own.cost===null?'':' This site works it out as '+dollars(own.cost)+'.')};
 return said.price===own.cost?{...own,own:own.cost}:{...own,cost:said.price,own:own.cost,why:priceNote(said.price,own.cost)};
}
