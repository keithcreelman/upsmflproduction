import { Identity } from '../components/identity/identity.js';
import {LOCAL_STANDINGS} from '../data/standings_local.js';
import {RecordedDraftPicks,RecordedDraftResults} from '../components/standings/draft_verified.js';
import {h} from '../lib/dom.js';
import {defineScreen} from '../core/tier.js';
import {PageTitle,Note} from './shared.js';
import {DataTable} from '../components/table/table.js';
import {Button} from '../components/controls/controls.js';
import {PlayerCell,FranchiseCell} from '../components/cell/cell.js';
import {Money} from '../components/money/money.js';
import {ROOKIE_SCHEDULE} from '../format/index.js';
import {openDialog} from '../components/dialog/dialog.js';
import {franchiseById,SIM_FRANCHISES} from '../data/sim_franchises.js';
import {DRAFT_YEAR,DRAFT_STATES,DRAFT_REASONS,ROUND_SIX,sampleProspects,makeMock,currentPick,draftStatus,selectMock,projectedPickCosts,contractForPick} from '../data/sim_rookie.js';
const sampleTop=['Prepare','Draft Room','Results','History'],sub=['My picks','Prospects','My board','Mock draft'];
const views=new Map(),boards=new Map(),mocks=new Map();
const money=v=>Money({value:v});
const range=r=>r?r.min===r.max?money(r.min):h('span',null,money(r.min),'–',money(r.max)):'Not applicable';
const status=s=>h('span',{class:'state '+(s==='Available'?'confirmed':s==='Restricted'?'error':s==='Not verified'?'not-verified':s==='Selection pending'?'provisional':'replay')},s);
const prospect=p=>PlayerCell({name:p.name,pos:p.pos,team:p.team});
const facts=rows=>h('dl',{class:'ukv'},rows.flatMap(([k,v])=>[h('dt',null,k),h('dd',null,v)]));
export const rookieDraftScreen=defineScreen({id:'rookie-draft',title:'Rookie Draft',destination:'Rookie Draft',tier: 'simulated',render:({franchise,scenario})=>{
 const local=Boolean(LOCAL_STANDINGS?.draft),top=local?[...sampleTop,'Mock results']:sampleTop;
 const id=franchise.id,players=sampleProspects(),room=makeMock(id,{room:true});
 const prepModel=scenario.id==='draft'?room:makeMock(id);
 if(!boards.has(id))boards.set(id,{entries:[],queue:[]});
 const personal=boards.get(id);
 let [active,section]=views.get(id+':'+scenario.id)||(scenario.id==='draft'?['Draft Room','My picks']:['Prepare','My picks']);
 if(!top.includes(active))active='Prepare';
 let round=scenario.id==='draft'?2:1,layout=innerWidth>=1200?'Grid':'By round',mine=false,boardFranchise=id,selectedFilter='All',query='',onlyAvailable=false;
 let mock=mocks.get(id)||null;
 const panel=h('section',{class:'fo-panel','aria-labelledby':'rd-heading'}),heading=h('h2',{id:'rd-heading',tabindex:'-1'});
 const tabs=top.map(t=>h('button',{type:'button',class:'ubtn','aria-current':t===active?'page':null,on:{click:()=>navigate(t)}},t));
 function navigate(t,s=section){active=t;section=s;views.set(id+':'+scenario.id,[active,section]);tabs.forEach((b,i)=>top[i]===active?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));draw();}
 const getPlayer=id=>players.find(p=>p.id===id);
 const ranked=p=>personal.entries.findIndex(e=>e.id===p.id);
 const shownState=(p,m)=>draftStatus(p,m);
 const rankText=(p,m)=>{const i=ranked(p);if(i<0)return 'Not ranked';if(shownState(p,m)==='Selected')return 'Taken';return personal.entries.slice(0,i+1).filter(e=>shownState(getPlayer(e.id),m)!=='Selected').length;};
 function addBoard(p){if(ranked(p)<0)personal.entries.push({id:p.id,original:personal.entries.length?Math.max(...personal.entries.map(e=>e.original))+1:1,tier:'',note:''});}
 function queue(p){addBoard(p);if(!personal.queue.includes(p.id))personal.queue.push(p.id);}
 function profile(p,opener,m){
  const pick=currentPick(m),c=pick?contractForPick(pick.slot):null;
  openDialog({title:p.name,returnFocus:opener,size:'large',body:[h('p',null,prospect(p)),facts([['Draft status',status(shownState(p,m))],['NFL draft position',p.nflSlot||'Not available'],['College',p.college],['My rank (private)',rankText(p,m)],['Round 6',ROUND_SIX.includes(p.pos)?'Eligible position':'Not eligible or not verified'],['College production','Not available'],['Combine and pro day','Not available']]),c?facts([['If drafted at '+c.slot,money(c.salary)],['Three-year total',money(c.tcv)],['Fourth-year option',c.option?money(c.option.salary):'Not applicable']]):null,Note('Salary schedule from Front Office rules copy; not a verified applied contract.')],actions:[{label:'Add to my board',keepOpen:true,onClick:api=>{addBoard(p);api.close('ranked');draw();heading.focus();}},{label:'Close'}]});
 }
 function picks(){
  const c=projectedPickCosts(id);
  const columns=[{key:'round',label:'Round',id0:true,render:r=>'Round '+r.round},{key:'original',label:'Original franchise'},{key:'slot',label:'Slot',render:r=>r.round===6?'Round 6 Order Reveal':'Not set'},{key:'status',label:'Pick status'},{key:'salary',label:'Annual rookie salary if used',render:r=>r.range?h('span',null,range(r.range),h('small',{class:'muted rd-block'},ROOKIE_SCHEDULE.years+' years',r.round===1?' · fourth-year option':r.round===6?' · IDP, K, P':null)):'Not applicable'},{key:'trade',label:'Trade eligibility',render:r=>r.status==='Forfeited'?'Not available':r.round===6?'Not tradeable':'Server check · Not verified'}];
  return [h('div',{class:'rd-context'},...[['Draft date','Not configured yet'],['Round 6 Order Reveal','Not configured yet'],['Draft order','Official order: not set'],['Draft Room',scenario.id==='draft'?'Sample rehearsal only':'The draft isn’t running']].map(([k,v])=>h('div',null,h('small',{class:'muted'},k),h('strong',null,v)))),
   h('div',{class:'rd-two'},h('div',null,h('h3',null,'Your '+DRAFT_YEAR+' picks'),DataTable({caption:'Sample pick ownership from Front Office',tableClass:'rd-ownership',rows:c.rows,columns,mineKey:r=>r.range!==null}),Note('Same sample pick record as Front Office. No official slot or trade permission is inferred.')),h('aside',{class:'rd-side','aria-label':'Rookie salary and preparation'},h('h3',null,DRAFT_YEAR+' rookie salary if all '+c.count+' usable picks are used'),h('div',{class:'rd-salary'},h('strong',{class:'rd-big'},range({min:c.min,max:c.max})),h('span',{class:'state provisional'},'Provisional')),facts([['Basis','Annual rookie salary if all usable picks are used'],['Source','Front Office sample pick record']]),Note('Not remaining cap room. Official slots are not set.'),h('h3',null,'Mock draft'),Note('Practice privately with a hypothetical order. Nothing is sent.'),Button({label:'Start a mock draft',variant:'pri',onClick:()=>navigate('Prepare','Mock draft')}),h('h3',null,'Draft alerts'),h('a',{class:'ulink',href:'#/settings'},'Alert settings'),h('h3',null,'Other events'),h('a',{class:'ulink',href:'#/auctions'},'Expired Rookie Auction')))];
 }
 function legend(){return h('div',{class:'rd-legend'},...DRAFT_STATES.map((s,i)=>h('span',null,status(s),' ',h('small',{class:'muted'},DRAFT_REASONS[i]))));}
 function select(p,m,opener){
  const pick=currentPick(m),c=contractForPick(pick.slot);
  openDialog({title:'Confirm mock pick '+pick.slot,returnFocus:opener,body:[h('p',null,prospect(p)),facts([['Franchise',FranchiseCell({franchise:franchiseById(pick.franchiseId)})],['Annual salary',money(c.salary)],['Three-year total',money(c.tcv)],['Fourth-year option',c.option?money(c.option.salary):'Not applicable']]),Note('Mock only. No MFL submission or contract application.')],actions:[{label:'Cancel'},{label:'Confirm mock pick',variant:'pri',keepOpen:true,onClick:api=>{api.close('mock');if(selectMock(m,p.id,pick.slot)){mock=m;mocks.set(id,m);draw();heading.focus();}}}]});
 }
 function research(m,{practice=false,live=false}={}){
  const area=h('div',{class:'fo-results'}),count=h('p',{class:'muted cap',role:'status'});
  const filterbar=h('div',{class:'research-presets',role:'group','aria-label':'Prospect position'},['All',...['QB','RB','WR','TE','DL','LB','DB','PK','PN']].map(pos=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(pos===selectedFilter),on:{click:e=>{selectedFilter=pos;filterbar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===e.currentTarget)));refresh();}}},pos)));
  const field=h('input',{type:'search',class:'field','aria-label':'Search prospects',placeholder:'Search prospect, college or NFL team',value:query,on:{input:e=>{query=e.target.value;refresh();}}});
  const available=h('input',{type:'checkbox',id:'rd-available',checked:onlyAvailable,on:{change:e=>{onlyAvailable=e.target.checked;refresh();}}});
  function refresh(){
   const q=query.trim().toLowerCase();
   const rows=players.filter(p=>(selectedFilter==='All'||p.pos===selectedFilter)&&(!onlyAvailable||shownState(p,m)==='Available')&&[p.name,p.college,p.team].some(v=>v.toLowerCase().includes(q)));
   count.textContent=rows.length+' sample prospects · NFL draft position and private rank are separate.';
   area.replaceChildren(rows.length?DataTable({caption:'Sample rookie prospects',tableClass:'rd-prospects',rows,columns:[{key:'rank',label:'My rank (private)',num:true,render:p=>rankText(p,m)},{key:'name',label:'Prospect',id0:true,render:p=>h('button',{type:'button',class:'ubtn fo-player'+(shownState(p,m)==='Selected'?' rd-taken':''),on:{click:e=>profile(p,e.currentTarget,m)}},prospect(p))},{key:'team',label:'NFL'},{key:'nflSlot',label:'NFL draft position'},{key:'college',label:'College'},{key:'state',label:'Draft status',render:p=>status(shownState(p,m))},{key:'action',label:practice||live?'Selection':'Private board',render:p=>practice||live?Button({label:practice?'Mock select '+p.name:'Select '+p.name,disabled:live||!currentPick(m)||shownState(p,m)!=='Available',onClick:e=>select(p,m,e.currentTarget)}):Button({label:'Rank '+p.name,disabled:ranked(p)>=0,onClick:()=>{addBoard(p);refresh();field.focus();}})}]}):Note('No matching sample prospects.'));
  }
  refresh();
  return [h('div',{class:'fo-controls rd-prospect-tools'},field,filterbar,h('label',{for:'rd-available'},available,' Available only')),count,area,legend()];
 }
 function board(m){
  const rows=personal.entries.map((e,i)=>({...e,p:getPlayer(e.id),rank:i+1}));let nextRank=0;
  for(const r of rows)r.currentRank=shownState(r.p,m)==='Selected'?null:++nextRank;
  function move(i,step){const j=i+step;if(j<0||j>=personal.entries.length)return;[personal.entries[i],personal.entries[j]]=[personal.entries[j],personal.entries[i]];draw();heading.focus();}
  const cols=[{key:'currentRank',label:'My rank',num:true},{key:'p',label:'Prospect',id0:true,render:r=>h('span',{class:shownState(r.p,m)==='Selected'?'rd-taken':null},prospect(r.p))},{key:'tier',label:'Tier',render:r=>h('input',{class:'field','aria-label':'Tier for '+r.p.name,value:r.tier,on:{input:e=>{personal.entries.find(x=>x.id===r.id).tier=e.target.value;}}})},{key:'note',label:'My note',render:r=>h('input',{class:'field','aria-label':'Note for '+r.p.name,value:r.note,on:{input:e=>{personal.entries.find(x=>x.id===r.id).note=e.target.value;}}})},{key:'status',label:'Draft status',render:r=>status(shownState(r.p,m))},{key:'original',label:'Original rank',num:true},{key:'actions',label:'Actions',render:r=>h('div',{class:'fo-controls'},Button({label:'Move up '+r.p.name,disabled:r.rank===1,onClick:()=>move(r.rank-1,-1)}),Button({label:'Move down '+r.p.name,disabled:r.rank===rows.length,onClick:()=>move(r.rank-1,1)}),Button({label:'Queue '+r.p.name,disabled:personal.queue.includes(r.id),onClick:()=>{queue(r.p);draw();heading.focus();}}))}];
  return [Note('Private sample board for '+franchise.name+' · kept in this tab only. No cross-device sync or commissioner access is implemented.'),rows.length?DataTable({caption:'Private sample draft board',rows,columns:cols}):Note('No ranked prospects. Add them in Prospects.'),h('h3',null,'My queue'),personal.queue.length?h('ol',{class:'ulist'},personal.queue.map(pid=>h('li',null,h('span',null,prospect(getPlayer(pid)),' ',status(shownState(getPlayer(pid),m))),Button({label:'Remove '+getPlayer(pid).name,onClick:()=>{personal.queue=personal.queue.filter(x=>x!==pid);draw();heading.focus();}})))):Note('No prospects queued.'),Note('Nothing is picked automatically from your queue. Taken prospects retain their original rank, tier and note.')];
 }
 function draftBoard(m){
  const pick=currentPick(m),order=m.order.filter(p=>!mine||p.franchiseId===id);
  const classFor=p=>'rd-cell'+(pick?.slot===p.slot?' rd-current':'')+(p.franchiseId===id?' rd-mine':'');
  const cell=(p,list=false)=>{
   const done=m.picks.find(x=>x.slot===p.slot),f=franchiseById(p.franchiseId),current=pick?.slot===p.slot;
   return h('div',{class:classFor(p), 'data-slot':p.slot,'data-pick-state':done?'confirmed':current?'current':'upcoming'},
    h('small',{class:'rd-slot'},p.slot),
    h('span',{class:'rd-pick-name'},h('strong',null,done?getPlayer(done.playerId).name:current?'On the clock':f.name),
      done||current?h('small',{class:'rd-block'},done?getPlayer(done.playerId).pos+' · '+f.name:f.name):null),
    list&&done?h('span',{class:'state confirmed'},'Selection confirmed'):list&&current?h('span',{class:'rd-current-label'},'On the clock'):null);
  };
  const rounds=[...new Set(order.map(p=>p.round))];
  const roundHeading=r=>h('span',{class:'rd-round-label'},h('strong',null,'Round '+r),r===6?h('small',null,'IDP, K, P · not tradeable'):null);
  const grid=h('div',{class:'rd-grid-scroll',role:'region',tabindex:'0','aria-label':'Sample draft board'},
    h('div',{class:'rd-grid'},rounds.map(r=>h('div',{class:'rd-grid-round'},roundHeading(r),order.filter(p=>p.round===r).map(p=>cell(p))))));
  const roundList=r=>{
   const entries=order.filter(p=>p.round===r);
   return h('section',{class:'rd-round-list'},h('div',{class:'rd-round-heading'},h('h3',null,'Round '+r),h('small',{class:'muted'},entries.filter(p=>m.picks.some(x=>x.slot===p.slot)).length+' of '+entries.length+' displayed picks made')),
    r===6?Note('IDP, K and P only · not tradeable'):null,entries.map(p=>cell(p,true)));
  };
  const list=layout==='By franchise'?h('section',{class:'rd-round-list rd-franchise-list'},h('h3',null,franchiseById(boardFranchise).name),order.filter(p=>p.franchiseId===boardFranchise).map(p=>cell(p,true))):h('div',{class:'rd-rounds'},[round,round+1].filter(r=>r<=ROOKIE_SCHEDULE.rounds).map(roundList));
  const remaining=m.order.slice(m.picks.length).filter(p=>p.franchiseId===id);
  return [h('div',{class:'rd-clock ondark'},h('div',null,h('small',{class:'muted'},'On the clock · hypothetical order'),h('strong',{class:'rd-big'},pick?h('span',null,h('span',{class:'rd-clock-slot'},pick.slot),' ',franchiseById(pick.franchiseId).name,pick.franchiseId===id?' · you':''):'Mock complete')),h('div',null,h('small',{class:'muted'},'Elapsed'),h('strong',null,'Not measured'),h('small',{class:'muted rd-block'},'Draft clock: proposed, not enforced')),h('div',null,h('small',{class:'muted'},'Your sample picks left'),h('strong',null,remaining.length?remaining.map(p=>p.slot).join(' · '):'None')),h('div',null,h('small',{class:'muted'},'Up next'),h('strong',null,m.order.slice(m.picks.length+1,m.picks.length+4).map(p=>p.slot+' '+franchiseById(p.franchiseId).name).join(' · ')||'None'))),
   h('div',{class:'research-presets rd-board-tools',role:'group','aria-label':'Draft board view'},['Grid','By round','By franchise'].map(v=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(layout===v),on:{click:()=>{layout=v;draw();heading.focus();}}},v)),Button({label:mine?'Show all picks':'My picks only',onClick:()=>{mine=!mine;draw();heading.focus();}}),layout==='By franchise'?h('label',null,'Franchise ',h('select',{class:'field','aria-label':'Board franchise',on:{change:e=>{boardFranchise=e.target.value;draw();heading.focus();}}},SIM_FRANCHISES.map(f=>h('option',{value:f.id,selected:f.id===boardFranchise},f.name)))):layout==='By round'?Array.from({length:ROOKIE_SCHEDULE.rounds},(_,i)=>i+1).map(r=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(round===r),on:{click:()=>{round=r;draw();heading.focus();}}},'Round '+r)):null),
   layout==='Grid'?grid:list,Note('Hypothetical order only. Outlined picks are yours. Confirmed sample selections do not mean contracts were applied. Pick ownership in Prepare is a separate sample Front Office record.')];
 }
 function queueRail(m){
  return h('aside',{class:'rd-side rd-queue','aria-label':'Private queue and recent picks'},h('h3',null,'My queue'),personal.queue.length?h('ol',{class:'ulist'},personal.queue.map(pid=>h('li',null,h('span',null,prospect(getPlayer(pid)),' ',status(shownState(getPlayer(pid),m)))))):Note('No prospects queued.'),
   Note('Private to this rehearsal. No automatic selections.'),
   h('h3',null,'Just picked'),m.picks.length?h('ul',{class:'ulist'},m.picks.slice(-3).reverse().map(p=>h('li',null,h('span',null,h('strong',null,p.slot),' ',prospect(getPlayer(p.playerId)),h('small',null,franchiseById(p.franchiseId).name+' · Selection confirmed'))))):Note('No sample picks yet.'));
 }

 function draw(){
  heading.textContent=active;
  panel.replaceChildren(heading);
  if(active==='Prepare'){
   panel.append(h('div',{class:'research-presets','aria-label':'Preparation views'},sub.map(s=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(section===s),on:{click:()=>navigate('Prepare',s)}},s))));
   if(section==='My picks')panel.append(...(local?[RecordedDraftPicks(LOCAL_STANDINGS.draft,id)]:picks()));
   else if(section==='Prospects')panel.append(...research(prepModel));
   else if(section==='My board')panel.append(...board(prepModel));
   else {
    panel.append(Note('Private mock draft · sample order, manually select for each franchise. Nothing is sent.'));
    panel.append(h('div',{class:'fo-controls'},Button({label:'Start full mock',onClick:()=>{mock=makeMock(id);round=1;mocks.set(id,mock);draw();heading.focus();}}),Button({label:'Practice Round 6',onClick:()=>{mock=makeMock(id,{round:6});round=6;mocks.set(id,mock);draw();heading.focus();}})));
    if(mock)panel.append(...draftBoard(mock),h('div',{class:'rd-two rd-research'},h('div',null,h('h3',null,'Prospects'),...research(mock,{practice:true})),queueRail(mock)));
   }
  }else if(active==='Draft Room'){
   if(scenario.id!=='draft')panel.append(Note('The draft isn’t running. No official order or selection authority is available.'),Button({label:'Open mock draft',onClick:()=>navigate('Prepare','Mock draft')}));
   else panel.append(...draftBoard(room),h('div',{class:'rd-two rd-research'},h('div',null,h('h3',null,'Prospects'),...research(room,{live:true}),Note('Select stays disabled until server eligibility is available.')),queueRail(room)));
  }else if(local&&active==='Results'){
   panel.append(RecordedDraftResults(LOCAL_STANDINGS.draft,{viewingId:id}));
  }else if(local&&active==='History'){
   panel.append(RecordedDraftResults(LOCAL_STANDINGS.draft,{historical:true,viewingId:id}));
  }else if(active==='Results'||active==='Mock results'){
   const m=mock||room;
   panel.append(Note(mock?'Mock results only · contracts not applied.':'Sample replay only · not official results.'),DataTable({caption:'Sample draft results',tableClass:'rd-results',rows:m.picks,columns:[{key:'slot',label:'Pick',id0:true},{key:'franchiseId',label:'Franchise',render:r=>FranchiseCell({franchise:franchiseById(r.franchiseId)})},{key:'playerId',label:'Player',render:r=>prospect(getPlayer(r.playerId))},{key:'status',label:'Selection',render:()=>status('Selected')},{key:'salary',label:'Projected annual salary',render:r=>money(contractForPick(r.slot).salary)},{key:'contract',label:'Contract application',render:()=> 'Not applied'}]}));
  }else panel.append(Note('Verified historical drafts are not available in this build. No historical picks or compensation records are invented.'));
 }
 draw();
 return h('div',{class:'pg research-page rd-page'},PageTitle('Rookie Draft',local?'Recorded picks and results · Local review':DRAFT_YEAR+' · Sample',Identity({franchise,slot:'eventBroadcast',optional:true})),h('nav',{class:'fo-nav','aria-label':'Rookie Draft sections'},tabs),panel);
}});
