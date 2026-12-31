// Players › Browse: the starting lists and their rules, the filters, the column sets, how rows sort, and what each row's acquisition state is.
// Pure data, no page code and no reads. A filter only hides rows: every rank stays the one the player index gave him.
import {tagLimit} from './tag_limits.js';
import {POSITIONS} from '../format/index.js';
import {franchiseById} from './sim_franchises.js';
import {matchesPlayer,searchKey,indexForWeeks} from './player_index.js';
import {pointsAgainst,pastIndex,bookSeasons} from './statistics_model.js';

export const RECENT_MINIMUM=3,YOUNG_AGE=24;
/** Every filter at rest. `pos` and `query` belong to the owner's search; the rest are a starting list's rules. */
export const NO_RULES=Object.freeze({team:'all',roster:'any',contract:'any',injury:'any',nfl:'any',score:'any',ageMin:null,ageMax:null,salaryMin:null,salaryMax:null,recent:false,watched:false});
export const NO_FILTERS=Object.freeze({pos:'all',query:'',...NO_RULES});
export const ROSTER_CHOICES=Object.freeze([['any','Anyone'],['rostered','On a UPS roster'],['none','Not on a UPS roster'],['ROSTER','Active roster'],['INJURED_RESERVE','Injured reserve'],['TAXI_SQUAD','Taxi squad']]);
export const CONTRACT_CHOICES=Object.freeze([['any','Any contract'],['final','Final contract year'],['2','2 years left'],['3','3 years left'],['none','No contract']]);
export const INJURY_CHOICES=Object.freeze([['any','Anyone'],['listed','On the injury list'],['Questionable','Questionable'],['Doubtful','Doubtful'],['Out','Out'],['IR','IR, PUP or NFI'],['clear','Not on the injury list']]);
export const NFL_CHOICES=Object.freeze([['any','Anyone'],['team','On an NFL team'],['none','No NFL team']]);
export const SCORE_CHOICES=Object.freeze([['any','Anyone'],['scored','Has an MFL score'],['none','No MFL score']]);
/** The eight approved starting lists. `rules` is all a list does: the same filters the owner can change. */
export const presetRules=(key,{franchiseId,youngAge=YOUNG_AGE}={})=>({...NO_RULES,...({free:{roster:'none',nfl:'team'},expiring:{contract:'final'},young:{ageMax:youngAge,score:'scored'},recent:{recent:true},injured:{injury:'listed'},mine:{team:franchiseId},watch:{watched:true}}[key]??{})});
export const sameRules=(a,b)=>Object.keys(NO_RULES).every(k=>a[k]===b[k]);
export const rulesOf=filters=>Object.fromEntries(Object.keys(NO_RULES).map(k=>[k,filters[k]]));
const LISTED_OUT=/^(IR|PUP|NFI)/i;
const injuryFits=(p,want)=>want==='any'||(want==='clear'?p.injury===null&&p.injuryRead===true:p.injury!==null&&p.injury.status!=='RETIRED'&&(want==='listed'||(want==='IR'?LISTED_OUT.test(p.injury.status):p.injury.status===want)));
/** Someone MFL lists with no NFL team, and no UPS roster has, is left out of a list until he is searched for or asked for, as on the approved list. Never left out of the owner's own watchlist. A team that isn't recorded is not the same as none, so he stays. */
export const withoutTeam=(p,f)=>p.noTeam===true&&!p.franchiseId&&f.nfl==='any'&&!f.watched&&!searchKey(f.query);
/** Whether one player is in the list. ageOf(id): his age, null when MFL has none, undefined while it isn't here. Someone whose age isn't known is left out of an age list and counted by `unknownAges`. */
export function fits(p,f,{season,watched=new Set(),ageOf=()=>undefined}={}){
 if(f.pos!=='all'&&p.pos!==f.pos)return false;
 if(f.team!=='all'&&p.franchiseId!==f.team)return false;
 if(f.roster!=='any'&&(f.roster==='none'?p.franchiseId!==null:f.roster==='rostered'?!p.franchiseId:p.rosterStatus!==f.roster))return false;
 if(f.contract!=='any'&&(f.contract==='none'?Boolean(p.contract):f.contract==='final'?p.contract?.endSeason!==season:p.contract?.remainingYears!==Number(f.contract)))return false;
 if(!injuryFits(p,f.injury))return false;
 if(f.nfl!=='any'&&(p.team!==null)!==(f.nfl==='team'))return false;
 if(f.score!=='any'&&(p.games>0)!==(f.score==='scored'))return false;
 if(f.recent&&!(p.recentGames>=RECENT_MINIMUM))return false;
 if(f.watched&&!watched.has(p.id))return false;
 if(f.salaryMin!==null||f.salaryMax!==null){const v=p.contract?.currentSalary;if(typeof v!=='number'||(f.salaryMin!==null&&v<f.salaryMin)||(f.salaryMax!==null&&v>f.salaryMax))return false;}
 if(!matchesPlayer(p,f.query))return false;
 if(f.ageMin!==null||f.ageMax!==null){const age=ageOf(p.id);if(typeof age!=='number'||(f.ageMin!==null&&age<f.ageMin)||(f.ageMax!==null&&age>f.ageMax))return false;}
 return true;
}
export const byAge=f=>f.ageMin!==null||f.ageMax!==null;
/** Everyone an age list still has to ask about: they pass every other rule. */
export const ageCandidates=(players,f,ctx)=>players.filter(p=>fits(p,{...f,ageMin:null,ageMax:null},ctx));
const word=(choices,v)=>choices.find(c=>c[0]===v)?.[1]??v;
const range=(label,lo,hi,say)=>lo!==null&&hi!==null?label+' '+say(lo)+' to '+say(hi):lo!==null?label+' '+say(lo)+' or more':label+' '+say(hi)+' or less';
/** One removable chip for each filter in use: {text, clear: the filters it puts back}. The player search has its own box. */
export function chipsOf(f,money=v=>'$'+v){
 const out=[],chip=(text,...keys)=>out.push({text,clear:Object.fromEntries(keys.map(k=>[k,NO_FILTERS[k]]))});
 if(f.roster!=='any')chip(word(ROSTER_CHOICES,f.roster),'roster');
 if(f.team!=='all')chip('UPS franchise: '+(franchiseById(f.team)?.name??f.team),'team');
 if(f.pos!=='all')chip('Position: '+f.pos,'pos');
 if(f.nfl!=='any')chip(word(NFL_CHOICES,f.nfl),'nfl');
 if(f.contract!=='any')chip(word(CONTRACT_CHOICES,f.contract),'contract');
 if(f.injury!=='any')chip(f.injury==='listed'||f.injury==='clear'?word(INJURY_CHOICES,f.injury):'Injury: '+word(INJURY_CHOICES,f.injury),'injury');
 if(f.score!=='any')chip(word(SCORE_CHOICES,f.score),'score');
 if(byAge(f))chip(range('Age',f.ageMin,f.ageMax,String),'ageMin','ageMax');
 if(f.salaryMin!==null||f.salaryMax!==null)chip(range('Salary',f.salaryMin,f.salaryMax,money),'salaryMin','salaryMax');
 if(f.recent)chip('Scored in '+RECENT_MINIMUM+' of the last 4 weeks','recent');
 if(f.watched)chip('On your watchlist','watched');
 return out;
}

// ---------- the weeks a list covers ----------
/** Every choice in the Period menu that has something in it: [key, words, from, to]. A past season's key is its year. */
export function periodChoices(index,book){
 const last=index.through,regular=index.regularThrough,weeks=(a,b)=>b<a?'no finished weeks yet':a===b?'Week '+a:'Weeks '+a+'–'+b;
 return [['regular','Regular season '+index.season+' · '+weeks(1,regular),1,regular],...(last>=4?[['last4','Last 4 weeks · '+weeks(last-3,last),last-3,last]]:[]),
  ...(last>regular?[['playoffs','UPS playoffs · '+weeks(regular+1,last),regular+1,last],['all','All weeks · '+weeks(1,last),1,last]]:[]),
  ...bookSeasons(book).filter(y=>y<index.season).map(y=>[String(y),'Regular season '+y+' · '+weeks(1,book.seasons[y].regular),1,book.seasons[y].regular])];
}
const average=list=>list.length?list.reduce((a,b)=>a+b,0)/list.length:null,seasons=new WeakMap();
/** The player index for one of those choices. In a past season the points, ranks, games and NFL team are that season's; who has him, his contract and his injury stay today's. */
export function periodIndex(index,book,choice){
 const [key,,from,to]=choice;if(key==='regular')return index;if(!/^\d+$/.test(key))return indexForWeeks(index,from,to);
 if(!seasons.has(index))seasons.set(index,new Map());const kept=seasons.get(index);if(kept.has(key))return kept.get(key);
 const past=pastIndex(book,Number(key),index),none={rosterStatus:null,contract:null,injury:null,injuryRead:null,moves:[],bye:null};
 const players=past.players.map(p=>{
  const now=index.byId.get(p.id)??none,played=p.weeks.slice(0,past.regularThrough),four=played.filter(v=>v!==null).slice(-4),recent=played.slice(-4).filter(v=>v!==null);
  return Object.freeze({...p,rosterStatus:now.rosterStatus,contract:now.contract,injury:now.injury,injuryRead:now.injuryRead,moves:now.moves,bye:null,lastFour:average(four),lastFourGames:four.length,recentGames:recent.length,recentPPG:average(recent)});
 });
 const out=Object.freeze({...past,players:Object.freeze(players),byId:new Map(players.map(p=>[p.id,p])),snapshotDate:index.snapshotDate});kept.set(key,out);return out;
}

/** The four NFL weeks recentPPG covers: the latest scored ones, playoff weeks included, or in a past season the end of its regular season. */
export const recentWeeks=index=>{const to=index.past?index.regularThrough:index.through;return [Math.max(1,to-3),to];};

// ---------- ranks with their ties ----------
const ties=new WeakMap();
/** "T-17" when someone else at the position has the very same figure, "20" when nobody has, null when he isn't ranked. */
export function rankLabel(index,p,field){
 const r=p[field];if(!r)return null;
 if(!ties.has(index)){const n=new Map();for(const x of index.players)for(const k of ['pointsRank','ppgRank'])if(x[k]){const key=k+x.pos+x[k].rank;n.set(key,n.has(key)?n.get(key)+1:1);}ties.set(index,n);}
 return (ties.get(index).get(field+p.pos+r.rank)>1?'T-':'')+r.rank;
}
/** How many at the position have a score, and how many also have enough games for a points-a-game rank. pos 'all' counts everyone. */
export function rankedCounts(index,pos){const list=index.players.filter(p=>(pos==='all'?p.pos:p.pos===pos));return {scored:list.filter(p=>p.pointsRank).length,qualified:list.filter(p=>p.ppgRank).length};}

// ---------- acquisition: the eight approved states ----------
/**
 * {value, why}. value is one of the eight approved states, or 'checking' while the league is being asked.
 * Bid and Add come only from the league's own answer for the signed-in team (`read`, the addsNow read). A UPS roster says who has him, never that he can be
 * traded for; in a final contract year it says what his team can still do. left: expiring() for him (expiring.js). The auction pool has no answer here, so no row ever claims it.
 */
export function acquisitionOf(p,{season,read=null,signedIn=false,left=null}={}){
 const limit=p.franchiseId&&p.contract?.endSeason===season?tagLimit(p.id,p.contract.contractStatus,season):null;
 if(p.franchiseId)return p.contract?.endSeason===season?{value:'mayEnter',why:limit?'Final contract year. '+(limit.state==='locked'?'He was tagged, so he can’t be extended or tagged again.':limit.why):left?.why??'Final contract year. What his team can still do is on his page.',limit}:{value:'rostered',why:franchiseById(p.franchiseId)?.name??''};
 if(!signedIn)return {value:'notVerified',why:'Sign in to see whether he can be added or bid on.'};
 if(!read||read.state==='loading')return {value:'checking',why:''};
 if(read.state!=='ready'&&read.state!=='stale')return {value:'notVerified',why:'The league’s answer didn’t load.'};
 const kind=read.state==='ready'?read.data?.players?.[p.id]:null;if(kind==='add'||kind==='bid')return {value:kind,why:''};
 const said=read.data?.others?.[p.id];
 return said?.sure?{value:/restrict/i.test(said.why??'')?'restricted':'locked',why:said.why??''}:{value:'notVerified',why:said?.why||'The league can’t confirm this player right now.'};
}

// ---------- column sets ----------
export const COLUMN_SETS=Object.freeze([['balanced','Balanced'],['production','Production'],['contract','Contract'],['recent','Recent Form'],['schedule','Schedule'],['custom','Custom']]);
const SETS=Object.freeze({
 balanced:['franchiseId','age','games','nflGames','points','ppg','lastFour','salary','contract','weeks'],
 production:['age','games','nflGames','points','ppg','@xfp','@stats','acquisition'],
 contract:['franchiseId','age','salary','salaryNext','salaryLater','years','contractType','tcv','guarantee','signed','acquisition'],
 recent:['franchiseId','games','points','ppg','lastFour','lastWeeks','change','weeks'],
 schedule:['franchiseId','points','ppg','bye','@next'],
});
/** What a column set shows: column keys, with '@stats' standing for the position's statistics and '@next' for the weeks ahead. A list of free agents trades the columns only a UPS team can fill for the acquisition state. */
export function setColumns(set,{custom=[],free=false}={}){
 const keys=set==='custom'?custom:SETS[set]??SETS.balanced;if(!free||set==='custom')return [...keys];
 const out=keys.filter(k=>!['franchiseId','salary','contract','salaryNext','salaryLater','years','contractType','tcv','guarantee','signed'].includes(k));
 if(!out.includes('acquisition'))out.splice(out.includes('weeks')?out.indexOf('weeks'):out.length,0,'acquisition');
 return out;
}
/** The statistics Production shows for a position, by the player page's own names: [name there, heading here, second line]. */
export const PRODUCTION=Object.freeze({
 QB:[['Passing yards','Pass yds'],['Passing TD','Pass TD'],['Interceptions','INT thrown'],['Completion rate','Comp %'],['Yards per attempt','Yds/pass'],['Rushing yards','Rush yds'],['Rushing TD','Rush TD']],
 RB:[['Carries','Rush att'],['Rushing yards','Rush yds'],['Yards per carry','Yds/rush'],['Rushing TD','Rush TD'],['Targets','Targets'],['Receptions','Rec'],['Receiving yards','Rec yds'],['Receiving TD','Rec TD']],
 WR:[['Targets','Targets'],['Receptions','Rec'],['Receiving yards','Rec yds'],['Yards per target','Yds/tgt'],['Receiving TD','Rec TD'],['Air yards','Air yds'],['Red-zone targets','Targets in 20']],
 TE:[['Targets','Targets'],['Receptions','Rec'],['Receiving yards','Rec yds'],['Yards per target','Yds/tgt'],['Receiving TD','Rec TD'],['Air yards','Air yds'],['Red-zone targets','Targets in 20']],
 PK:[['Field goals made','FG made'],['Attempts','FG att'],['Field goal rate','FG %'],['Made from 50+','FG 50+'],['Extra points made','XP']],
 PN:[['Punts','Punts'],['Average, yards','Punt avg'],['Inside the 20','Punts in 20'],['Inside the 10','Punts in 10'],['Touchbacks','TB']],
 DL:[['Tackles','Tackles','solo + ast'],['Solo tackles','Solo'],['Sacks','Sacks'],['QB hits','QB hits'],['Tackles for loss','TFL'],['Forced fumbles','FF'],['Passes defended','PD']],
 LB:[['Tackles','Tackles','solo + ast'],['Solo tackles','Solo'],['Sacks','Sacks'],['QB hits','QB hits'],['Tackles for loss','TFL'],['Interceptions','INT'],['Passes defended','PD']],
 DB:[['Tackles','Tackles','solo + ast'],['Solo tackles','Solo'],['Interceptions','INT'],['Passes defended','PD'],['Forced fumbles','FF'],['Tackles for loss','TFL'],['Sacks','Sacks']],
 all:[['Passing yards','Pass yds'],['Rushing yards','Rush yds'],['Receiving yards','Rec yds'],['Tackles','Tackles','solo + ast'],['Sacks','Sacks'],['Field goals made','FG made']],
});

// ---------- the weeks ahead, from the saved copy ----------
/** The saved schedule in the shape the player page reads: { byTeam: { ATL: [{week, opponent, home, …}] } } and what each defense allows. null without a saved copy. */
export function savedSchedule(book){
 const s=book?.seasons?.[book.season];if(!s)return null;
 const byTeam={},teams={};
 for(const [week,away,home] of s.games)for(const [team,opponent] of [[away,home],[home,away]])(byTeam[team]??=[]).push({week,opponent,home:team===home,kickoff:null});
 for(const r of pointsAgainst(book,book.season,'regular'))teams[r.team]=Object.fromEntries(Object.entries(r.by).filter(([,v])=>v.rank).map(([pos,v])=>[pos,{rank:v.rank.rank,of:v.rank.of,perGame:v.perGame}]));
 return {games:{byTeam},allowed:{teams,from:1,to:Math.min(s.regular,s.through)}};
}

// ---------- a search nobody matches ----------
function distance(a,b){
 let row=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}
 return row[b.length];
}
/** Up to three names close to what was typed, closest first. They are only offered: the list never switches to one by itself. */
export function didYouMean(players,query,limit=3){
 const words=searchKey(query).split(' ').filter(Boolean);if(words.join('').length<4)return [];
 const best=[];
 for(const p of players){
  if(!p.name)continue;const parts=searchKey(p.name).split(' ');
  // every word typed is matched with the nearest word of the name; a word more than a third wrong matches nothing
  let off=0;for(const w of words){const d=Math.min(...parts.map(x=>distance(w,x)));if(d>Math.max(1,Math.floor(w.length/3))){off=null;break;}off+=d;}
  if(off!==null)best.push([off,p]);
 }
 return best.sort(([a,p],[b,q])=>a-b||(q.franchiseId?1:0)-(p.franchiseId?1:0)||(q.points??-1)-(p.points??-1)||p.name.localeCompare(q.name)).slice(0,limit).map(([,p])=>p);
}
/** A saved list or view as it came out of storage, or null when it can't be used. Anything not known here is dropped, never guessed. */
export function readRules(v){
 if(!v||typeof v!=='object')return null;const out={...NO_RULES},one=(k,choices)=>{if(choices.some(c=>c[0]===v[k]))out[k]=v[k];};
 one('roster',ROSTER_CHOICES);one('contract',CONTRACT_CHOICES);one('injury',INJURY_CHOICES);one('nfl',NFL_CHOICES);one('score',SCORE_CHOICES);
 if(v.team==='all'||franchiseById(v.team))out.team=v.team??'all';
 for(const k of ['ageMin','ageMax','salaryMin','salaryMax'])if(Number.isInteger(v[k])&&v[k]>=0)out[k]=v[k];
 out.recent=v.recent===true;out.watched=v.watched===true;return out;
}
export const readPosition=v=>POSITIONS.includes(v)?v:'all';
