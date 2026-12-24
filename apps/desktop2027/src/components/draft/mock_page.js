// Prepare › Mock draft: practice in this browser. Real order rules, holders, salaries and Round 6 positions; pretend picks. It says Practice everywhere it
// could be mistaken for the draft, and it has no way to reach MFL.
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
import {lists,nflSpot,StatusChip} from './prospects_page.js';
import {team,fname,select,search,heading,quiet,button,range,StackTable,teams,saveFile,redraw} from './bits.js';
const PER=ROOKIE_SCHEDULE.picksPerRound,newSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]>>>1;
const remember={pos:'all',query:'',from:'list',tab:'players'};
/** One full order for practice. 'high': the higher seed wins each game left. 'random': each game left goes either way. Before the playoff teams are set it is a plain shuffle. */
export function practiceOrder(snapshot,how,seed,now=Date.now()/1000){
 const view=currentView(snapshot,null,now);let step=0;
 return oneOrder(view,how==='high'?g=>g.high:g=>chance(seed,step++)<.5?g.a:g.b)??shuffled([...firstRoundPlaces(view).keys()].sort(),i=>chance(seed,i));
}
export function MockDraft(snapshot,id){
 const year=snapshot.season+1,shelf=mockShelf(store,id),{inventory,history}=snapshot.draft,out=h('div',{class:'dr-view dr-mock'}),view=currentView(snapshot,null),set=[...firstRoundPlaces(view).values()].every(p=>p.places?.length===1);
 const all=lists(snapshot,id),setup={list:all[0].id,how:view.sides?'high':'random',way:'past'};
 let mock=shelf.now?.year===year?shelf.now:null,shown=20;
 const say=text=>{releaseAnnouncement('mock');announce('mock',text);};
 const listOf=m=>all.find(l=>l.id===m.list)??null,keep=m=>{mock=m;shelf.set(m);};
 const opts=()=>({players:listOf(mock).rows,history,inventory});
 const Practice=text=>h('div',{class:'dr-practice',role:'note'},h('b',null,'Practice'),h('span',null,text));
 const start=()=>{const seed=newSeed(),order=practiceOrder(snapshot,setup.how,seed);keep(newMock({id:'k'+seed,name:'Mock draft',at:Date.now(),me:id,year,list:setup.list,way:setup.way,order,drawn:drawSix(order,seed),seed}));shown=20;draw();clock()?.focus();say('Practice draft started.');};
 const clock=()=>out.querySelector('.dr-clock h3');
 function setupView(){
  const saved=shelf.saved;
  return [heading('Mock draft'),Practice('Nothing here reaches MFL or anyone else. It stays in this browser.'),
   h('div',{class:'dr-two'},h('div',null,h('section',{class:'dr-setup'},h('h3',null,'Set up a practice draft'),h('div',{class:'fo-controls'},
     select('mk-list','Players',all.map(l=>[l.id,l.label]),setup.list,v=>{setup.list=v;draw();document.getElementById('mk-list')?.focus();}),
     select('mk-order','Order for Rounds 1 to 5',view.sides?set?[['high','As the playoffs settled it']]:[['high','Higher seed wins every game left'],['random','Games left go either way']]:[['random','A random order']],setup.how,v=>{setup.how=v;}),
     select('mk-way','Other teams pick',STYLES,setup.way,v=>{setup.way=v;})),
    listNote(all.find(l=>l.id===setup.list)),button('Start practice draft',start,{pri:true,fk:'start'}))),
    h('aside',{class:'dr-aside'},h('h2',null,'What is real here'),h('ul',{class:'dr-bullets'},[set?'The order the playoffs settled.':view.sides?'The playoff brackets. The order shown is one way they could end, not a prediction.':'Nothing about the order yet: the playoff teams aren’t set.','Who holds each '+year+' pick today.','Salaries, and only '+ROUND_SIX_POSITIONS.join(', ')+' in Round 6.'].map(t=>h('li',null,t))),h('h3',null,'What is pretend'),h('ul',{class:'dr-bullets'},['Every pick by another team.','The Round 6 order. The real one is drawn before the draft.'].map(t=>h('li',null,t))))),
   saved.length?h('section',null,heading('Saved mocks'),StackTable({caption:'Saved mock drafts',rows:saved,columns:[{key:'name',label:'Name',id0:true},{key:'at',label:'Started',render:m=>m.at===null?quiet('Not recorded'):snapshotDateLabel(new Date(m.at).toISOString().slice(0,10))},{key:'n',label:'Picks made',num:true,render:m=>m.picks.length+' of '+TOTAL},{key:'list',label:'Players',render:m=>listOf(m)?.label??quiet('That list is gone')},
    {key:'go',label:'',bare:true,render:m=>h('span',{class:'dr-acts'},button('Open',()=>{if(!listOf(m))return;keep(m);draw();clock()?.focus();},{name:'Open '+m.name,disabled:!listOf(m),fk:'open:'+m.id}),button('Delete',()=>{shelf.forget(m.id);draw();say(m.name+' was deleted.');},{name:'Delete '+m.name,fk:'del:'+m.id}))}]})):null];
 }
 const listNote=l=>h('p',{class:'muted'},l.id==='sample'?'Made-up players, because the '+year+' class isn’t listed yet.':l.id==='mine'?'Your own list, in your order.':'Real players from the '+l.year+' class, as if none had been drafted here yet.');
 function runView(){
  const {players}=opts(),list=listOf(mock),slots=slotsOf(mock,inventory),n=onClock(mock),now=n===null?null:slots[n],by=new Map(players.map(p=>[p.id,p])),b=boardBook(store,id,list.id),mine=haul(mock,opts()),round=now?.round??null,ahead=slots.slice(mock.picks.length).filter(s=>s.team===id),yours=now?.team===id;
  const room=capRoom({snapshot,franchiseId:id,season:year}),known=isAmount(room.room)?room.room:null;
  const move=(next,text,focus=true)=>{keep(next);draw();if(focus)clock()?.focus();if(text)say(text);};
  const take=p=>{const next=pick(mock,p,true);if(next)move(next,slots[n].label+': '+p.name+' to '+fname(now.team)+'.');};
  const run=(stop,most)=>{const next=runTo(mock,{...opts(),stop,most});move(next,plural(next.picks.length-mock.picks.length,'pick')+' made.');};
  const mark=slot=>{const p=by.get(mock.picks[slot.n]),on=slot.n===n;return h('li',{class:'dr-slot'+(slot.team===id?' is-mine':'')+(on?' is-now':'')+(p?' is-made':''),'aria-current':on?'step':null},h('span',{class:'dr-slot-n'},slot.label),h('span',{class:'dr-slot-t'},slot.team?fname(slot.team):'Not available',mock.given[slot.n]&&!p?h('small',null,' (moved)'):null),h('b',null,p?[p.pos?h('span',{class:'dr-slot-p'},p.pos,' '):null,p.name]:on?'On the clock':''));};
  const salary=now?rookieContract(now.label):null;
  const top=now?h('div',{class:'dr-clock'+(yours?' is-yours':'')},h('div',null,h('p',{class:'dr-tag'},'Practice pick '+now.label),h('h3',{tabindex:'-1'},yours?'Your pick':fname(now.team)+' is up'),h('p',{class:'muted'},moneyExact(salary.salary)+' a season for 3 years'+(salary.option?', 4th-year option at '+moneyExact(salary.option.salary):'')+(now.earnedBy&&now.earnedBy!==now.team?' · earned by '+fname(now.earnedBy):'')+(round===ROOKIE_SCHEDULE.rounds?' · '+ROUND_SIX_POSITIONS.join(', ')+' only':''))),
    h('div',{class:'dr-acts'},yours?null:button(ahead.length?'Go to my next pick, '+ahead[0].label:'Finish the draft',()=>run(ahead.length?id:null),{pri:true,fk:'next'}),yours?null:button('One pick',()=>run(null,1),{fk:'one'}),
     yours?button('Pick for me',()=>{const p=pretendPick(mock,players,history);if(p)take(p);},{fk:'forme'}):null,button('Undo',()=>move(takeBack(mock),'The last pick was taken back.'),{disabled:!mock.picks.length,fk:'undo'})))
   :h('div',{class:'dr-clock'},h('div',null,h('p',{class:'dr-tag'},'Practice draft'),h('h3',{tabindex:'-1'},'The practice draft is over'),h('p',{class:'muted'},'You took '+plural(mine.rows.length,'player')+'.')),h('div',{class:'dr-acts'},button('Undo',()=>move(takeBack(mock),'The last pick was taken back.'),{fk:'undo'})));
  const pool=()=>{const q=remember.query,board=remember.from!=='list',base=remember.from==='board'?b.order.map(i=>by.get(i)).filter(Boolean):remember.from==='queue'?b.queue.map(i=>by.get(i)).filter(Boolean):players;
   return base.filter(p=>!mock.picks.includes(p.id)&&(remember.pos==='all'||p.pos===remember.pos)&&(!q||searchKey(p.name+' '+(p.college??'')+' '+(p.team??'')).includes(q)));};
  const table=h('div',{class:'dr-view'});
  const drawPool=()=>{const rows=pool(),part=rows.slice(0,shown);redraw(table,[h('p',{role:'status',class:'muted cap',tabindex:'-1'},plural(rows.length,'player')+' left'+(rows.length>part.length?' · first '+part.length+' shown':'')),rows.length?StackTable({caption:'Players left in the practice draft',tableClass:'dr-pool',rows:part,columns:[{key:'rank',label:'List',num:true},{key:'mine',label:'My rank',num:true,render:p=>b.rank(p.id)??quiet('–')},{key:'name',label:'Player',id0:true,render:p=>h('span',{class:'dr-player'},p.pos?PositionChip(p.pos):null,h('b',null,p.name))},
    {key:'nfl',label:'NFL draft',render:p=>nflSpot(p)??quiet(list.real?'Not drafted':'Not available')},{key:'go',label:'Pick',bare:true,render:p=>{const s=statusIn(mock,p);return s==='Available'&&now?button(yours?'Pick':'Pick for them',()=>take(p),{name:(yours?'Pick ':'Pick for them, '+fname(now.team)+': ')+p.name,fk:'pick:'+p.id,pri:yours}):StatusChip(s);}}]}):StatePanel({kind:'empty',title:remember.from==='list'?'No players match':'No one from that list is left'}),rows.length>part.length?button('Show more',()=>{shown+=30;drawPool();},{fk:'more'}):null],()=>table.querySelector('[role=status]'));};
  drawPool();
  const givePick=opener=>{const later=slots.filter(s=>s.n>=mock.picks.length&&s.round<ROOKIE_SCHEDULE.rounds);let at=String(later[0].n),to=later[0].team;const who=()=>select('mk-to','Give it to',teams,to,v=>{to=v;}),hold=h('div',null,who());
   openDialog({title:'Pretend a pick moved',returnFocus:opener,body:h('div',{class:'dr-card'},h('p',null,'Only in this practice draft. It isn’t an offer to anyone.'),select('mk-slot','Pick',later.map(s=>[String(s.n),s.label+', '+fname(s.team)]),at,v=>{at=v;to=slots[+v].team;hold.replaceChildren(who());}),hold),actions:[{label:'Cancel',reason:'cancel'},{label:'Move it',variant:'pri',onClick:()=>{const next=giveSlot(mock,+at,to);if(next)move(next,slots[+at].label+' now belongs to '+fname(to)+' in this practice draft.',false);}}]});};
  const exportIt=()=>saveFile('ups-practice-draft.csv',csv([['PRACTICE DRAFT, NOT REAL'],['pick','team','earned_by','player','position','salary'],...slots.slice(0,mock.picks.length).map(s=>{const p=by.get(mock.picks[s.n]);return [s.label,fname(s.team),s.earnedBy?fname(s.earnedBy):'Random draw',p?.name,p?.pos,rookieContract(s.label).salary];})]));
  const haulView=h('section',{class:'dr-haul'},h('h3',null,'Your practice picks'),mine.rows.length?h('ul',{class:'dr-got'},mine.rows.map(r=>h('li',null,h('span',{class:'dr-slot-n'},r.label),h('span',{class:'dr-player'},r.player?.pos?PositionChip(r.player.pos):null,h('b',null,r.player?.name??'Not available')),Money({value:r.deal.salary})))):h('p',{class:'muted'},'None yet.'),
   h('dl',{class:'dr-sum'},h('div',null,h('dt',null,'Cost a season'),h('dd',null,Money({value:mine.cost}))),mine.top!==mine.cost?h('div',null,h('dt',null,'Counted if Rounds 2 to 6 go to the taxi squad'),h('dd',null,Money({value:mine.top}))):null,h('div',null,h('dt',null,year+' cap room after these'),h('dd',{class:known!==null&&known-mine.cost<0?'is-over':null},known===null?'Not available':known-mine.cost<0?moneyExact(mine.cost-known)+' over':Money({value:known-mine.cost})))),
   h('p',{class:'muted cap'},ahead.length?'Still to come: '+ahead.map(s=>s.label).join(', ')+'.':'You have no picks left.'));
  const rounds=Array.from({length:ROOKIE_SCHEDULE.rounds},(_,i)=>h('section',{class:'dr-round'},h('h3',null,'Round '+(i+1)),h('ol',null,slots.slice(i*PER,(i+1)*PER).map(mark))));
  const saveIt=()=>{const named=h('input',{class:'field',id:'mk-name',maxlength:'40',value:mock.name});openDialog({title:'Save this mock',body:h('label',{class:'fo-field',for:'mk-name'},'Name',named),actions:[{label:'Cancel',reason:'cancel'},{label:'Save',variant:'pri',onClick:()=>{const m={...mock,name:named.value.trim()||'Mock draft'};if(shelf.save(m)){keep(m);say('Saved.');}else say('You can save '+MOST_SAVED+' mocks. Delete one first.');draw();}}]});};
  const board=h('section',null,heading('Practice board'),h('div',{class:'dr-rounds'},rounds)),left=now?h('div',{class:'dr-view'},h('h3',null,'Players left'),toggles('From',[['list','The list'],['board','My board'],['queue','My queue']],remember.from,v=>{remember.from=v;shown=20;drawPool();}).node,toggles('Position',[['all','All'],...POSITIONS.map(p=>[p,p])],remember.pos,v=>{remember.pos=v;shown=20;drawPool();}).node,h('div',{class:'fo-controls'},search('mk-search','Player, college or NFL team',v=>{remember.query=v;shown=20;drawPool();},remember.query)),table):null;
  return [heading('Mock draft'),Practice('Pretend picks with '+(list.id==='sample'?'made-up players':list.id==='mine'?'your own list':'the '+list.year+' class')+'. Nothing here reaches MFL.'),top,
   ...now?[h('div',{class:'dr-mock-grid'},left,haulView),board]:[haulView,board],
   h('div',{class:'fo-controls'},n!==null&&n<PER*5?button('Pretend a pick moved',e=>givePick(e.currentTarget),{fk:'give'}):null,button('Save this mock',saveIt,{fk:'save'}),button('Download the picks',exportIt,{disabled:!mock.picks.length,fk:'export'}),button('Start over',()=>{keep(null);draw();out.querySelector('[data-fk=start]')?.focus();say('Ready for a new practice draft.');},{fk:'over'})),
   h('details',{class:'player-how'},h('summary',null,'How other teams pick'),Note('Like past UPS drafts: a position is drawn from what UPS teams really took in that round since 2012, then the first player left on the list at that position. Straight down the list: the first player left who can be picked.'),Note('It isn’t a prediction. The list is in its source’s order, and nobody is rated here.'))];
 }
 function draw(){
  if(mock&&!listOf(mock)){out.replaceChildren(heading('Mock draft'),StatePanel({kind:'unavailable',title:'The list this mock used is gone',body:'Start a new one, or bring your list back in Prospects.',action:button('Start over',()=>{keep(null);draw();})}));return;}
  redraw(out,mock?runView():setupView(),()=>clock()??out.querySelector('button'));
 }
 draw();return [out];
}
