import {h,append} from '../lib/dom.js';
import {defineScreen} from '../core/tier.js';
import {PageTitle,Note} from './shared.js';
import {DataTable} from '../components/table/table.js';
import {Button} from '../components/controls/controls.js';
import {PlayerCell,FranchiseCell} from '../components/cell/cell.js';
import {Money} from '../components/money/money.js';
import {openDialog} from '../components/dialog/dialog.js';
import {franchiseById} from '../data/sim_franchises.js';
import {AUCTION_EVENTS,INCREMENT,makeAuction,spending,priorCommitment,myStatus,validateBid,rehearseBid,checkBid,availableNominations,nominate,franchiseTracker} from '../data/sim_auctions.js';
const models=new Map(),views=new Map(),tabs=['Prepare','Room','Results','History'];
const money=value=>Money({value,unknown:'notVerified'});
const player=p=>PlayerCell({name:p.name,pos:p.pos,team:p.team});
const team=id=>FranchiseCell({franchise:franchiseById(id)});
const state=s=>h('span',{class:'state '+(['Leading','Bid placed','Won'].includes(s)?'confirmed':['Rejected','Outbid'].includes(s)?'error':s==='Not confirmed'?'not-verified':'replay')},s);
const facts=rows=>h('dl',{class:'ukv'},rows.flatMap(([k,v])=>[h('dt',null,k),h('dd',null,v)]));
export const auctionsScreen=defineScreen({id:'auctions',title:'Auctions',destination:'Auctions',tier: 'simulated',render:({franchise})=>{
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
  openDialog({title:'Private proxy · '+row.name,returnFocus:opener,size:'large',body:[player(row),facts([['Current public bid',money(row.bid)],['High bidder',team(row.leader)],['Other owners’ proxy maxima','Withheld'],['Your current maximum',m.maxima.has(row.key)?money(m.maxima.get(row.key)):'No active commitment'],['Minimum next maximum',money(min)],['At most available for this maximum',m.pending?'Not verified':money(spending(m).available+priorCommitment(m,row.key))]]),h('label',{for:'au-max'},'Your new maximum (private)'),input,h('label',{for:'au-outcome'},'Rehearsal outcome'),outcome,Note('A raise replaces your prior commitment. A confirmed outbid releases it. Real cap, position, roster and timing checks are not connected.'),error],actions:[{label:'Cancel'},{label:'Confirm rehearsal bid',variant:'pri',keepOpen:true,onClick:api=>{
   const a=Number(input.value),why=validateBid(m,row.key,a);if(why){error.textContent=why;return;}
   const result=rehearseBid(m,row.key,a,outcome.value);message=result.error||result.receipt;api.close();redraw();
  }}]});
 }
 function prepare(m){
  return [h('div',{class:'au-summary'},h('div',null,h('small',{class:'muted'},'Actual event'),h('strong',null,'Not connected')),h('div',null,h('small',{class:'muted'},'2027 auction cap room'),h('strong',null,'Not verified')),h('div',null,h('small',{class:'muted'},'Practice budget'),h('strong',null,money(m.budget)))),
   h('div',{class:'rd-two'},h('div',null,h('h3',null,'Auction preparation'),Note('Practice nominations and proxy bidding using an isolated sample auction. Actual eligible player pool and opening dates are not verified.'),Button({label:'Open auction rehearsal',variant:'pri',onClick:()=>{active='Room';redraw();}}),h('h3',null,'Franchise research'),DataTable({caption:'Franchise research · no verified cap or roster figures',rows:franchiseTracker(m),columns:[{key:'id',label:'Franchise',id0:true,render:r=>team(r.id)},{key:'cap',label:'Cap room',render:()=> 'Not verified'},{key:'spots',label:'Open roster spots',render:()=> 'Not verified'}]})),h('aside',{class:'rd-side'},h('h3',null,'Event rules'),Note(event===AUCTION_EVENTS[0]?'FAA: nominations and bidding use the configured calendar and auction rules.':'ERA: separate event and eligible player pool. The draft is not held concurrently.'),facts([['Practice bid increment',money(INCREMENT)],['Practice nominations per day',2],['Actual auction opening','Not configured'],['Roster eligibility','Not verified']]),h('a',{class:'ulink',href:'#/front-office'},'Front Office')))];
 }
 function room(m){
  const s=spending(m),rows=m.rows.filter(r=>filter==='All'||filter==='You lead'&&r.leader===id||filter==='Outbid'&&myStatus(m,r)==='Outbid'||filter==='LB / DB'&&['LB','DB'].includes(r.pos));
  return [Note('Room rehearsal · independent fictional auction, not the current league calendar. All actions stay in this tab.'),h('div',{class:'au-summary'},...[['Closes next','Sample +1 hour'],['Active auctions',m.rows.length],['Won',m.won.length],['Nominations today',m.nominations],['Available to bid',s.available==null?'Not verified':money(s.available)]].map(([k,v])=>h('div',null,h('small',{class:'muted'},k),h('strong',null,v)))),
   h('p',{class:'au-ticker'},'Just won · ',player(m.won[0]),' · ',team(m.won[0].leader),' · ',money(m.won[0].bid)),
   h('p',{role:'status'},message),
   m.pending?h('div',{class:'au-pending'},state('Not confirmed'),Note('Do not resubmit. Resolve the sample receipt first.'),Button({label:'Check status · applied',onClick:()=>{checkBid(m,true);message='Bid placed';redraw();}}),Button({label:'Check status · not changed',onClick:()=>{checkBid(m,false);message='Not changed';redraw();}})):null,
   h('div',{class:'rd-two'},h('div',null,h('h3',null,'Active auctions'),h('div',{class:'fo-controls'},['All','You lead','Outbid','LB / DB'].map(v=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(v===filter),on:{click:()=>{filter=v;redraw();}}},v)),Button({label:'Nominate',variant:'pri',disabled:!!m.pending||m.nominations>=2,onClick:e=>{
    const pool=availableNominations(m),f=h('select',{class:'field',id:'au-nominee'},pool.map(p=>h('option',{value:p.key},p.name+' · '+p.pos)));
    openDialog({title:'Rehearse nomination',returnFocus:e.currentTarget,body:[h('label',{for:'au-nominee'},'Sample player'),f,Note('A rehearsal nomination commits the opening increment only. Actual eligibility is not verified.')],actions:[{label:'Cancel'},{label:'Confirm rehearsal nomination',variant:'pri',keepOpen:true,onClick:api=>{message=nominate(m,f.value)?'Nominated':'Rejected';api.close();redraw();}}]});
   }})),rows.length?DataTable({caption:'Active sample auctions',rows,columns:[{key:'name',label:'Player',id0:true,render:player},{key:'bid',label:'Public bid',num:true,render:r=>money(r.bid)},{key:'leader',label:'High bidder',render:r=>team(r.leader)},{key:'status',label:'Auction status',render:r=>state(myStatus(m,r))},{key:'receipt',label:'My receipt',render:r=>m.receipts.has(r.key)?state(m.receipts.get(r.key)):'—'},{key:'bids',label:'Bids',num:true},{key:'closes',label:'Closes',render:r=>r.closes+'h · sample'},{key:'action',label:'Action',render:r=>Button({label:(r.leader===id?'Raise max · ':'Bid · ')+r.name,disabled:!!m.pending,onClick:e=>bid(r,e.currentTarget)})}]}):Note('No matching sample auctions.')),
   h('aside',{class:'rd-side','aria-label':'Spending power'},h('h3',null,'Spending power'),h('strong',{class:'rd-big'},s.available==null?'Not verified':money(s.available)),Note('Rehearsal only · not cap room'),facts([['Actual cap ceiling','Not verified'],['Sample budget',money(m.budget)],['Reserve',money(m.reserve)],['Winning bids',money(s.wins)],['Private active maxima',money(s.committed)],['Available after commitments',money(s.available)]]),Note('Other franchises’ private maximums are withheld. Outbid updates are informational.'))),
   h('h3',null,'League tracker'),DataTable({caption:'Sample franchise auction tracker',rows:franchiseTracker(m),columns:[{key:'id',label:'Franchise',id0:true,render:r=>team(r.id)},{key:'nominations',label:'Nominated today',render:r=>r.nominations??'Not verified'},{key:'remaining',label:'Practice allowance left',render:r=>r.remaining??'Not verified'},{key:'wins',label:'Sample wins',num:true},{key:'total',label:'Sample winning bids',num:true,render:r=>money(r.total)}]})];
 }
 function draw(){
  views.set(id,[event,active]);nav.forEach((b,i)=>tabs[i]===active?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));heading.textContent=active;const m=model();
  panel.replaceChildren(heading);
  if(active==='Prepare')panel.append(...prepare(m));
  else if(active==='Room')append(panel,room(m));
  else if(active==='Results')panel.append(Note('Sample results only. No contracts applied.'),DataTable({caption:'Sample winning bids',rows:m.won,columns:[{key:'name',label:'Player',id0:true,render:player},{key:'leader',label:'Winner',render:r=>team(r.leader)},{key:'bid',label:'Winning bid',render:r=>money(r.bid)},{key:'status',label:'Outcome',render:()=>state('Won')},{key:'contract',label:'Contract',render:()=> 'Not applied'}]}));
  else panel.append(Note('Verified historical auction results are not available. No historical winners or amounts are invented.'));
 }
 draw();
 const picker=h('select',{id:'au-event',class:'field',on:{change:e=>{event=e.target.value;message='';filter='All';redraw();}}},AUCTION_EVENTS.map(v=>h('option',{value:v,selected:v===event},v)));
 return h('div',{class:'pg research-page au-page'},PageTitle('Auctions','Sample'),h('div',{class:'fo-controls'},h('label',{for:'au-event'},'Event'),picker),h('nav',{class:'fo-nav','aria-label':'Auction sections'},nav),panel);
}});
