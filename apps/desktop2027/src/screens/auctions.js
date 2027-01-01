import { halfUpText } from '../data/half_up.js';
import { Identity } from '../components/identity/identity.js';
import {h,append} from '../lib/dom.js';
import {defineScreen} from '../core/tier.js';
import {PageTitle,Note} from './shared.js';
import {DataTable} from '../components/table/table.js';
import {Button} from '../components/controls/controls.js';
import {PlayerCell,FranchiseCell} from '../components/cell/cell.js';
import {Money} from '../components/money/money.js';
import {openDialog} from '../components/dialog/dialog.js';
import {franchiseById} from '../data/sim_franchises.js';
import {LEAGUE as LOCAL_STANDINGS} from '../data/league_now.js';
import {LeagueAuctions} from '../components/auction/league_auctions.js';
import {AUCTION_EVENTS,INCREMENT,makeAuction,spending,priorCommitment,myStatus,validateBid,rehearseBid,checkBid,availableNominations,nominate,franchiseTracker} from '../data/sim_auctions.js';
const models=new Map(),views=new Map(),tabs=['Prepare','Room','Results','History'];
const money=value=>Money({value,unknown:'notVerified'});
const player=p=>PlayerCell({name:p.name,pos:p.pos,team:p.team});
const team=id=>FranchiseCell({franchise:franchiseById(id)});
const state=s=>h('span',{class:'state '+(['Leading','Bid placed','Won'].includes(s)?'confirmed':['Rejected','Outbid'].includes(s)?'error':s==='Not confirmed'?'not-verified':'replay')},s);
const facts=rows=>h('dl',{class:'ukv'},rows.flatMap(([k,v])=>[h('dt',null,k),h('dd',null,v)]));
export const auctionsScreen=defineScreen({id:'auctions',title:'Auctions',destination:'Auctions',tier: 'simulated',render:({franchise})=>{
 if(LOCAL_STANDINGS?.transactions)return LeagueAuctions({snapshot:LOCAL_STANDINGS,franchise});
 const id=franchise.id;let [event,active]=views.get(id)||[AUCTION_EVENTS[0],'Prepare'],filter='All',message='';
 const model=()=>{const key=id+':'+event;if(!models.has(key))models.set(key,makeAuction(id,event));return models.get(key);};
 const heading=h('h2',{id:'au-heading',tabindex:'-1'}),panel=h('section',{class:'fo-panel','aria-labelledby':'au-heading'});
 const nav=tabs.map(t=>h('button',{type:'button',class:'ubtn','aria-current':t===active?'page':null,on:{click:()=>{active=t;draw();}}},t));
 function redraw(){draw();heading.focus();}
 function bid(row,opener){
  const m=model(),min=Math.max(row.bid+INCREMENT,priorCommitment(m,row.key)+INCREMENT);
  const input=h('input',{id:'au-max',class:'field',type:'number',min,step:INCREMENT,value:min,'data-no-record':'',autocomplete:'off'});
  const outcome=h('select',{id:'au-outcome',class:'field'},[['leading','Leading'],['outbid','Outbid'],['rejected','Rejected'],['unconfirmed','Not confirmed']].map(([v,l])=>h('option',{value:v},l)));
  const error=h('p',{role:'status',class:'muted'});
  const impact=h('div',{class:'au-impact','aria-label':'Rehearsal budget impact'});
  function updateImpact(){
   const amount=Number(input.value),why=validateBid(m,row.key,amount),s=spending(m),old=priorCommitment(m,row.key);
   impact.replaceChildren(why?Note('Budget preview unavailable: '+why):facts([['Private commitments',h('span',null,money(s.committed),' → ',money(s.committed-old+amount))],['Available after commitments',h('span',null,money(s.available),' → ',money(s.available+old-amount))]]));
  }
  input.addEventListener('input',()=>{error.textContent='';updateImpact();});
  updateImpact();
  const sheet=openDialog({title:'Private proxy · '+row.name,returnFocus:opener,size:'large',body:[
   h('p',null,player(row),' · sample closes in '+row.closes+'h'),
   facts([['Current public bid',money(row.bid)],['High bidder',team(row.leader)],['Other owners’ proxy maxima','Withheld'],['Your current maximum',m.maxima.has(row.key)?money(m.maxima.get(row.key)):'No active commitment'],['Minimum next maximum',money(min)],['At most available for this maximum',m.pending?'Not verified':money(spending(m).available+priorCommitment(m,row.key))]]),
   h('div',{class:'au-bid-field'},h('label',{for:'au-max'},'Your new maximum (private)'),input,Note('Only you see this sample maximum. A raise replaces your prior commitment.')),
   h('h3',null,'Checks before a live bid'),facts([['Practice budget and increment','Validated by the rehearsal'],['Cut-then-rebid, roster and position eligibility','Not verified'],['Actual cap and auction timing','Not verified']]),
   h('h3',null,'If you lead at your maximum'),impact,
   h('div',{class:'au-bid-field'},h('label',{for:'au-outcome'},'Rehearsal outcome'),outcome),
   Note('A confirmed outbid releases the commitment. An unconfirmed bid must be checked before another submission. Nothing is sent to MFL.'),error],actions:[{label:'Cancel'},{label:'Confirm rehearsal bid',variant:'pri',keepOpen:true,onClick:api=>{
   const a=Number(input.value),why=validateBid(m,row.key,a);if(why){error.textContent=why;return;}
   const result=rehearseBid(m,row.key,a,outcome.value);message=result.error||result.receipt;api.close();redraw();
  }}]});
  sheet.layer.classList.add('au-bid-layer');
 }

 function tracker(m,preparation=false){
  return DataTable({caption:preparation?'Franchise research · no verified cap or roster figures':'Sample franchise auction tracker',tableClass:'au-tracker',rows:franchiseTracker(m),mineKey:r=>r.id===id,columns:preparation?[
    {key:'id',label:'Franchise',id0:true,render:r=>team(r.id)},{key:'cap',label:'Cap room',render:()=> 'Not verified'},{key:'spots',label:'Open roster spots',render:()=> 'Not verified'}]:[
    {key:'id',label:'Franchise',id0:true,render:r=>team(r.id)},{key:'nominations',label:'Nominated today',render:r=>r.nominations==null?'Not verified':r.nominations+' of 2'},{key:'remaining',label:'Practice allowance left',render:r=>r.remaining??'Not verified'},{key:'wins',label:'Sample wins',num:true},{key:'total',label:'Sample winning bids',num:true,render:r=>money(r.total)}]});
 }
 function prepare(m){
  const faa=event===AUCTION_EVENTS[0];
  const milestones=(faa?['Cutdown deadline','Auction opens','Final nomination day','Auction completes','Contract elections']:['Expired rookie eligibility','Auction opens','Nomination windows','Auction completes','Contract application']).map(name=>({name,when:'Not configured',status:'Not verified'}));
  return [h('div',{class:'au-summary au-prepare-summary'},h('div',null,h('small',{class:'muted'},'Actual event'),h('strong',null,'Not connected')),h('div',null,h('small',{class:'muted'},'2027 auction cap room'),h('strong',null,'Not verified')),h('div',null,h('small',{class:'muted'},'Practice budget'),h('strong',null,money(m.budget)))),
   h('div',{class:'au-workspace au-prepare'},h('div',{class:'au-ledger'},h('h3',null,'Milestones'),DataTable({caption:'Auction milestone configuration',tableClass:'au-milestones',rows:milestones,columns:[{key:'name',label:'Milestone',id0:true},{key:'when',label:'When'},{key:'status',label:'Status'}]}),
    h('h3',null,'The pool'),h('div',{class:'au-pool'},h('div',null,h('strong',null,'Preliminary'),Note('Research only. Actual eligibility is not verified.')),h('div',null,h('strong',null,'Confirmed'),Note('Server-validated pool not connected.'))),
    h('h3',null,'Franchise research'),tracker(m,true)),
    h('aside',{class:'au-rail','aria-label':'Auction preparation context'},h('h3',null,'Auction rehearsal'),Note('Practice nominations and proxy bidding in an isolated sample auction.'),Button({label:'Open auction rehearsal',variant:'pri',onClick:()=>{active='Room';redraw();}}),
    h('h3',null,'Event rules'),Note(faa?'FAA: nominations and bidding use the configured calendar and auction rules.':'ERA: separate event and eligible player pool. The draft is not held concurrently.'),facts([['Practice bid increment',money(INCREMENT)],['Practice nominations per day',2],['Actual auction opening','Not configured'],['Roster eligibility','Not verified']]),
    h('h3',null,'Where you stand'),h('a',{class:'ulink',href:'#/front-office'},'Front Office · Decisions & Cap Plan'),h('h3',null,'Research'),h('div',{class:'au-links'},h('a',{class:'ulink',href:'#/players'},'Players'),h('a',{class:'ulink',href:'#/statistics'},'Statistics'),h('a',{class:'ulink',href:'#/market'},'Market'))))];
 }
 function room(m){
  const s=spending(m),ordered=[...m.rows].sort((a,b)=>a.closes-b.closes),next=ordered[0],outbid=ordered.filter(r=>myStatus(m,r)==='Outbid'),leading=ordered.filter(r=>r.leader===id);
  const rows=ordered.filter(r=>filter==='All'||filter==='You lead'&&r.leader===id||filter==='Outbid'&&myStatus(m,r)==='Outbid'||filter==='LB / DB'&&['LB','DB'].includes(r.pos));
  const filterCounts={'All':ordered.length,'You lead':leading.length,'Outbid':outbid.length,'LB / DB':ordered.filter(r=>['LB','DB'].includes(r.pos)).length};
  // Each placement needs its own DOM node: appending the same node moves it.
  const availableText=()=>s.available==null?'Not verified':money(s.available);
  const ledger=h('div',{class:'au-ledger'},h('h3',null,'Active auctions'),h('div',{class:'fo-controls au-room-tools'},...['All','You lead','Outbid','LB / DB'].map(v=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(v===filter),on:{click:()=>{filter=v;redraw();}}},v+' · '+filterCounts[v])),Button({label:'Nominate',variant:'pri',disabled:!!m.pending||m.nominations>=2,onClick:e=>{
    const pool=availableNominations(m),f=h('select',{class:'field',id:'au-nominee'},pool.map(p=>h('option',{value:p.key},p.name+' · '+p.pos)));
    openDialog({title:'Rehearse nomination',returnFocus:e.currentTarget,body:[h('label',{for:'au-nominee'},'Sample player'),f,Note('A rehearsal nomination commits the opening increment only. Actual eligibility is not verified.')],actions:[{label:'Cancel'},{label:'Confirm rehearsal nomination',variant:'pri',keepOpen:true,onClick:api=>{message=nominate(m,f.value)?'Nominated':'Rejected';api.close();redraw();}}]});
   }})),rows.length?DataTable({caption:'Active sample auctions',tableClass:'au-active',rows,mineKey:r=>r.leader===id,columns:[
    {key:'name',label:'Player',id0:true,render:player},{key:'ppg',label:'Sample PPG',num:true,render:r=>Number.isFinite(r.ppg)?halfUpText(r.ppg):'Not available'},
    {key:'bid',label:'Public bid',num:true,render:r=>money(r.bid)},{key:'leader',label:'High bidder',render:r=>team(r.leader)},
    {key:'status',label:'Auction status',render:r=>h('span',null,state(myStatus(m,r)),m.maxima.has(r.key)?h('small',{class:'au-private-max muted'},'Your max · ',money(m.maxima.get(r.key)),' private'):null)},
    {key:'receipt',label:'My receipt',render:r=>m.receipts.has(r.key)?state(m.receipts.get(r.key)):'—'},{key:'bids',label:'Bids',num:true},{key:'closes',label:'Closes',render:r=>r.closes+'h · sample'},
    {key:'action',label:'Action',render:r=>Button({label:(r.leader===id?'Raise max · ':'Bid · ')+r.name,disabled:!!m.pending,onClick:e=>bid(r,e.currentTarget)})}]}):Note('No matching sample auctions.'),
   Note('Public bids are separate from your private maximum. Other owners’ proxy maxima are withheld.'),h('h3',null,'League tracker'),tracker(m));
  const rail=h('aside',{class:'au-rail','aria-label':'Spending power and outbid updates'},h('h3',null,'Spending power'),h('strong',{class:'rd-big au-available'},availableText()),Note('Rehearsal only · not cap room'),facts([['Actual cap ceiling','Not verified'],['Sample budget',money(m.budget)],['Reserve',money(m.reserve)],['Winning bids',money(s.wins)],['Private active maxima',money(s.committed)],['Available after commitments',money(s.available)]]),
   Note('Active maxima count in full; a confirmed outbid releases your commitment. A raise replaces it.'),
   h('h3',null,'Outbid · '+outbid.length),Note('Optional updates, not counted in Alerts.'),outbid.length?h('ul',{class:'ulist au-outbid'},outbid.map(r=>h('li',null,h('span',null,player(r),h('small',null,team(r.leader))),h('strong',null,money(r.bid)),h('small',null,r.closes+'h · sample')))):Note('No sample outbid updates.'));
  return [Note('Room rehearsal · independent fictional auction, not the current league calendar. All actions stay in this tab.'),h('div',{class:'au-summary ondark'},
   h('div',null,h('small',{class:'muted'},'Closes next'),h('strong',null,next?next.closes+'h · sample':'Not available'),next?h('small',null,player(next)):null),
   ...[['Active auctions',ordered.length,leading.length+' leading · '+outbid.length+' outbid'],['Won',m.won.length,'Sample results'],['Nominations today',m.nominations+' of 2','Practice allowance'],['Available to bid',availableText(),'After sample commitments']].map(([k,v,detail])=>h('div',null,h('small',{class:'muted'},k),h('strong',null,v),h('small',{class:'muted'},detail)))),
   h('p',{class:'au-ticker'},h('strong',null,'Just won'),player(m.won[0]),' · ',team(m.won[0].leader),' · ',money(m.won[0].bid)),
   h('p',{role:'status',class:'au-message'},message),
   m.pending?h('div',{class:'au-pending'},state('Not confirmed'),Note('Do not resubmit. Resolve the sample receipt first.'),Button({label:'Check status · applied',onClick:()=>{checkBid(m,true);message='Bid placed';redraw();}}),Button({label:'Check status · not changed',onClick:()=>{checkBid(m,false);message='Not changed';redraw();}})):null,
   h('div',{class:'au-workspace'},ledger,rail)];
 }

 function draw(){
  views.set(id,[event,active]);nav.forEach((b,i)=>tabs[i]===active?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));heading.textContent=active;const m=model();
  panel.replaceChildren(heading);
  if(active==='Prepare')panel.append(...prepare(m));
  else if(active==='Room')append(panel,room(m));
  else if(active==='Results')panel.append(Note('Sample results only. No contracts applied.'),DataTable({caption:'Sample winning bids',tableClass:'au-results',rows:m.won,mineKey:r=>r.leader===id,columns:[{key:'name',label:'Player',id0:true,render:player},{key:'leader',label:'Winner',render:r=>team(r.leader)},{key:'bid',label:'Winning bid',render:r=>money(r.bid)},{key:'status',label:'Outcome',render:()=>state('Won')},{key:'contract',label:'Contract',render:()=> 'Not applied'}]}));
  else panel.append(Note('Verified historical auction results are not available. No historical winners or amounts are invented.'));
 }
 draw();
 const picker=h('select',{id:'au-event',class:'field',on:{change:e=>{event=e.target.value;message='';filter='All';redraw();}}},AUCTION_EVENTS.map(v=>h('option',{value:v,selected:v===event},v)));
 return h('div',{class:'pg research-page au-page'},h('div',{class:'au-title'},PageTitle('Auctions','Sample',Identity({franchise,slot:'eventBroadcast',optional:true})),h('div',{class:'fo-controls'},h('label',{for:'au-event'},'Event'),picker)),h('nav',{class:'fo-nav','aria-label':'Auction sections'},nav),panel);
}});
