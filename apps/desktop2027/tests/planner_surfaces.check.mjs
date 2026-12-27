// A plan that breaks a limit is never shown as fine, anywhere it is shown: the plan panel in all three shapes, the list of plans, the Cap Plan page and the
// line above it, a saved scenario, Compare, and what "Add to Cap Plan" says. What nobody knows reads as not known. Made-up teams, each from a numbered seed:
// PLANNER_SEED=123 node --test tests/planner_surfaces.check.mjs runs one. The limits are counted again here from the contracts, never with the planner's counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SEASON,CAP,known,lo,hi,pickKey} from '../src/data/planner.js';
import {officeTeam} from '../src/data/cap_team.js';
import {openDesk} from '../src/components/front_office/desk.js';
import {PlanPanel,PlanSelect} from '../src/components/front_office/plan_panel.js';
import {MyPlan} from '../src/components/front_office/plan_page.js';
import {CapHead,warningOf} from '../src/components/front_office/cap_head.js';
import {Saved} from '../src/components/front_office/scenarios.js';
import {PlanTrade} from '../src/components/front_office/trade_plan.js';
import {Compare} from '../src/components/front_office/compare_plans.js';
import {plansFor} from '../src/components/front_office/deals.js';
import {dice,league,MINE,OTHER} from './lib/planner_world.mjs';
import {onPage,drawn,read,leagueSays,leagueSilent} from './lib/planner_page.mjs';

const TEAMS=440,ONLY=process.env.PLANNER_SEED,seeds=ONLY?[Number(ONLY)]:Array.from({length:TEAMS},(_,i)=>20280000+i),K=n=>n*1000,OFFENSE=['QB','RB','WR','TE'];
const TRADED={kind:'trade',on:'2026-11-20T12:00:00-05:00'},CLAIMED={kind:'blindBid',on:'2026-12-09T09:00:00-05:00'};
const THEMES=['loaded','three','tags','mym','rs','low','high','taxi','next','cap','later'];
/** A made-up team that starts inside every limit but close to one of them (the seed says which), and a plan of moves that may go over it. */
function crowded(seed){
 const d=dice(seed),theme=THEMES[seed%THEMES.length],is=(...l)=>l.includes(theme),people=[],moves=[];let n=100;
 const add=(type,left,o={})=>{const id=String(n++);people.push({id,pos:d.pick(['QB','RB','WR','TE','LB','DB','DL','PK']),type,left,...o});return id;},times=(k,fn)=>Array.from({length:k},fn);
 const loaded=o=>add('Vet-FAA-BL',[K(8),K(12)],{average:K(10),loaded:1,...o}),each=()=>K(is('cap','later')?d.int(60,95):d.int(5,14));
 times(is('loaded')?d.int(4,5):d.int(0,2),()=>loaded());
 const long=times(is('three')?d.int(5,6):is('rs')?5:is('cap','later')?4:d.int(0,2),()=>add('Vet-FAA',Array(3).fill(each())));
 const traded=times(is('loaded','three','tags')?2:d.int(0,1),()=>add('Vet-FAA',[K(d.int(3,20))],{paid:[K(5)],got:TRADED})),claimed=times(is('mym','three')?2:d.int(0,1),()=>add('Vet-WW',[K(d.int(1,9))],{got:CLAIMED}));
 if(is('next'))times(d.int(15,18),()=>add('Vet-FAA',[K(2),K(2)]));
 const active=people.length,filler=Math.max(3,(is('low')?d.int(27,28):is('high')?d.int(29,30):28)-active);
 const taxi=times(is('taxi')?d.int(8,10):d.int(1,4),(_,i)=>add('Rookie-Draft',[K(2),K(2)],{st:'TAXI_SQUAD',paid:[K(2)],draft:{year:2025,round:3},rookie:1,...(i?{}:{pos:'LB'})}));
 const theirs=times(d.int(0,2),()=>d.chance(.6)?loaded({fid:OTHER}):add('Vet-FAA',Array(3).fill(K(9)),{fid:OTHER})),of=id=>people.find(p=>p.id===id);
 for(const id of traded)if(d.chance(.85)){const c=of(id),both=(c.left[0]+(OFFENSE.includes(c.pos)?20000:5000))*2;moves.push(is('tags')?{k:'tag',id}:is('loaded')||d.chance(.4)?{k:'ext',id,years:2,first:Math.ceil(both/5000)*1000}:{k:'ext',id,years:is('three')?2:d.int(1,2)});}
 for(const id of claimed)if(d.chance(.85))moves.push(is('tags')?{k:'tag',id}:{k:'mym',id,years:is('three')?3:d.int(2,3)});
 for(const id of long)if(d.chance(is('rs')?.9:is('cap')?0:.4)){const a=of(id).left[0];moves.push(is('rs','loaded')||d.chance(.6)?{k:'rs',id,to:[a-K(1),a+K(1)]}:is('later')?{k:'rs',id,to:[Math.ceil(a*2/5000)*1000,a*2-Math.ceil(a*2/5000)*1000]}:{k:'cut',id,at:d.pick(['now','end'])});}
 times(is('high')?2:d.chance(.2)?1:0,(_,i)=>taxi[i]&&moves.push({k:'up',id:taxi[i]}));times(is('low')?d.int(1,3):d.chance(.2)?1:0,()=>moves.push({k:'cut',id:String(901+d.int(0,filler-1)),at:'now'}));
 if(is('tags'))times(2,()=>moves.push({k:'tag',id:String(901+d.int(0,filler-1))}));
 const free=long.filter(id=>!moves.some(m=>m.id===id));if(free.length&&theirs.length&&d.chance(.5))moves.push({k:'trade',tid:'t',fid:OTHER,out:[free[0]],in:theirs,po:[],pi:[],cs:0,cg:0});
 // now and then the same player twice, so a move is left out
 if(moves.length&&d.chance(.15))moves.push({k:'cut',id:moves[0].id??long[0],at:'end'});else if(!moves.length)moves.push({k:'cut',id:'901',at:'now'});
 const seen=new Set(),list=d.shuffle(moves).filter(m=>{const key=JSON.stringify(m);return !seen.has(key)&&seen.add(key);});
 const picks=[1,2,3,4,5].filter(()=>d.chance(is('taxi','next')?.9:.5)).map(r=>[r]),pk={'2027-6-0001':{taxi:is('taxi')||d.chance(.5)}};for(const [r] of picks)pk[`2027-${r}-0001`]=r===1?{slot:d.int(1,12)}:{taxi:is('taxi')||!is('next')&&d.chance(.5)};
 const buys=is('next')||d.chance(.2)?times(is('next')?d.int(5,9):d.int(1,3),(_,i)=>({id:'b'+i,pos:'WR',amt:K(d.int(1,9)),years:d.int(1,3)})):[],used=is('mym')?d.int(3,4):d.int(0,2),charges=d.pick([0,K(5),K(20)]);
 return {people,filler,plan:{moves:list,pk,buys},o:{filler,picks},used,charges,theme};
}
/**
 * The limits, counted by hand: 27 to 30 players, ten on taxi and one of them a defender, five loaded, six with three years left, four mid-year deals, three restructures, one tag a side,
 * and $300,000. counted: the moves that count. A cut's own price is the planner's; everything else comes from the contracts. -> the limits it breaks, in words.
 */
function broken({people,filler,plan,used,charges},items){
 const at=new Map(people.filter(p=>!p.fid).map(p=>[p.id,{now:[...p.left],y:[...p.left],loaded:p.loaded?1:0,was:p.loaded?1:0,rookie:p.rookie,taxi:p.st==='TAXI_SQUAD',guard:p.st==='TAXI_SQUAD'&&['DL','LB','DB'].includes(p.pos)}])),out=[],tags={offense:0,defense:0};
 for(let i=0;i<filler;i++)at.set(String(901+i),{now:[2000],y:[2000],loaded:0,was:0});
 let mym=used,rs=0,active=filler+people.filter(p=>!p.fid&&!p.st).length,charge=charges,hidden=false,spent=filler*2000+people.reduce((a,p)=>a+(p.fid||p.st?0:p.left[0]),0),over=false,step=false;const posOf=id=>people.find(p=>p.id===id)?.pos??['QB','RB','WR','TE','PK','PN','DL','LB','DB'][(Number(id)-900)%9];
 for(const {m,ok,pen,d} of items){
  if(!ok)continue;const c=at.get(m.id),had=active;
  if(m.k==='cut'){charge+=known(pen)?pen:0;hidden||=!known(pen);if(m.at==='now'){at.delete(m.id);if(!c.taxi){active--;spent-=c.now[0];}}else{c.y=[c.y[0]];}}
  if(m.k==='tag'){tags[OFFENSE.includes(posOf(m.id))?'offense':'defense']++;const pay=d[1];hidden||=!known(pay);c.y=[c.y[0],known(pay)?-pay:0];}
  if(m.k==='mym'){mym++;c.y=Array(m.years).fill(c.y[0]);c.left=m.years;}
  if(m.k==='ext'){const each=known(d[1])?-d[1]:0;c.y=[c.y[0],...(m.first==null?Array(m.years).fill(each):[m.first,-d[2]])];c.left=c.y.length;if(m.first!=null&&m.first!==-d[2])c.loaded=c.was=1;}
  if(m.k==='rs'){rs++;c.y=[c.y[0],...m.to];c.loaded=1;}
  if(m.k==='up'){c.taxi=false;active++;spent+=c.now[0];}
  over||=spent>CAP&&m.k!=='trade';step||=active<27&&active<had||active>30&&active>had;   // MFL turns the move itself down, whatever comes next
  if(m.k==='trade'){for(const id of m.out)spent-=at.get(id).now[0];for(const id of m.in)spent+=people.find(q=>q.id===id).left[0];for(const id of m.out)at.get(id).y=[at.get(id).y[0]];for(const id of m.in){const p=people.find(q=>q.id===id);at.set(id,{y:[0,...p.left.slice(1)],loaded:p.loaded?1:0,was:0,came:1});}}
 }
 const all=[...at.values()],on=all.filter(c=>c.y.length>1),count=(l,test)=>l.filter(test).length,say=(bad,words)=>{if(bad)out.push(words);};
 say(count(all,c=>!c.came&&c.was)>5||count(on,c=>c.loaded)>5,'loaded contracts');
 say(count(all,c=>!c.came&&!c.rookie&&(c.left??c.now.length)===3)>6||count(on,c=>!c.rookie&&c.y.length===4)>6,'three-year contracts');
 say(tags.offense>1||tags.defense>1,'tags');say(mym>4,'mid-year deals');say(over&&spent>CAP,'cap in 2026');say(rs>3,'restructures');say(step||active<27||active>30,'active roster now');
 const down=Object.entries(plan.pk).filter(([,v])=>v.taxi===true).length,up=Object.values(plan.pk).length-down;
 say(count(on,c=>c.taxi)+down>10,'taxi squad');say(plan.moves.length&&!count(all,c=>c.taxi&&c.guard),'no taxi defender');say(count(on,c=>!c.taxi)+up+plan.buys.length>30,'players for 2027');
 say(count([...at],([id,c])=>c.y.length>1&&!c.taxi&&posOf(id)==='QB')>5,'quarterbacks');
 const pays=k=>on.reduce((a,c)=>a+(c.taxi?0:c.y[k]??0),0),cost=Object.entries(plan.pk).reduce((a,[key,v])=>{const r=Number(key.split('-')[1]);return a+(r===1?K(Math.max(5,16-v.slot)):v.taxi?0:K({2:5,3:2,4:2,5:2,6:1}[r]));},0),buy=k=>plan.buys.filter(b=>b.years>=k).reduce((a,b)=>a+b.amt,0);
 for(const k of [1,2,3])say(CAP-pays(k)-cost-buy(k)-(k===1?charge:0)<0,'cap in '+(SEASON+k));
 const ready=count(on,c=>!c.taxi)+up+plan.buys.length,left=CAP-pays(1)-cost-buy(1)-charge;say(left>=0&&ready<27&&(27-ready)*1000>left,'money to reach 27 players');
 return {out,hidden};
}

const BAD=/breaks a rule|broke a rule|can’t stand as it is|not counted|isn’t counted|to check|over a limit/i,OPEN=/(is|was)n’t (known|settled)|not known|at most|breaks a rule|broke a rule|can’t stand as it is|not counted|to check|over a limit/i;
/** The words on every surface that shows this plan, by name. */
function surfaces(d,team){
 const {book}=d,plan=book.plan,out={},page={isConnected:true};
 for(const [name,width] of [['panel, open',1600],['panel, strip',1200],['panel, bar',375]]){globalThis.innerWidth=width;const p=PlanPanel(page,()=>d,{shown:true});p.draw();out[name]=p.host.textContent;}
 globalThis.innerWidth=1600;out['Cap Plan page']=read(MyPlan(d));out['the line above']=`${warningOf(d)??''} ${drawn(CapHead(d)).all(p=>String(p.className).split(' ').includes('fo-bar'))[0].textContent}`;
 // Add to Cap Plan: the last move goes in on its own, so what it says is about the plan it makes. When it takes another move's place the plan is a different one
 const last=plan.moves.at(-1),old=last&&{cut:last.at==='now'?{id:last.id,kind:'cut'}:null,tag:{id:last.id,kind:'tag'},ext:{id:last.id,kind:'extend',years:last.years,...(last.first==null?{}:{first:last.first})},rs:{id:last.id,kind:'restructure',to:last.to}}[last.k];
 if(old){const kept=plan.moves;book.setMoves(kept.slice(0,-1));void d.x;const d2=openDesk(d.snapshot,team);const said=plansFor(team).put(old);void d2;if(book.plan.moves.length===kept.length)out['Add to Cap Plan']=said;book.setMoves(kept);}
 const id=book.keep('Kept',{snap:d.E.capture(book.plan,{now:d.now}),txt:[],pk:[],at:d.now});
 const fresh=()=>openDesk(d.snapshot,team);d.view.scenario=null;out['saved list']=drawn(Saved(fresh())).all(p=>p.className==='fo-saved')[0].textContent;
 d.view.scenario=id;d.view.check=null;out['saved scenario']=read(Saved(fresh()));d.view.scenario=null;
 // the list of plans and Compare, with an empty plan open so this one is only named there
 const mine=plan.id;book.add();d.view.compareOff=[];const e=fresh();out['plan list']=PlanSelect(e,'x').children.find(o=>o.attrs.value===mine).textContent;
 const rows=drawn(Compare(e)).all(p=>p.tagName==='TR'),problems=rows.find(r=>r.children[0]?.textContent==='Problems'),head=rows[0],col=text=>head.children.findIndex(c=>c.textContent.startsWith(text));
 out['Compare, live']=problems.children[col('My plan')].textContent;out['Compare, saved']=problems.children[col('Kept')].textContent;
 return out;
}
/** Opens a made-up team with its plan in the book. */
function withTeam(t,fn,says={}){
 leagueSays({charges:t.charges,used:t.used,...says});
 try{return onPage(said=>{const s=league(t.people,t.o),team=officeTeam(s,MINE),d=openDesk(s,team);d.book.edit(b=>{b.list=[{id:'mine',n:'My plan',...structuredClone(t.plan)}];b.cur='mine';b.saved=[];b.checks=[];});return fn(openDesk(s,team),team,said);});}finally{leagueSilent();}
}

/** One example of each, with how many there were. */
const first=missed=>Object.fromEntries(Object.entries(missed).map(([name,list])=>[name,`${list.length} plans, the first ${list[0]}`]));

test('surfaces: a plan over any limit is never shown as fine, on every made-up team and every place a plan is shown',()=>{
 const hit={},missed={},fine={broken:0,clean:0};
 for(const seed of seeds)withTeam(crowded(seed),(d,team)=>{
  const t=crowded(seed),{out,hidden}=broken(t,d.x.items),left=d.x.items.some(i=>!i.ok),where=`seed ${seed}: ${out.join(', ')||'moves left out'}`;
  if(!out.length&&!left){fine.clean++;if(!hidden)assert.deepEqual(d.x.stop,[],`seed ${seed}: nothing is broken, but it says so`);return;}
  fine.broken++;for(const w of out)hit[w]=(hit[w]??0)+1;
  for(const [name,text] of Object.entries(surfaces(d,team)))if(!BAD.test(text))(missed[name]??=[]).push(`${where}. It says: ${text.slice(0,300)}`);
 });
 assert.deepEqual(first(missed),{},'shown with no word of what is wrong');
 if(!ONLY){assert.ok(fine.broken>60&&fine.clean>5,JSON.stringify(fine));for(const w of ['loaded contracts','three-year contracts','tags','mid-year deals','restructures','active roster now','taxi squad','no taxi defender','players for 2027','cap in 2026','cap in 2027','cap in 2028'])assert.ok(hit[w]>=2,`${w}: only ${hit[w]??0} made-up plans break it. ${JSON.stringify(hit)}`);}
});
test('surfaces: a plan with something nobody knows reads as not known, never as fine',()=>{
 const missed={};
 for(const seed of seeds.slice(0,110))for(const says of [{charges:null},{complete:false}])withTeam(crowded(seed),(d,team)=>{
  assert.equal(known(d.x.room[1]),false);assert.equal(lo(d.x.room[1]),null);assert.ok(hi(d.x.room[1])!=null);
  for(const [name,text] of Object.entries(surfaces(d,team)))if(!OPEN.test(text))(missed[name]??=[]).push(`seed ${seed}. It says: ${text.slice(0,300)}`);
 },says);
 assert.deepEqual(first(missed),{},'shown with no word of what isn’t known');
});
test('surfaces: a plan with nothing wrong and nothing unknown gets no warning',()=>{
 const t={people:[{id:'1',pos:'WR',type:'Vet-FAA',left:[K(20),K(20),K(20)]},{id:'2',pos:'LB',type:'Rookie-Draft',left:[K(2),K(2)],paid:[K(2)],st:'TAXI_SQUAD',draft:{year:2025,round:3}}],plan:{moves:[{k:'cut',id:'1',at:'end'}],pk:{'2027-6-0001':{taxi:true}},buys:[]},o:{},used:0,charges:0};
 withTeam(t,(d,team)=>{assert.deepEqual([d.x.stop,d.x.warn,d.x.asks],[[],[],[]]);for(const name of ['panel, strip','panel, bar','plan list','the line above','Add to Cap Plan','Compare, live','Compare, saved','saved list']){const text=surfaces(d,team)[name];if(text!==undefined)assert.doesNotMatch(text,OPEN,name+': '+text);d.book.edit(b=>{b.list=b.list.slice(0,1);b.cur='mine';b.saved=[];});}});
});

// ---- every pair of moves on one player ----
const PAIR_PEOPLE=[{id:'1',pos:'WR',type:'Vet-WW',left:[K(5)],got:CLAIMED},{id:'2',pos:'RB',type:'Vet-FAA',left:[K(9)],paid:[K(9)],got:TRADED},{id:'3',pos:'WR',type:'Vet-FAA',left:[K(10),K(10),K(10)]},{id:'4',pos:'TE',type:'Rookie-Draft',left:[K(12),K(12)],paid:[K(12)],draft:{year:2025,round:1}},
 {id:'5',pos:'LB',type:'Rookie-Draft',left:[K(2),K(2)],paid:[K(2)],st:'TAXI_SQUAD',draft:{year:2025,round:3}},{id:'8',pos:'RB',type:'Vet-FAA',left:[K(6),K(6)],fid:OTHER}];
const EACH=id=>({cutNow:{k:'cut',id,at:'now'},cutEnd:{k:'cut',id,at:'end'},ext:{k:'ext',id,years:1},ext2:{k:'ext',id,years:2},tag:{k:'tag',id},mym:{k:'mym',id,years:2},rs:{k:'rs',id,to:[K(8),K(12)]},opt:{k:'opt',id},up:{k:'up',id},trade:{k:'trade',tid:'t',fid:OTHER,out:[id],in:['8'],po:[],pi:[],cs:0,cg:0}});
test('surfaces: of two moves on one player, one that can’t follow the other is never shown as a fine plan, for every pair in both orders',()=>{
 const t={people:PAIR_PEOPLE,filler:26,plan:{moves:[],pk:{'2027-6-0001':{taxi:true}},buys:[]},o:{filler:26},used:0,charges:0},missed={};let left=0,both=0;
 withTeam(t,(d,team)=>{
  for(const id of ['1','2','3','4','5'])for(const [a,first] of Object.entries(EACH(id)))for(const [b,second] of Object.entries(EACH(id))){
   d.book.edit(x=>{x.list=[{id:'mine',n:'My plan',moves:structuredClone([first,second]),pk:t.plan.pk,buys:[]}];x.cur='mine';x.saved=[];x.checks=[];});
   const now=openDesk(d.snapshot,team),out=now.x.items.filter(i=>!i.ok);if(!out.length){both++;continue;}
   left++;assert.ok(out.every(i=>i.why.length>10));
   for(const [name,text] of Object.entries(surfaces(now,team)))if(!BAD.test(text))(missed[name]??=[]).push(`${a} then ${b} on player ${id}. It says: ${text.slice(0,200)}`);
  }
 });
 assert.deepEqual(first(missed),{});assert.ok(left>300&&both>10,`${left} left out, ${both} both counted`);
});

test('surfaces: the trade page says which limit a trade breaks for the other team, not only for yours',()=>{
 const people=[{id:'1',pos:'WR',type:'Vet-FAA',left:[K(5),K(5)]},{id:'2',pos:'LB',type:'Vet-FAA',left:[K(5),K(5)]},...Array.from({length:30},(_,i)=>({id:String(100+i),pos:'WR',type:'Vet-FAA',left:[K(2),K(2)],fid:OTHER}))],t={people,plan:{moves:[],pk:{},buys:[]},o:{},used:0,charges:0};
 withTeam(t,d=>{
  const page=(out,get)=>{d.view.trade={k:'trade',tid:'t',fid:OTHER,out,in:get,po:[],pi:[],cs:0,cg:0};return read(PlanTrade(d));};
  assert.match(page(['1','2'],['100']),/With this trade, .*31 players for 2027/);assert.doesNotMatch(page(['1'],['100']),/With this trade, /);d.view.trade=null;
 });
});

test('surfaces: a change that breaks a rule says which one at once: adding, taking out, undo and redo',()=>{
 const t={people:[{id:'1',pos:'WR',type:'Vet-FAA',left:[K(5)]},{id:'2',pos:'QB',type:'Vet-FAA',left:[K(5)]},{id:'5',pos:'LB',type:'Rookie-Draft',left:[K(2),K(2)],paid:[K(2)],st:'TAXI_SQUAD',draft:{year:2025,round:3}}],filler:25,plan:{moves:[],pk:{'2027-6-0001':{taxi:true}},buys:[]},o:{filler:25},used:0,charges:0};
 withTeam(t,(d,team,said)=>{
  const TWO=/This breaks a rule\. .*tag/i,FEW=/This breaks a rule\. That leaves 26 on the active roster/;
  d.toggle({k:'tag',id:'1'});assert.doesNotMatch(said(),/breaks a rule/);d.toggle({k:'tag',id:'2'});assert.match(said(),TWO);d.undo();assert.doesNotMatch(said(),/breaks a rule/);d.redo();assert.match(said(),TWO);
  d.change(()=>d.book.setMoves([]));d.toggle({k:'up',id:'5'});d.toggle({k:'cut',id:'901',at:'now'});assert.doesNotMatch(said(),/breaks a rule/);d.takeOut(0);assert.match(said(),FEW);
 });
});
