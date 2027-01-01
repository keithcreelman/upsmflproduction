// Who may be on the taxi squad. League rules: docs/league_context_v1.md, B2, T2.4 and G14. The reasons and their order are the league's own
// (worker/src/taxi_rule.js); tests/office_taxi.check.mjs asks both the same questions. Pure: nothing here sends anything.
//
//   Round 2 or later of a UPS Rookie Draft, Round 6 included, in the first three league years, on the original rookie contract.
//   From 2026 a call-up is a scoring week he is active or on injured reserve. After the first, second and third he can go back. The fourth is permanent.
//   The count runs over his whole time on the taxi squad, never one season: weeks from 2026 on add up, and a season that isn't on record can't be guessed.
//   Anyone active or on injured reserve in any scoring week of 2025 is permanent: call-ups weren't tracked that year (taxi_2025.js).
//
// Whatever isn't known is an answer of null, never a yes.
export const TAXI=Object.freeze({callups:3,years:3,max:10,trackedFrom:2026,legacy:2025,rosterMin:27});
export const DEFENSE=Object.freeze(['DL','LB','DB']);
const ORIGINAL=/^rookie(-draft)?$/i;
const NTH=['','first','second','third','fourth'];
export const nth=n=>NTH[n]??n+'th';
export const weekWords=weeks=>weeks.length?(weeks.length>1?'Weeks ':'Week ')+(weeks.length>1?weeks.slice(0,-1).join(', ')+' and '+weeks.at(-1):weeks[0]):'';
/**
 * The scoring weeks that used a call-up. active: [[week, his points that week or null]], the weeks he was in the lineups. uses(week, points): true, false
 * when his NFL team was off, or null when that isn't known (callup_week.js).
 * -> {weeks, unsure}. weeks is null while a week in it isn't known: a short count could call him eligible and price a cut at $0. Four certain ones settle it.
 * Weeks on injured reserve count too, and the lineups never list them: that is sawInjuredReserve below.
 */
export function countedWeeks(active,uses){
 if(!active)return {weeks:null,unsure:[]};
 const sure=[],unsure=[];for(const [week,points] of [...active].sort((a,b)=>a[0]-b[0])){const used=uses(week,points);if(used===null)unsure.push(week);else if(used)sure.push(week);}
 return {weeks:unsure.length&&sure.length<=TAXI.callups?null:sure,unsure};
}
/**
 * Call-ups used before this season: the scoring weeks he was active or on injured reserve, from 2026 or his draft year on. null when one of those seasons
 * isn't on record. history: {season: {playerId: [weeks]}}, whole finished seasons only (scripts/lib/taxi_callups.mjs). Every pick is in it: no weeks is an
 * empty list, a player held for review is null, and one it doesn't list isn't known.
 */
export function earlierCallups(history,id,{season,year}){
 let n=0;for(let y=Math.max(year??TAXI.trackedFrom,TAXI.trackedFrom);y<season;y++){const used=history?.[y]?.[id];if(!Array.isArray(used))return null;n+=used.length;}
 return n;
}
/**
 * Two records of the same finished seasons: saved, made from MFL's weekly pages (scripts/lib/taxi_callups.mjs), and league, the league's own count.
 * -> {history, apart: {id: [{season, saved, league}]}}. Where both have a season and don't name the same weeks for a player, his count there is null: neither is picked.
 */
export function joinHistory(saved,league){
 if(!saved&&!league)return {history:null,apart:{}};
 const history={...saved,...league},apart={},weeks=x=>Array.isArray(x)?[...x].sort((a,b)=>a-b):null;
 for(const y of Object.keys(history)){
  const a=saved?.[y],b=league?.[y];if(!a||!b)continue;
  history[y]=Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(id=>{const one=weeks(a[id]),two=weeks(b[id]),same=JSON.stringify(one)===JSON.stringify(two);if(!same)(apart[id]??=[]).push({season:Number(y),saved:one,league:two});return [id,same?one:null];}));
 }
 return {history,apart};
}
/** Call-ups certainly used: the sum of the counts that are known. An unknown one adds nothing here and leaves `most` unknown. */
export const atLeast=(...counts)=>counts.filter(Number.isInteger).reduce((a,b)=>a+b,0);
/** The same number as the two rules below read it: 0 when he has no earlier season to count, null when it wasn't given. */
export const carried=(earlier,season,year)=>season<=Math.max(year,TAXI.trackedFrom)?0:Number.isInteger(earlier)?earlier:null;
/**
 * o: {season, round, year, contractStatus, weeks, unsure: countedWeeks() of this season's lineups, unscored: finished weeks whose lineups
 *     aren't here, sawInjuredReserve: a week on injured reserve may be missing from weeks, active2025: true | false | null, draftKnown,
 *     earlier: call-ups used in earlier seasons (earlierCallups), apart: the seasons whose two records differ for him (joinHistory), firstTime: a rookie who has never been on the taxi squad, after the contract deadline}
 * -> {eligible: true | false | null, reason, text, detail, least, most}. least and most: call-ups used, between the two. least is null without this season's lineups, most when it can't be said.
 */
export function taxiVerdict(o){
 const {season,round,year}=o,weeks=o.weeks??null,past=carried(o.earlier,season,year??season),least=!weeks&&past===null?null:atLeast(weeks&&weeks.length,past),most=!weeks||past===null||o.sawInjuredReserve||!Number.isInteger(o.unscored)?null:least+o.unscored,used={least,most,earlier:past};
 const no=(reason,text,detail='')=>({eligible:false,reason,text:'Not eligible · '+text,detail,...used}),unknown=(reason,detail)=>({eligible:null,reason,text:'Eligibility can’t be confirmed',detail,...used});
 if(o.draftKnown===false)return unknown('draft_unreadable','The UPS Rookie Draft record isn’t available here.');
 if(!round||!year)return no('not_ups_pick','not a UPS Rookie Draft pick');
 if(round===1)return no('round_1','Round 1 selection','First-round picks stay on the active roster.');
 if(season-year>=TAXI.years)return no('window_ended','taxi window ended','Drafted in '+year+'. A pick can be on the taxi squad in his first three league years.');
 if(!o.contractStatus)return unknown('contract_unreadable','His contract isn’t available here.');
 if(!ORIGINAL.test(o.contractStatus))return no('released','released','He was let go after the draft or signed a new deal. Picking him up again doesn’t bring it back.');
 const before=year<=TAXI.legacy?o.active2025??null:false;
 if(before===true)return no('legacy_2025','active during 2025 (legacy promotion)','He was active or on injured reserve in a 2025 scoring week, before call-ups were tracked. That counts as permanent.');
 if(least>TAXI.callups)return no('permanently_promoted','permanently promoted after three temporary call-ups','Active in '+(o.unsure?.length?'at least ':'')+least+' scoring weeks '+(past?'since '+Math.max(year,TAXI.trackedFrom):'this season')+'. The fourth one was permanent.');
 if(before===null)return unknown('legacy_unreadable','Whether he was active during 2025 isn’t on record here.');
 if(past===null&&o.apart?.length)return unknown('counts_differ',apartWords(o.apart));
 if(past===null)return unknown('earlier_unreadable','His call-ups in earlier seasons count too, and they aren’t on record here.');
 if(!weeks&&o.unsure?.length)return unknown('team_that_week','He was active in '+weekWords(o.unsure)+' with no points, and which NFL team he was on then isn’t on record here. A week his team was off uses no call-up.');
 if(!weeks)return unknown('callups_unreadable','His call-ups this season aren’t available here.');
 if(o.sawInjuredReserve)return unknown('ir_weeks','He has been on injured reserve this season. Those weeks count as call-ups too, and which ones they were isn’t on record here.');
 if(most===null||most>TAXI.callups)return unknown('unscored','A finished week’s lineups aren’t here yet, and it could be his fourth call-up.');
 if(o.firstTime)return unknown('first_time_late','He has never been on the taxi squad this season. The league hasn’t settled whether a rookie can go there for the first time after the contract deadline.');
 return {eligible:true,reason:'eligible',text:'Eligible · '+(TAXI.callups-most)+' of '+TAXI.callups+' call-ups left',detail:'',...used};
}
const shown=(weeks,none)=>weeks===null?none:weeks.length?weekWords(weeks):'none';
export const apartWords=list=>list.map(x=>'The league and MFL’s weekly pages count his '+x.season+' call-ups differently. The league has '+shown(x.league,'no settled count')+'; MFL’s weekly pages show '+shown(x.saved,'weeks that can’t be settled')+'.').join(' ')+' Until that is settled, how many he has used isn’t certain.';
/** Why a cut that depends on the count has no price. */
export const APART_CUT='The league and MFL’s weekly pages count his call-ups differently, and the price depends on it.';
/** Call-ups used in words: "2 of 3 call-ups used (Weeks 11 and 12)", or null when it can't be said. */
export const usedWords=(v,weeks)=>v.most===null||v.most!==v.least||v.least>TAXI.callups?null:v.least+' of '+TAXI.callups+' call-ups used'+(weeks?.length||v.earlier?' ('+[v.earlier?v.earlier+' before this season':'',weeks?.length?weekWords(weeks):''].filter(Boolean).join(', ')+')':'');
/**
 * Whether there is room for him, apart from whether he is eligible. squad: {active, taxi, defenders: on the taxi squad now}.
 * -> {ok, why, note}. The taxi squad holds ten at most, at least one of them a defender; the active roster needs 27.
 */
export function taxiRoom(squad,pos){
 const after=squad.taxi+1,defended=squad.defenders>0||DEFENSE.includes(pos);
 if(squad.taxi>=TAXI.max)return {ok:false,why:'The taxi squad is full: '+squad.taxi+' of '+TAXI.max+'.'};
 if(squad.active<=TAXI.rosterMin)return {ok:false,why:'The active roster has '+squad.active+' players, and '+TAXI.rosterMin+' is the fewest allowed.'};
 if(after>=TAXI.max&&!defended)return {ok:false,why:'He would be the tenth player on the taxi squad with no defender there. One of the ten has to be a defensive player; kickers and punters don’t count.'};
 return {ok:true,why:'',note:defended?'':'The taxi squad needs a defensive player too. It has none.'};
}
