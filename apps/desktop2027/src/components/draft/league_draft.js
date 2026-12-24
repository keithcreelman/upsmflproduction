// The Rookie Draft page with league data. Four areas, each with its own pages: Prepare, Draft Room, Results and History.
// Every page has a plain address (#/rookie-draft/mock-draft); the area's own address opens its first page, so older links still land.
import {h} from '../../lib/dom.js';
import {PositionChip} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {StatePanel} from '../state/state.js';
import {Identity} from '../identity/identity.js';
import {PageHead,sectionFrom,sectionHref,sectionSlug} from '../kit/kit.js';
import {toggles} from '../player/browse.js';
import {openPlayerProfile} from '../player/profile.js';
import {Note} from '../../screens/shared.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,contractText,searchKey} from '../../data/player_index.js';
import {DRAFT_BOOK} from '../../data/draft_book.js';
import {ROOKIE_SCHEDULE,plural,POSITIONS,snapshotDateLabel,dateLabel} from '../../format/index.js';
import {whenLabel} from '../standings/calendar_verified.js';
import {tradedPicks} from '../standings/transactions_verified.js';
import {latestResults} from './draft_model.js';
import {MyPicks,AllPicks,Salaries,draftDate} from './picks_page.js';
import {Prospects} from './prospects_page.js';
import {MockDraft} from './mock_page.js';
import {RoundSix} from './round_six_page.js';
import {PastDrafts,Outcomes,Owners,PickTrades} from './history_page.js';
import {team,fname,fact,spoken,select,search,heading,quiet,StackTable,teams} from './bits.js';

/** [area, [its pages]]. The area opens its first page. */
export const DRAFT_AREAS=Object.freeze([['Prepare',['My picks','All picks','Prospects','Mock draft','Round 6 order']],['Draft Room',['Draft Room']],['Results',['Results']],['History',['Past drafts','How picks turned out','By owner','Pick trades']]].map(Object.freeze));
export const DRAFT_SECTIONS=Object.freeze(DRAFT_AREAS.flatMap(([,pages])=>pages));
/** The page an address asks for, with its area. An area's own name opens its first page. */
export function draftPage(hash=location.hash){
 const names=[...new Set([...DRAFT_SECTIONS,...DRAFT_AREAS.map(([a])=>a)])],asked=sectionFrom(names,hash),area=DRAFT_AREAS.find(([a,pages])=>pages.includes(asked)||a===asked);
 return {area:area[0],page:area[1].includes(asked)?asked:area[1][0]};
}
/** The room itself is built apart. Until a draft is running this says so, and nothing here can look like one. */
function DraftRoom(snapshot){
 const year=snapshot.season+1,date=draftDate(snapshot,year);
 return [StatePanel({kind:'empty',title:'The draft isn’t running',body:date?.start?'The '+year+' Rookie Draft: '+whenLabel(date)+(date.basis==='rule'?'. The commissioner hasn’t confirmed it.':'.'):'No date is set for the '+year+' Rookie Draft.'}),
  h('ul',{class:'dr-links'},[['See your picks','My picks'],['Try a practice draft','Mock draft'],['See the last draft','Results']].map(([t,s])=>h('li',null,h('a',{class:'ulink',href:sectionHref('rookie-draft',s)},t))))];
}
const playerCell=(p,snapshot)=>p.player?h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>openPlayerProfile(p.playerId,e.currentTarget,{snapshot})}},p.player.name??spoken(p.name)):spoken(p.name);
function Results(snapshot,id){
 const earned=new Map((DRAFT_BOOK?.picks??[]).filter(p=>p.year===DRAFT_BOOK.season).map(p=>[p.round+'-'+p.slot,p.earnedBy]));
 const index=playerIndex(snapshot),traded=snapshot.transactions?tradedPicks(snapshot.transactions,snapshot.draft):[],{year,rows}=latestResults(snapshot.draft,index,traded);
 let round='1',who='all',pos='all',query='';
 const when=snapshot.transactions?.rows.filter(r=>r.kind==='draft').map(r=>r.at),out=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap'});
 const now=p=>!p.player?.franchiseId?h('span',{class:'muted'},'Free agent'):p.player.franchiseId===p.franchiseId?'Same team':team(p.player.franchiseId);
 function draw(){
  const list=rows.filter(p=>(round==='all'||p.round===Number(round))&&(who==='all'||p.franchiseId===who)&&(pos==='all'||p.pos===pos)&&(!query||searchKey(spoken(p.name)).includes(query)));
  count.textContent=list.length?plural(list.length,'pick'):'No picks match.';
  out.replaceChildren(...(list.length?[StackTable({caption:year+' Rookie Draft results',rows:list,mineKey:p=>p.franchiseId===id,columns:[
   {key:'label',label:'Pick',id0:true},{key:'team',label:'Selected by',render:p=>h('span',{class:'dr-from'},team(p.franchiseId),p.from?h('small',{class:'muted'},'pick from '+fname(p.from)):null)},
   ...(earned.size?[{key:'earned',label:'Earned by',render:p=>p.round===ROOKIE_SCHEDULE.rounds?quiet('Random draw'):earned.get(p.round+'-'+p.slot)?earned.get(p.round+'-'+p.slot)===p.franchiseId?quiet('Same team'):team(earned.get(p.round+'-'+p.slot)):quiet('Not recorded')}]:[]),
   {key:'player',label:'Player',render:p=>h('span',{class:'dr-player'},p.pos?PositionChip(p.pos):null,playerCell(p,snapshot))},
   {key:'deal',label:'Rookie contract',render:p=>h('span',null,Money({value:p.deal.salary}),' a year, '+p.deal.years+' years')},
   {key:'option',label:'4th-year option',render:p=>p.deal.option?h('span',null,(year+p.deal.option.year-1)+': ',Money({value:p.deal.option.salary})):h('span',{class:'muted'},'Round 1 only')},
   {key:'now',label:'Held by now',render:now},{key:'contract',label:'Contract now',render:p=>p.player?.franchiseId?contractText(p.player.contract):h('span',{class:'muted'},'None')}]})]:[]));
 }
 const rounds=toggles('Round',[...Array.from({length:ROOKIE_SCHEDULE.rounds},(_,i)=>[String(i+1),String(i+1)]),['all','All']],round,v=>{round=v;draw();});
 const mine=rows.filter(p=>p.franchiseId===id),kept=rows.filter(p=>p.player?.franchiseId===p.franchiseId).length;
 draw();
 return [heading(year+' draft results'),h('dl',{class:'dr-facts'},fact('Picks made',rows.length+' of '+ROOKIE_SCHEDULE.rounds*ROOKIE_SCHEDULE.picksPerRound,when?.length?dateLabel(Math.min(...when)*1000):null),fact('First pick',h('span',null,playerCell(rows[0],snapshot)),fname(rows[0].franchiseId)),
   fact('Your picks',String(mine.length),mine.map(p=>p.label).join(', ')||null),fact('Still with the team that drafted them',kept+' of '+rows.length,'As of '+snapshotDateLabel(snapshot.rosters?.snapshotDate??snapshot.snapshotDate))),
  h('div',{class:'dr-bar'},rounds.node,h('div',{class:'fo-controls'},select('draft-result-team','Team',[['all','All teams'],...teams],who,v=>{who=v;if(v!=='all'&&round!=='all'){round='all';rounds.set('all');}draw();}),select('draft-result-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],pos,v=>{pos=v;draw();}),
   search('draft-result-search','Player',v=>{query=v;if(v&&round!=='all'){round='all';rounds.set('all');}draw();}))),count,out,
  Note('Rookie contract is what the pick pays by league rule. Contract now is what MFL lists today, so an extension or a claim after a release can change it.')];
}
const NEEDS_HISTORY=['Results','Past drafts','How picks turned out','By owner','Pick trades'];
const VIEW={'My picks':(s,id)=>[...MyPicks(s,id),Salaries()],'All picks':(s,id)=>[...AllPicks(s,id),Salaries()],Prospects,'Mock draft':MockDraft,'Round 6 order':RoundSix,'Draft Room':DraftRoom,Results,'Past drafts':PastDrafts,'How picks turned out':Outcomes,'By owner':Owners,'Pick trades':PickTrades};
const link=(name,on,cls)=>h('a',{class:cls,href:sectionHref('rookie-draft',name),'aria-current':on?'page':null,'data-fk':'tab:'+sectionSlug(name)},name);
export function LeagueDraft({snapshot,franchise}){
 const {area,page}=draftPage(),f=franchiseById(franchise.id),pages=DRAFT_AREAS.find(([a])=>a===area)[1];
 return h('div',{class:'pg research-page dr-page'},PageHead({title:'Rookie Draft',stamp:'Picks and results as of '+snapshotDateLabel(snapshot.draft.snapshotDate),right:Identity({franchise:f,slot:'eventBroadcast',optional:true})}),
  h('nav',{class:'fo-nav kit-tabs','aria-label':'Rookie Draft sections'},DRAFT_AREAS.map(([a])=>link(a,a===area,'ubtn'))),
  pages.length>1?h('nav',{class:'dr-sub','aria-label':area+' pages'},pages.map(p=>link(p,p===page,'dr-sub-link'))):null,
  snapshot.draft.inventory.length?h('div',{class:'dr-view'},!snapshot.draft.history.length&&NEEDS_HISTORY.includes(page)?StatePanel({kind:'empty',title:'No draft results are recorded yet'}):VIEW[page](snapshot,franchise.id)):StatePanel({kind:'unavailable',title:'Draft picks aren’t available right now'}));
}
