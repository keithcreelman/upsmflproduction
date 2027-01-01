// League tags: the same tracker for every owner. Candidates and estimates for next season, and finished tags by season. A choice nobody has locked is never here,
// and neither is a count of them.
import {lastConfirmed} from '../../data/league_season.js';
import {h} from '../../lib/dom.js';
import {SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {allTeams} from '../../data/cap_team.js';
import {tagBoard,tagBasis} from '../../data/tag_plan.js';
import {ANY_HELD} from '../../data/tag_holds.js';
import {trackerRows,trackerList,ELIGIBLE,SORTS} from '../../data/tag_tracker.js';
import {tagsOf,tagsOfPlayer,TAG_SEASONS} from '../../data/tag_history.js';
import {DRAFT_BOOK} from '../../data/draft_book.js';
import {pastTeamName} from '../../data/past_team_names.js';
import {plural} from '../../format/index.js';
import {H,NameLink,select,small,table,usd,signedWords} from './desk.js';
import {Name} from './parts.js';
import {ActionTag} from './action_tag.js';
import {halfUpText} from '../../data/half_up.js';
const formatPoints=v=>halfUpText(v);
const scored=r=>r.points==null?'No points':[formatPoints(r.points),r.ppg==null?null:h('small',null,formatPoints(r.ppg)+' PPG'),r.rank?h('small',null,r.pos+' '+r.rank.rank):null];
const STEP=10000,BANDS=[[0,STEP],[STEP,3*STEP],[3*STEP,5*STEP],[5*STEP,null]],MOST=60;
const bandWords=([a,b])=>b===null?usd(a)+' or more':a===0?'Under '+usd(b):usd(a)+' to '+usd(b);
const SIDE={offense:'Offense',defense:'Defense and kickers'},SHORT={offense:'Offense',defense:'Defense'};
const teamThen=(season,id)=>pastTeamName({season,franchiseId:id,name:DRAFT_BOOK?.teams?.[season]?'-':''})??SIM_FRANCHISES.find(f=>f.id===id)?.name??'Another team';
/** Every finished tag of one season, narrowed by the same filters. */
function Finished(d,season,f){
 const got=tagsOf(season);
 if(!got)return [H('Tags in '+season),h('p',null,'No tag is on record for '+season+'. That doesn’t mean nobody was tagged.')];
 const rows=got.rows.filter(r=>(!f.team||r.franchiseId===f.team)&&(!f.side||r.side===f.side)&&(!f.position||r.position===f.position));
 return [H('Tags in '+season,small(plural(rows.length,'tag'))),rows.length?table('Tags in '+season,[['Team','l'],['Player','l'],['Side','l'],'Tag salary'],rows.map(r=>({class:r.franchiseId===d.me?'is-mine':null,cells:[season===d.team.season?d.teamOf(r.franchiseId):teamThen(season,r.franchiseId),[NameLink(d,r.playerId,r.name),' ',small(r.position),' ',ActionTag('tag','done')],SHORT[r.side],usd(r.salary)]})),{stack:true}):h('p',{class:'muted'},'None match.'),h('p',{class:'muted cap'},got.source)];
}
export function TagTracker(d,draw){
 const {team}=d,cycle=d.next,snapshot=d.E.cur?lastConfirmed(d.snapshot)??d.snapshot:d.snapshot,f=d.view.tracker??={season:cycle,team:'',position:'',side:'',state:'',band:'',sort:'price',all:false},set=change=>{Object.assign(f,{all:false},change);draw();};
 const future=f.season===cycle,seasons=[cycle,...TAG_SEASONS.filter(y=>y<cycle)],rows=future?trackerRows(allTeams(snapshot,SIM_FRANCHISES.map(x=>x.id))):[],any=words=>['',words];
 const positions=[...new Set(future?rows.map(r=>r.row.pos):(tagsOf(f.season)?.rows??[]).map(r=>r.position))].filter(Boolean).sort(),band=BANDS[f.band]??null;
 if(f.position&&!positions.includes(f.position))f.position='';
 const list=trackerList(rows,{...f,least:band?.[0],most:band?.[1]==null?null:band[1]-1},d.teamOf),shown=f.all?list:list.slice(0,MOST),board=tagBoard(snapshot,cycle);
 const pick=(id,label,options,key,to=v=>v)=>select('fo-tt-'+id,label,options,String(f[key]),v=>set({[key]:to(v)}),{hidden:false});
 const bar=h('div',{class:'fo-row fo-tracker-bar'},pick('season','Season',seasons.map(y=>[String(y),String(y)]),'season',Number),pick('team','Team',[any('All teams'),...SIM_FRANCHISES.map(x=>[x.id,x.name])],'team'),pick('position','Position',[any('All')].concat(positions.map(p=>[p,p])),'position'),pick('side','Side',[any('Both'),...Object.entries(SIDE)],'side'),
  future?[pick('state','Eligibility',[any('All'),['yes',ELIGIBLE.yes],...(ANY_HELD?[['review',ELIGIBLE.review]]:[]),['no',ELIGIBLE.no],['open',ELIGIBLE.open]],'state'),pick('band','Salary now',[any('Any'),...BANDS.map((b,i)=>[String(i),bandWords(b)])],'band'),pick('sort','In order of',SORTS,'sort')]:null);
 if(!future)return [bar,...Finished(d,f.season,f)];
 const head=[['Player','l'],['Team','l'],['Side','l'],'Salary now','Tag estimate','Change','Points',['Can he be tagged?','l wrap']];
 return [bar,h('div',{class:'fo-split fo-tracker'},h('div',null,H('Contracts that end, and what a '+cycle+' tag would cost',small(plural(list.length,'player')+((n)=>n?', '+n+' awaiting review':'')(list.filter(r=>r.state==='review').length))),
   rows.length?null:h('p',{class:'muted'},'MFL no longer lists the contracts that ended, so nobody can be listed here yet.'),
   shown.length?table('Contracts that end, and what a '+cycle+' tag would cost',head,shown.map(r=>({class:r.franchiseId===d.me?'is-mine':null,cells:[Name(r.row,{pos:true}),d.teamOf(r.franchiseId),r.side?SHORT[r.side]:'Not known',usd(r.salary),r.price===null?'No estimate':[(r.atLeast?'At least ':'')+usd(r.price),r.ranks?small(' '+r.ranks):null],r.change===null?'–':signedWords(r.change),scored(r.row),
     [r.state==='review'?ActionTag('tag','ask',ELIGIBLE.review):r.state==='yes'?ActionTag('tag','can',ELIGIBLE.yes):ELIGIBLE[r.state],h('small',{class:'gd-block'},[r.why,...tagsOfPlayer(r.row.id).filter(t=>t.season<cycle-1).slice(0,1).map(t=>'Last tagged in '+t.season+', '+usd(t.salary)+'.')].join(' '))]]})),{stack:true,cls:'fo-top'}):rows.length?h('p',{class:'muted'},'None match.'):null,
   list.length>shown.length?h('p',null,h('button',{type:'button',class:'ubtn',on:{click:()=>set({all:true})}},'Show all '+list.length)):null,
   h('p',{class:'muted'},'No '+cycle+' tag price is official yet. '+tagBasis(board)+' Points, PPG and rank are the '+(cycle-1)+' regular season under UPS scoring. A player with no tag may still be extended, so nobody here is certain to reach an auction.'),
   h('p',{class:'muted'},'Every owner sees this same list. A tag an owner is planning is never shown, and neither is how many there are.')),
  h('div',null,Finished(d,seasons[1],{team:f.team,side:f.side,position:''}),h('p',{class:'muted'},'Earlier seasons are under Season.')))];
}
