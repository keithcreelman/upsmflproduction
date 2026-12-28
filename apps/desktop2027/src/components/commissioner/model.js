// What the commissioner's pages count and check, worked out from the league data every page reads. Pure code: no page, no storage, no network, and nothing an
// owner keeps privately. An owner's plan, target price, queue, note or bid isn't asked for here, so there is nothing to hide later.
// A check says what the numbers are against the rule. It never decides what happens next.
import {officeTeam} from '../../data/cap_team.js';
import {make,LIM} from '../../data/planner.js';
import {plannerInputs} from '../../data/planner_inputs.js';
import {SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {moneyExact} from '../../format/index.js';
import {listingOf} from '../../live/listing.js';
export const SECTIONS=Object.freeze(['Overview','League administration','Transactions and repairs','Seasonal events','Rules and compliance','Communications','System health','Audit history','Contract history review']);
export const TEAMS=SIM_FRANCHISES.map(f=>f.id),nameOf=id=>SIM_FRANCHISES.find(f=>f.id===id)?.name??'Team not matched';
const known=Number.isFinite;
/** One team against the rules that hold today. Each check: {id, name, shown, state: ok | over | unknown, note}. */
export function teamChecks(snapshot,franchiseId){
 let team=null,lim=null;try{team=officeTeam(snapshot,franchiseId);lim=make(plannerInputs(snapshot,{franchiseId,now:Math.round(team.asOf*1000)})).evaluate({moves:[]}).lim[0];}catch{/* said below as not known */}
 const {cap,counts}=team??{},season=cap?.ceilingApplies??null,all=!!team?.rows.length;
 const check=(id,name,shown,bad,note='')=>({id,name,shown:shown??'Not available',state:shown===null||bad===null?'unknown':bad?'over':'ok',note});
 // Outside the season the cap limit and the roster range aren't held against anyone; when the season's own dates aren't known, neither is this.
 const held=bad=>season===null?null:season&&bad,later=season===false?'Not checked until the Free Agent Auction':season===null?'The season’s dates aren’t known':'';
 return {franchiseId,checks:[
  check('cap','Cap room',cap&&known(cap.room)?cap.room<0?moneyExact(-cap.room)+' over':moneyExact(cap.room):null,cap&&known(cap.room)?held(cap.room<0):null,later||(cap?.missing.length?'Missing '+cap.missing.join(' and '):'')),
  check('active','Active roster',all?String(counts.active):null,all?held(counts.active>LIM.max||counts.active<LIM.min):null,later||LIM.min+' to '+LIM.max),
  check('ir','Injured reserve',all?String(counts.ir):null,all?counts.ir>LIM.ir:null,'Up to '+LIM.ir),
  check('taxi','Taxi squad',all?String(counts.taxi):null,all?counts.taxi>LIM.taxi:null,'Up to '+LIM.taxi),
  check('loaded','Loaded contracts',lim?lim.loaded+(lim.unknown?', '+lim.unknown+' not known':''):null,lim?lim.loaded>LIM.loaded?true:lim.unknown?null:false:null,'Up to '+LIM.loaded),
  check('three','Three-year contracts',lim?String(lim.three):null,lim?lim.three>LIM.three:null,'Up to '+LIM.three+', three years left, rookie contracts left out')]};
}
export const allChecks=snapshot=>TEAMS.map(id=>teamChecks(snapshot,id));
/** Players on a roster whose contract can't be read, and players a report calls retired. */
export function contractFindings(snapshot){
 const deals=new Set((snapshot.contracts?.rows??[]).map(r=>r.playerId)),rows=snapshot.rosters?.rows??[],retired=new Set((snapshot.injuries?.rows??[]).filter(r=>listingOf(r.status)==='RETIRED').map(r=>r.playerId));
 return {read:!!snapshot.contracts&&!!snapshot.rosters,missing:snapshot.contracts?rows.filter(r=>!deals.has(r.playerId)):[],retired:snapshot.injuries?rows.filter(r=>retired.has(r.playerId)):null};
}
/** What MFL has posted this season, entry by entry. null when this copy only has each team's total. A team whose entries don't add up to its total is left out
 *  of the live copy on purpose (src/live/overlay.js), so it reads as not matched here, never as a team with no entries. */
export function postedCharges(snapshot){
 const teams=snapshot.adjustments?.teams??null;if(!teams)return null;
 return TEAMS.map(franchiseId=>{const t=teams.find(x=>x.franchiseId===franchiseId);return {franchiseId,total:known(t?.total)?t.total:null,items:t?.items??null};});
}
export const chargeTotals=snapshot=>TEAMS.map(id=>{let v=null;try{v=officeTeam(snapshot,id).cap.adjustments;}catch{/* not known */}return {franchiseId:id,total:known(v)?v:null};});
/** Moves the commissioner made on MFL this season, newest first. */
export const commissionerMoves=snapshot=>(snapshot.transactions?.rows??null)?.filter(r=>r.kind==='commissioner'||r.byCommissioner).sort((a,b)=>b.at-a.at)??null;

/**
 * What needs the commissioner. Each problem is one item, in the one section that owns it, however many places it turns up: {id, section, title, note, at?}.
 * An owner's ordinary move is never here, and neither is anything that is only good to know.
 */
export function attention({snapshot,dates=[],answers={}}){
 const items=new Map(),put=(id,section,title,note='')=>{if(!items.has(id))items.set(id,{id,section,title,note});};
 for(const t of allChecks(snapshot))for(const c of t.checks)if(c.state==='over')put('team:'+t.franchiseId+':'+c.id,'Rules and compliance',nameOf(t.franchiseId)+': '+c.name.toLowerCase(),c.shown+'. '+c.note+'.');
 for(const r of contractFindings(snapshot).missing)put('contract:'+r.playerId,'Transactions and repairs',r.name+' has no contract that can be read',nameOf(r.franchiseId));
 const wrong=dates.filter(d=>d.site==='differs');for(const d of wrong)put('date:'+d.id,'League administration',d.name+' shows two different days','The league calendar and this site don’t agree.');
 const of=name=>answers[name]?.state==='ready'?answers[name].data:null;
 for(const r of of('submissions')?.held??[])put('contract:'+r.playerId,'Transactions and repairs',r.name+': a request is held for you',nameOf(r.team));
 for(const c of of('charges')??[])put('charge:'+c.key,'Transactions and repairs',(c.label||c.kind)+': '+c.word,nameOf(c.team)+(known(c.amount)?', '+moneyExact(Math.abs(c.amount))+(c.amount<0?' credit':''):''));
 for(const c of (of('lineups')??[]).filter(c=>!c.excused&&!c.ruled))put('lineup:'+c.key,'Rules and compliance',nameOf(c.team)+': lineup, Week '+c.week,'Waiting for your ruling.');
 for(const v of (of('votes')??[]).filter(v=>v.open&&v.closes!==null&&v.closes<(answers.now??Infinity)))put('vote:'+v.key,'Rules and compliance',v.title,'The vote has closed. It needs a result.');
 for(const m of of('settings')?.missing??[])put('setting:'+m.key,'System health','A server setting is missing',m.key);
 return [...items.values()];
}
export const countIn=(items,section)=>items.filter(i=>i.section===section).length;
/** Questions the page can't answer yet, so a short list is never taken for an empty one. */
export const notSeen=answers=>Object.entries(answers).filter(([,a])=>a&&typeof a==='object'&&'state' in a&&(a.state!=='ready'||a.whole===false)).map(([name,a])=>({name,state:a.state,part:a.state==='ready'}));

