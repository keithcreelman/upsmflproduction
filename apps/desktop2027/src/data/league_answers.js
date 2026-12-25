// What the league itself said about the signed-in owner's team, when this copy could ask it. The page's live session supplies it (components/kit/act.js);
// without one, and for every other team, the answer is null and this site's own figures stand.
let source=null;
/** f(name, args) -> the data already read under that name in src/live/reads.js, or null. Nothing is asked here. */
export const setLeagueAnswers=f=>{source=f;};
/** One answer, only when it is about this team. */
export const leagueAnswer=(franchiseId,name,args={})=>{const d=source?.(name,args)??null;return d&&d.franchiseId===franchiseId?d:null;};
/** An answer about the whole league or one player, whichever team is on screen. */
export const leagueWide=(name,args={})=>source?.(name,args)??null;
const dollars=n=>'$'+n.toLocaleString('en-US');
/** Whose number is shown: '' for this site's own, otherwise that it is the league's, and what this site had when the two differ. */
export const priceNote=(league,own,each='')=>'This is the league’s price.'+(own===null||own===undefined||own===league?'':' This site had worked out '+dollars(own)+each+'.');
/** A cut price: the league's when it has one. `own` keeps this site's figure. A price the league hasn't settled is not known, whatever this site worked out. */
export function leagueCut(own,said){
 if(!said)return own;
 if(said.price===null)return {...own,cost:null,own:own.cost,why:'The league hasn’t confirmed this price yet.'+(own.cost===null?'':' This site works it out as '+dollars(own.cost)+'.')};
 return said.price===own.cost?{...own,own:own.cost}:{...own,cost:said.price,own:own.cost,why:priceNote(said.price,own.cost)};
}
