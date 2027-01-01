// Who can be tagged and what each tag would cost, from the league data the page has. Pure data, no page code; nothing here can send anything.
//
// The price rules are in tag_prices.js, the deadline averages in tag_baseline_2026.js. The rank is by points over Weeks 1 to 17
// (the league's tag process document, and what the 2026 prices used), so it isn't final until Week 17 is.
// `everyone` in the league data holds every week MFL scored. Without it only weeks on a UPS active roster are known, and the answer says so.
import {TAG_BASELINE_2026} from './tag_baseline_2026.js';
import {bandPrices,pointsRanks,tagPrice,tagGroup,tagSide,TAG_BANDS} from './tag_prices.js';
const BASELINES=[TAG_BASELINE_2026];
const LAST_WEEK=17;   // the written rule: “the final Week 1- Week 17 … UPS Scoring Rank (Total Points) from the prior season”
/** What an owner reads about an expiring rookie, on every page (ruled Dec 9, 2026). */
export const ROOKIE_TAG='His rookie contract is ending. He can be tagged, but an extension is almost always the better option, so no tag price is estimated.';
const boards=new WeakMap();
/** The league-wide part, worked out once for a set of league data: {cycle, baseline, prices, ranks, through, final, everyWeek}. cycle: the season the tags are for. */
export function tagBoard(snapshot,cycle){
 if(!boards.has(snapshot))boards.set(snapshot,new Map());
 const kept=boards.get(snapshot);
 if(!kept.has(cycle))kept.set(cycle,build(snapshot,cycle));
 return kept.get(cycle);
}
function build(s,cycle){
 const baseline=BASELINES.find(b=>b.season===cycle-1&&b.status==='APPROVED')??null;
 let ranks=null,through=null,everyWeek=false;
 if(s.season===cycle-1&&s.playerScores?.rows?.length&&s.playerScores.throughWeek>0){
  everyWeek=!!s.everyone?.rows?.length&&s.everyone.throughWeek>=Math.min(LAST_WEEK,s.playerScores.throughWeek);
  const from=everyWeek?s.everyone:s.playerScores,people=new Map([...(s.market?.rows??[]),...(s.transactions?.players??[]),...(s.rosters?.rows??[])].map(p=>[p.playerId,p]));
  through=Math.min(LAST_WEEK,from.throughWeek);
  ranks=pointsRanks(from.rows.map(r=>{
   const weeks=r.weeks.slice(0,through).filter(v=>v!==null),who=people.get(r.playerId);
   return {id:weeks.length?r.playerId:null,position:who?.position,name:who?.name,points:weeks.reduce((n,v)=>n+Math.round(v*10),0)/10};
  }));
 }
 return Object.freeze({cycle,baseline,averages:new Map((baseline?.rows??[]).map(r=>[r.id,r])),prices:baseline?bandPrices(baseline.rows):null,ranks,through,final:through===LAST_WEEK,everyWeek});
}
/**
 * One player. who: {id, position, kind:'vet'|'rookie'|'tag'|null, gaps?}
 * -> {ok:true, price, atLeast, rank, band, bandPrice, floor, from, average, side, why, notes[]}   atLeast: the price could only be higher
 * -> {ok:false, side, why}   price null: never shown as $0
 */
export function tagEstimate(board,who){
 const side=tagSide(who.position),no=why=>({ok:false,price:null,side,why});
 if(!side)return no('His position isn’t known.');
 if(who.kind==='tag')return no('He was tagged last time, so he goes to the auction.');
 if(who.kind==='rookie')return no(ROOKIE_TAG);
 if(!board.baseline)return no('The averages from the '+(board.cycle-1)+' contract deadline aren’t here yet.');
 const recorded=board.averages.get(who.id)??null,average=recorded?.average??null,ranked=board.ranks?.get(who.id)??null,kicker=tagGroup(who.position)==='PK';
 const r=tagPrice({position:who.position,rank:kicker?1:ranked?ranked.rank:null,average,prices:board.prices});
 if(!r)return no('The price can’t be worked out.');
 // Without a full rank the lowest price at the position is the least it can be; with every week known, no points means he didn't play.
 const atLeast=!kicker&&!ranked&&!board.everyWeek,notes=[];
 if(atLeast)notes.push('His points rank isn’t known here, so the price could be higher.');
 else if(!kicker&&!board.everyWeek&&(who.gaps===null||who.gaps>0))notes.push('Some of his weeks aren’t counted here, so his rank may be off.');
 if(who.kind===null)notes.push('MFL no longer lists his old contract, so check that it wasn’t a rookie contract.');
 return {ok:true,price:r.price,atLeast,rank:ranked?.rank??null,through:board.through,tied:ranked?.tied??false,group:r.group,band:r.band,bandPrice:r.bandPrice,floor:r.floor||null,from:r.from,average,side,notes,why:reason(r,ranked,kicker,board)};
}
const bandWords=(group,i)=>{const b=TAG_BANDS[group][i];return b.to===null?'ranks '+b.from+' and lower':'ranks '+b.from+' to '+b.to;};
function reason(r,ranked,kicker,board){
 if(r.from==='floor')return '110% of his average annual value at the '+(board.cycle-1)+' contract deadline.';
 if(kicker)return r.floor?'His average annual value at the '+(board.cycle-1)+' contract deadline plus $1,000.':'The lowest price. He wasn’t under contract at the '+(board.cycle-1)+' deadline.';
 return ranked?'The '+r.group+' price for '+bandWords(r.group,r.band)+'.':board.everyWeek?'The lowest '+r.group+' price. He has no points rank.':'The lowest '+r.group+' price.';
}
/** The price list: [{group, side, rows:[{words, price}]}]. Kickers and punters have a rule instead of a price. */
export const tagPriceList=board=>!board.prices?[]:Object.keys(TAG_BANDS).map(group=>({group,side:tagSide(group),
 rows:TAG_BANDS[group].map((b,i)=>({words:group==='PK'?'Everyone':b.to===null?'Rank '+b.from+' and lower':'Rank '+b.from+' to '+b.to,price:group==='PK'?null:board.prices[group][i]||null}))}));
/** One sentence on how firm the prices are. */
export const tagBasis=board=>!board.baseline||!board.ranks?'Prices aren’t available here for these tags yet.'
 :'Estimates: ranks count points in Weeks 1 to '+board.through+(board.everyWeek?'':', only weeks on a UPS active roster')+(board.final?'':'. The league’s tag rule uses Weeks 1 to '+LAST_WEEK+', so a rank and its price can still change')+'. The league sets the final price.';
/** Prices put tied players in name order, so one tied across a price line can be priced a line lower: that is said. */
export const tiedBelow=({tag})=>tag.tied&&tag.band>0&&TAG_BANDS[tag.group][tag.band].from===tag.rank?'He is tied on points with '+tag.group+' '+(tag.rank-1)+', which has the higher price. Ties go in name order.':null;
/** How his price was reached, in the words the estimate gives: the rank it reads, the rule that set it, a tie, and anything still open. */
export const priceReasons=row=>row.tag?[row.tag.rank&&!['PK','PN'].includes(row.pos)?row.tag.group+' '+row.tag.rank+' in points'+(row.tag.through?', Weeks 1 to '+row.tag.through:'')+'.':null,row.tag.why,tiedBelow(row),...(row.tag.notes??[])].filter(Boolean).join(' '):'';
