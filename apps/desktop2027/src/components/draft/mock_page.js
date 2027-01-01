// Prepare › Mock draft: private and hypothetical, in this browser. Real order rules, holders, salaries and Round 6 positions; pretend picks. It says so in a
// band across the top, and it has no way to reach MFL. Other franchises are simulated by where the NFL drafted each player: a fact, not anyone's ranking.
import {h} from '../../lib/dom.js';
import {PositionChip} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {StatePanel} from '../state/state.js';
import {openDialog} from '../dialog/dialog.js';
import {toggles} from '../player/browse.js';
import {Note} from '../../screens/shared.js';
import {store} from '../../core/store.js';
import {announce,releaseAnnouncement} from '../../core/announcer.js';
import {searchKey} from '../../data/player_index.js';
import {csv} from '../../data/draft_class.js';
import {boardBook} from '../../data/draft_board.js';
import {capRoom} from '../../data/cap_room.js';
import {POSITIONS,ROOKIE_SCHEDULE,rookieContract,isAmount,moneyExact,plural,snapshotDateLabel} from '../../format/index.js';
import {currentView,firstRoundPlaces} from '../game_day/playoffs/model.js';
import {ROUND_SIX_POSITIONS} from './draft_model.js';
import {oneOrder} from './order_model.js';
import {STYLES,MOST_SAVED,TOTAL,chance,shuffled,drawSix,newMock,slotsOf,onClock,statusIn,pick,takeBack,giveSlot,runTo,pretendPick,haul,mockShelf} from './mock_model.js';
import {lists,StatusChip} from './prospects_page.js';
import {nflOrder,nflSpot,nflWords} from './prospect_facts.js';
import {team,fname,select,search,heading,quiet,button,range,StackTable,teams,saveFile,redraw,lines,readOn} from './bits.js';
const Band=()=>h('div',{class:'dr-mockband',role:'note'},h('b',null,'Mock draft'),h('span',null,'Private and hypothetical · nothing is sent to MFL, Discord or the league · only you can see it'),h('span',{class:'dr-end'},'Not a prediction'));
/** How the other franchises pick, in words that are true of the list in use. */
const wayText=(way,list)=>way==='past'?'Simulated like past UPS drafts':list.real&&list.id!=='mine'?'Simulated by NFL draft position':'Simulated straight down the list';
const PER=ROOKIE_SCHEDULE.picksPerRound,newSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]>>>1;
const remember={pos:'all',query:'',from:'list',tab:'players',rounds:null};
/** One full order for practice. 'high': the higher seed wins each game left. 'random': each game left goes either way. Before the playoff teams are set it is a plain shuffle. */
export function practiceOrder(snapshot,how,seed,now=Date.now()/1000){
 const view=currentView(snapshot,null,now);let step=0;
 return oneOrder(view,how==='high'?g=>g.high:g=>chance(seed,step++)<.5?g.a:g.b)??shuffled([...firstRoundPlaces(view).keys()].sort(),i=>chance(seed,i));
}
export function MockDraft(snapshot,id){
 const year=snapshot.season+1,shelf=mockShelf(store,id),{inventory,history}=snapshot.draft,out=h('div',{class:'dr-view dr-mock'}),view=currentView(snapshot,null),set=[...firstRoundPlaces(view).values()].every(p=>p.places?.length===1);
 const byNfl=l=>l.id==='mine'||!l.real?l:{...l,rows:[...l.rows].sort((a,b)=>nflOrder(a)-nflOrder(b)||a.name.localeCompare(b.name)).map((p,i)=>({...p,rank:i+1}))};
 const all=lists(snapshot,id).map(byNfl),setup={list:all[0].id,how:view.sides?'high':'random',way:'list'};
 let mock=shelf.now?.year===year?shelf.now:null,shown=20;
 const say=text=>{releaseAnnouncement('mock');announce('mock',text);};
 const listOf=m=>all.find(l=>l.id===m.list)??null,keep=m=>{mock=m;shelf.set(m);};
 const opts=()=>({players:listOf(mock).rows,history,inventory});
 const start=()=>{const seed=newSeed(),order=practiceOrder(snapshot,setup.how,seed);keep(newMock({id:'k'+seed,name:'Mock draft',at:Date.now(),me:id,year,list:setup.list,way:setup.way,order,drawn:drawSix(order,seed),seed}));shown=20;draw();clock()?.focus();remember.rounds=null;say('Mock draft started.');};
 const clock=()=>out.querySelector('.dr-clock h2');
 function setupView(){
  const saved=shelf.saved;
  return [Band(),
   h('div',{class:'dr-two dr-picks-two'},h('div',null,h('section',{class:'dr-setup'},heading('Set up a mock draft'),h('div',{class:'fo-controls'},
     select('mk-list','Players',all.map(l=>[l.id,l.label]),setup.list,v=>{setup.list=v;draw();document.getElementById('mk-list')?.focus();}),
     select('mk-order','Order for Rounds 1 to 5',view.sides?set?[['high','As the playoffs settled it']]:[['high','Higher seed wins every game left'],['random','Games left go either way']]:[['random','A random order']],setup.how,v=>{setup.how=v;}),
     select('mk-way','Other franchises',ways(all.find(l=>l.id===setup.list)),setup.way,v=>{setup.way=v;})),
    listNote(all.find(l=>l.id===setup.list)),button('Start a mock draft',start,{pri:true,fk:'start'})),
   saved.length?h('section',null,heading('Past mocks ('+saved.length+')'),StackTable({caption:'Past mock drafts',rows:saved,columns:[{key:'name',label:'Name',id0:true},{key:'at',label:'Started',render:m=>m.at===null?quiet('Not recorded'):snapshotDateLabel(new Date(m.at).toISOString().slice(0,10))},{key:'n',label:'Picks made',num:true,render:m=>m.picks.length+' of '+TOTAL},{key:'list',label:'Players',render:m=>listOf(m)?.label??quiet('That list is gone')},
    {key:'go',label:'',bare:true,render:m=>h('span',{class:'dr-acts'},button('Open',()=>{if(!listOf(m))return;keep(m);draw();clock()?.focus();},{name:'Open '+m.name,disabled:!listOf(m),fk:'open:'+m.id}),button('Delete',()=>{shelf.forget(m.id);draw();say(m.name+' was deleted.');},{name:'Delete '+m.name,fk:'del:'+m.id}))}]})):h('section',null,heading('Past mocks (0)'),h('p',{class:'muted'},'None yet. Save one while you run it, and it stays here until you delete it.'))),
    h('div',{class:'dr-rail'},thisMock(),h('section',null,heading('What is real here'),h('ul',{class:'dr-bullets'},[set?'The order the playoffs settled.':view.sides?'The playoff brackets. The order shown is one way they could end.':'Nothing about the order yet: the playoff teams aren’t set.','Who holds each '+year+' pick today.','Salaries, and only '+ROUND_SIX_POSITIONS.join(', ')+' in Round 6.'].map(t=>h('li',null,t))),h('p',{class:'dr-src'},'MFL future picks, '+readOn(snapshot.draft.snapshotDate)+'. Every pick by another franchise and the Round 6 order are pretend.'))))];
 }
 const ways=list=>STYLES.map(([w])=>[w,wayText(w,list)]);
 const thisMock=()=>[h('section',null,heading('This mock'),lines([['Who sees it','Only you'],['Sent anywhere','Never'],['Uses','Your private board and queue'],['Past mocks','Kept privately on this device, deletable']])),
  h('section',null,heading('Not the same as rehearsal'),h('p',{class:'dr-src'},'The commissioner’s rehearsal tests the real draft tools on a practice copy. A mock draft is your own private practice.'))];
 const listNote=l=>h('p',{class:'muted'},l.id==='sample'?'Made-up players, because the '+year+' class isn’t listed yet.':l.id==='mine'?'Your own list, in your order.':'Real players from the '+l.year+' class, as if none had been drafted here yet. In the order the NFL drafted them: a fact, not a ranking.');
 function runView(){
  const {players}=opts(),list=listOf(mock),slots=slotsOf(mock,inventory),n=onClock(mock),now=n===null?null:slots[n],by=new Map(players.map(p=>[p.id,p])),b=boardBook(store,id,list.id),mine=haul(mock,opts()),round=now?.round??null,ahead=slots.slice(mock.picks.length).filter(s=>s.team===id),yours=now?.team===id;
  const room=capRoom({snapshot,franchiseId:id,season:year}),known=isAmount(room.room)?room.room:null;
  const move=(next,text,focus=true)=>{keep(next);draw();if(focus)clock()?.focus();if(text)say(text);};
  const take=p=>{const next=pick(mock,p,true);if(next)move(next,slots[n].label+': '+p.name+' to '+fname(now.team)+'.');};
  const run=(stop,most)=>{const next=runTo(mock,{...opts(),stop,most});move(next,plural(next.picks.length-mock.picks.length,'pick')+' made.');};
  const mark=slot=>{const p=by.get(mock.picks[slot.n]),on=slot.n===n,own=slot.team===id,hand=mock.mine.includes(slot.n),who=slot.team?fname(slot.team):'Not available';
   return h('li',{class:'dr-slot'+(own?' is-mine':'')+(on?' is-now':'')+(p?' is-made':'')+(p&&!own&&!hand?' is-sim':''),'aria-current':on?'step':null},h('span',{class:'dr-slot-n'},slot.label+(p&&!own&&!hand?' · simulated':'')+(p||on?'':' ')),p?h('b',null,p.name):on?h('b',null,own?'Your pick':'On the clock'):null,
    h('span',{class:'dr-slot-t'},(p?(p.pos??'Position not known')+' · ':'')+who+(own&&p?' · you':'')+(hand&&!own?' · chosen by you':'')+(mock.given[slot.n]&&!p?' (moved)':'')));};
  const salary=now?rookieContract(now.label):null;
  const top=now?h('div',{class:'dr-clock'+(yours?' is-yours':'')},h('div',null,h('p',{class:'dr-tag'},'Mock pick '+now.label),h('h2',{tabindex:'-1'},yours?'Your pick':fname(now.team)+' is up'),h('p',{class:'muted'},moneyExact(salary.salary)+' a season for 3 years'+(salary.option?', 4th-year option at '+moneyExact(salary.option.salary):'')+(now.earnedBy&&now.earnedBy!==now.team?' · earned by '+fname(now.earnedBy):'')+(round===ROOKIE_SCHEDULE.rounds?' · '+ROUND_SIX_POSITIONS.join(', ')+' only':''))),
    h('div',{class:'dr-acts'},yours?null:button(ahead.length?'Go to my next pick, '+ahead[0].label:'Finish the draft',()=>run(ahead.length?id:null),{pri:true,fk:'next'}),yours?null:button('One pick',()=>run(null,1),{fk:'one'}),
     yours?button('Pick for me',()=>{const p=pretendPick(mock,players,history);if(p)take(p);},{fk:'forme'}):null,button('Undo',()=>move(takeBack(mock),'The last pick was taken back.'),{disabled:!mock.picks.length,fk:'undo'})))
   :h('div',{class:'dr-clock'},h('div',null,h('p',{class:'dr-tag'},'Mock draft'),h('h2',{tabindex:'-1'},'The mock draft is over'),h('p',{class:'muted'},'You took '+plural(mine.rows.length,'player')+'.')),h('div',{class:'dr-acts'},button('Undo',()=>move(takeBack(mock),'The last pick was taken back.'),{fk:'undo'})));
  const pool=()=>{const q=remember.query,board=remember.from!=='list',base=remember.from==='board'?b.order.map(i=>by.get(i)).filter(Boolean):remember.from==='queue'?b.queue.map(i=>by.get(i)).filter(Boolean):players;
   return base.filter(p=>!mock.picks.includes(p.id)&&(remember.pos==='all'||p.pos===remember.pos)&&(!q||searchKey(p.name+' '+(p.college??'')+' '+(p.team??'')).includes(q)));};
  const table=h('div',{class:'dr-view'});
  const drawPool=()=>{const open=p=>statusIn(mock,p)==='Available',all=pool(),rows=[...all.filter(open),...all.filter(p=>!open(p))],part=rows.slice(0,shown);redraw(table,[h('p',{role:'status',class:'muted cap',tabindex:'-1'},plural(rows.length,'player')+' left'+(rows.length>part.length?' · first '+part.length+' shown':'')),rows.length?StackTable({caption:'Players left in the mock draft',tableClass:'dr-pool',rows:part,columns:[{key:'mine',label:'My rank',num:true,render:p=>b.rank(p.id)??quiet('–')},{key:'name',label:'Player',id0:true,render:p=>h('span',{class:'dr-player'},p.pos?PositionChip(p.pos):null,h('b',null,p.name))},
    {key:'nfl',label:'NFL draft position',render:p=>nflSpot(p)??quiet(list.real?nflWords(p):'Not available')},{key:'go',label:'Pick',bare:true,render:p=>{const s=statusIn(mock,p);return s==='Available'&&now?button(yours?'Pick':'Pick for them',()=>take(p),{name:(yours?'Pick ':'Pick for them, '+fname(now.team)+': ')+p.name,fk:'pick:'+p.id,pri:yours}):StatusChip(s);}}]}):StatePanel({kind:'empty',title:remember.from==='list'?'No players match':'No one from that list is left'}),rows.length>part.length?button('Show more',()=>{shown+=30;drawPool();},{fk:'more'}):null],()=>table.querySelector('[role=status]'));};
  drawPool();
  const givePick=opener=>{const later=slots.filter(s=>s.n>=mock.picks.length&&s.round<ROOKIE_SCHEDULE.rounds);let at=String(later[0].n),to=later[0].team;const who=()=>select('mk-to','Give it to',teams,to,v=>{to=v;}),hold=h('div',null,who());
   openDialog({title:'Pretend a pick moved',returnFocus:opener,body:h('div',{class:'dr-card'},h('p',null,'Only in this mock draft. It isn’t an offer to anyone.'),select('mk-slot','Pick',later.map(s=>[String(s.n),s.label+', '+fname(s.team)]),at,v=>{at=v;to=slots[+v].team;hold.replaceChildren(who());}),hold),actions:[{label:'Cancel',reason:'cancel'},{label:'Move it',variant:'pri',onClick:()=>{const next=giveSlot(mock,+at,to);if(next)move(next,slots[+at].label+' now belongs to '+fname(to)+' in this mock draft.',false);}}]});};
  const exportIt=()=>saveFile('ups-mock-draft.csv',csv([['MOCK DRAFT, NOT REAL'],['pick','team','earned_by','player','position','salary'],...slots.slice(0,mock.picks.length).map(s=>{const p=by.get(mock.picks[s.n]);return [s.label,fname(s.team),s.earnedBy?fname(s.earnedBy):'Random draw',p?.name,p?.pos,rookieContract(s.label).salary];})]));
  const viaOf=s=>s.earnedBy&&s.earnedBy!==s.team?h('small',{class:'muted'},'via '+fname(s.earnedBy)):null,yourSlots=slots.filter(s=>s.team===id),comingCost=ahead.reduce((n,s)=>n+rookieContract(s.label).salary,0);
  const haulView=h('section',{class:'dr-haul-list'},heading('Your mock picks'),yourSlots.length?StackTable({caption:'Your mock picks',tableClass:'dr-mypicks',rows:yourSlots.map(s=>({...s,player:by.get(mock.picks[s.n])??null,deal:rookieContract(s.label)})),columns:[{key:'label',label:'Pick',id0:true,render:s=>h('span',{class:'dr-orig'},s.label,viaOf(s))},
    {key:'player',label:'Your choice',render:s=>s.player?h('span',{class:'dr-player dr-got'},h('b',null,s.player.name),h('small',{class:'muted'},[s.player.pos??'Position not known',s.player.team].filter(Boolean).join(' · '))):quiet(s===ahead[0]?'Next':'To come')},{key:'nfl',label:'NFL draft position',render:s=>s.player?list.real?nflWords(s.player):quiet('Not available'):null},{key:'mine',label:'My rank',num:true,render:s=>s.player?b.rank(s.player.id)??quiet('Not ranked'):null},
    {key:'deal',label:'Rookie contract',sub:'calculated',num:true,render:s=>h('span',null,Money({value:s.deal.salary}),' × '+s.deal.years)}].map(c=>c.id0?c:{...c,render:s=>c.render(s)??h('span',{class:'sr-only'},'Not picked yet')})}):h('p',{class:'muted'},'You hold no picks in this mock.'));
  const cost=h('section',null,heading('What it costs a season'),lines([['Contracts won so far',Money({value:mine.cost})],['Picks still to come',ahead.length?Money({value:comingCost}):'None'],['Full salary, all of them',Money({value:mine.cost+comingCost})],
   ['Counted if Rounds 2 to 6 go on the taxi squad',Money({value:mine.top+ahead.filter(s=>s.round===1).reduce((n,s)=>n+rookieContract(s.label).salary,0)})],['Projected '+year+' cap room after the ones you’ve won',known===null?'Not available':known-mine.cost<0?moneyExact(mine.cost-known)+' over':h('span',null,room.atMost?'At most ':'',Money({value:known-mine.cost})),known!==null&&known-mine.cost<0?'is-over':null]]),h('p',{class:'dr-src'},'Rookie salary schedule. Cap room is projected from MFL contracts, '+readOn(snapshot.rosters?.snapshotDate??snapshot.snapshotDate)+'.'));
  const LAST=ROOKIE_SCHEDULE.rounds,pairs=Array.from({length:LAST/2},(_,i)=>[String(i),'Rounds '+(i*2+1)+'–'+(i*2+2)+' of '+LAST]),at=remember.rounds??String(Math.floor(((round??1)-1)/2)),rounds=Array.from({length:LAST},(_,i)=>h('section',{class:'dr-round',hidden:at!=='all'&&Math.floor(i/2)!==Number(at)?true:null},h('h3',null,'Round '+(i+1)),h('ol',null,slots.slice(i*PER,(i+1)*PER).map(mark))));
  const saveIt=()=>{const named=h('input',{class:'field',id:'mk-name',maxlength:'40',value:mock.name});openDialog({title:'Save to past mocks',body:h('label',{class:'fo-field',for:'mk-name'},'Name',named),actions:[{label:'Cancel',reason:'cancel'},{label:'Save',variant:'pri',onClick:()=>{const m={...mock,name:named.value.trim()||'Mock draft'};if(shelf.save(m)){keep(m);say('Saved.');}else say('You can save '+MOST_SAVED+' mocks. Delete one first.');draw();}}]});};
  const board=h('section',null,h('h2',{class:'sr-only'},'Mock board'),h('div',{class:'dr-rounds'},rounds),h('p',{class:'dr-src dr-foot'},h('span',null,'Dashed: simulated pick for another franchise'),h('span',null,'Outlined: your picks, chosen by you'),h('span',null,mock.way==='list'&&list.real&&list.id!=='mine'?'Simulated picks follow NFL draft position, a fact; they are not anyone’s ranking or advice':'Simulated picks are pretend; they are not anyone’s ranking or advice'))),left=now?h('div',{class:'dr-view'},heading('Players left'),toggles('From',[['list','The list'],['board','My board'],['queue','My queue']],remember.from,v=>{remember.from=v;shown=20;drawPool();}).node,toggles('Position',[['all','All'],...POSITIONS.map(p=>[p,p])],remember.pos,v=>{remember.pos=v;shown=20;drawPool();}).node,h('div',{class:'fo-controls'},search('mk-search','Player, college or NFL team',v=>{remember.query=v;shown=20;drawPool();},remember.query)),table):null;
  const order=set?'As the playoffs settled it':'One way the '+year+' order could end',redo=()=>{keep(null);remember.rounds=null;draw();out.querySelector('[data-fk=start]')?.focus();say('Ready for a new mock draft.');};
  return [Band(),h('div',{class:'dr-toolbar'},h('span',{class:'dr-chip'},h('span',{class:'muted'},'Order '),order),select('mk-way','Other franchises',ways(list),mock.way,v=>{keep({...mock,way:v});draw();document.getElementById('mk-way')?.focus();}),select('mk-rounds','Rounds',[...pairs,['all','All']],at,v=>{remember.rounds=v;draw();document.getElementById('mk-rounds')?.focus();}),
    h('div',{class:'dr-acts dr-end'},button('Restart',redo,{fk:'over'}),button('Save to past mocks',saveIt,{fk:'save'}))),top,board,
   h('div',{class:'dr-two dr-picks-two'},h('div',null,haulView,left),h('div',{class:'dr-rail'},thisMock(),cost,h('section',null,heading('Try something else'),h('div',{class:'dr-acts'},n!==null&&n<PER*5?button('Pretend a pick moved',e=>givePick(e.currentTarget),{fk:'give'}):null,button('Download the picks',exportIt,{disabled:!mock.picks.length,fk:'export'}))))),
   h('details',{class:'player-how'},h('summary',null,'How other franchises are simulated'),Note('By NFL draft position: the first player left, in the order the NFL drafted them, who can be picked. Like past UPS drafts: a position is drawn from what UPS franchises really took in that round since 2012, then the first player left at that position. Your own list is used in your order.'),Note('It isn’t a prediction, and nobody is rated here.'))];
 }
 function draw(){
  if(mock&&!listOf(mock)){out.replaceChildren(Band(),StatePanel({kind:'unavailable',title:'The list this mock used is gone',body:'Start a new one, or bring your list back in Prospects.',action:button('Start over',()=>{keep(null);draw();})}));return;}
  redraw(out,mock?runView():setupView(),()=>clock()??out.querySelector('button'));
 }
 draw();return [out];
}
