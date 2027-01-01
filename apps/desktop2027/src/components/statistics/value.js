// Value: production against one money measure, as approved. The chart names the players that matter and every dot can be read; beside it are the players with
// the most points and the biggest money in the same population, and the measures that aren't ready yet. The table holds every player with exact values.
// Facts side by side: no grade, no line that says who is worth it and no single score.
import {followState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {Money} from '../money/money.js';
import {PlayerButton,TeamMark,comparison} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {playerName,indexForWeeks,ROSTER_STATUS} from '../../data/player_index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {sectionHref} from '../kit/kit.js';
import {moneyExact,moneyCompact,plural,snapshotDateLabel} from '../../format/index.js';
import {weeksText} from '../standings/as_of.js';
import {valueRows,MONEY_MEASURES} from '../../data/statistics_model.js';
import {POSITION_NAMES,note} from './parts.js';
import {PERIODS,FLEX,periodWeeks,periodLabel} from './state.js';
import {positionBar,choice,segment,controls,spring,help,about,box,stateWord,noFigure,freshness} from './ui.js';
import {ValueChart} from './value_chart.js';
import {Outcomes} from './outcomes.js';
import {halfUpText} from '../../data/half_up.js';

const view={pos:'WR',as:'Chart',money:'salary',up:'ppg',who:'enough',period:'regular',sort:{key:'up',dir:'desc'},picked:null};
followState('statistics:value',view);
const HIGHEST=6,GROUPS={'Flex-O':'running backs, receivers and tight ends','Flex-IDP':'defensive linemen, linebackers and defensive backs'};
const UPS={ppg:['Points per game','PPG','UPS points per game'],points:['Points','points','UPS points']};
const measure=key=>MONEY_MEASURES.find(m=>m[0]===key);
const upText=v=>halfUpText(v),weeksWord=n=>plural(n,'MFL score week');

export function Value({index:full,snapshot,book,franchiseId,redraw}){
 if(!periodWeeks(full,{kind:view.period}))view.period='regular';
 const span=periodWeeks(full,{kind:view.period}),index=indexForWeeks(full,span.from,span.to),irPercent=snapshot.contracts?.irPercent??null,everyone=view.who==='all';
 const positions=FLEX[view.pos]??[view.pos],who=GROUPS[view.pos]??POSITION_NAMES[view.pos],data=valueRows(index,positions,{money:view.money,up:view.up,everyone,irPercent});
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot,onClose:sync}),picks=comparison(franchiseId),mine=r=>r.p.franchiseId===franchiseId;
 const [,word]=measure(view.money),moneyName=view.money==='salary'||view.money==='counted'?index.season+' '+word:word[0].toUpperCase()+word.slice(1),[upName,upShort,upTitle]=UPS[view.up],weeks=weeksText(span.from,span.to);
 const set=(key,focus)=>v=>{view[key]=v;view.picked=null;redraw(focus);};
 // ---- the control line
 const compare=h('a',{class:'ubtn sm',href:sectionHref('players','Compare')});
 function sync(){compare.textContent=picks.size?'Compare ('+picks.size+')':'Compare';document.querySelectorAll('.st-page [data-pick]').forEach(c=>{c.checked=picks.has(c.dataset.pick);c.disabled=picks.full&&!c.checked;});}
 const pick=p=>h('input',{type:'checkbox','data-pick':p.id,checked:picks.has(p.id),disabled:picks.full&&!picks.has(p.id),'aria-label':'Compare '+playerName(p),on:{change:e=>{if(e.target.checked)picks.add(p.id);else picks.remove(p.id);sync();}}});
 sync();
 const line=controls(segment('View',[['Chart','Chart'],['Table','Table']],view.as,set('as')),
  choice('stats-value-money','X axis',MONEY_MEASURES.map(([k,t])=>[k,k==='salary'||k==='counted'?index.season+' '+t:t[0].toUpperCase()+t.slice(1)]),view.money,set('money','stats-value-money')),
  choice('stats-value-up','Y axis',Object.entries(UPS).map(([k,[t]])=>[k,t]),view.up,set('up','stats-value-up')),
  choice('stats-value-period','Period',PERIODS.filter(([k])=>k!=='range'&&periodWeeks(full,{kind:k})).map(([k])=>[k,periodLabel(full,{kind:k})]),view.period,set('period','stats-value-period')),
  choice('stats-value-who','Players',[['enough','On a UPS roster · '+index.ppgMinimum+'+ MFL score weeks'],['all','On a UPS roster · any MFL score']],view.who,set('who','stats-value-who')),spring(),compare);
 const measures=help('Money measures',[...MONEY_MEASURES.map(([k,t,words])=>[k==='salary'||k==='counted'?index.season+' '+t:t[0].toUpperCase()+t.slice(1),words]),['Cost to release','Not a choice here. Front Office works it out for each player.'],['Free agents','They have no salary, so they are left out. That is not a salary of '+moneyExact(0)+'.']]);
 const top=[positionBar(view.pos,set('pos')),line];
 const day=snapshotDateLabel(index.contractsDate),counted=about(h('span',null,'Population: ',h('b',null,data.rows.length),' '+who+' on a UPS roster with '+(everyone?'any MFL score':index.ppgMinimum+'+ MFL score weeks')+' (rosters and salaries from MFL, '+day+')'),'Free agents have no salary, so they are left out','Descriptive, not a grade',measures);
 if(!data.rows.length)return [...top,counted,h('p',{class:'muted'},'Nobody in this group has a salary and enough scored weeks in '+weeks+'.')];
 // ---- the two "highest" lists, and the names on the chart come from the same ones
 const best=[...data.rows].sort((a,b)=>b.up-a.up||a.p.name.localeCompare(b.p.name)).slice(0,HIGHEST),dear=[...data.rows].sort((a,b)=>b.money-a.money||b.up-a.up).slice(0,HIGHEST),names=new Set([...best,...dear].map(r=>r.p.id));
 const per=r=>r.perThousand===null?noFigure('No salary'):h('span',{class:'muted'},halfUpText(r.perThousand)),moneyLabel=view.money==='salary'?index.season+' salary':view.money==='counted'?'Counted '+index.season:view.money==='average'?'AAV':'Left to pay';
 const columns=(focus)=>[{key:'name',label:'Player',id0:true,render:r=>PlayerButton({...r.p,bye:null,injury:null},open,{pos:positions.length>1})},{key:'team',label:'UPS team',render:r=>TeamMark(r.p)},{key:'money',label:moneyLabel,num:true,render:r=>Money({value:r.money})},{key:'games',label:'G',sub:'MFL wks',num:true,render:r=>String(r.p.games)},
  {key:'up',label:view.up==='ppg'?'PPG':'Pts',num:true,render:r=>upText(r.up)},{key:'per',label:'Pts per '+moneyCompact(1000),sub:'of '+index.season+' salary',num:true,render:per}].map(c=>c.key===focus?{...c,label:h('span',null,c.label,h('span',{class:'st-sorted','aria-hidden':'true'},' ▼'))}:c);
 const list=(title,rows,focus)=>box(title,DataTable({caption:title,tableClass:'st-plain st-high is-'+focus,rows,mineKey:mine,columns:columns(focus)}));
 const others=box('Other value measures',h('dl',{class:'st-facts'},[['Points above replacement',[stateWord('na'),' being checked before it is shown']],['Winning contribution',[stateWord('na'),' All-Play first; being checked']],['Expected points (xFP)','In Player stats, under Columns. They describe scoring, not value for money'],
  ['Auction outcomes and trade production','Both lists are below; no verdicts'],['Composite value score','None: no single score is approved']].map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))));
 const tables=h('div',{class:'st-cols'},h('div',{class:'st-stack'},list('Highest '+upShort+' in this population',best,'up'),list('Highest '+(view.money==='salary'?index.season+' salary':word)+' in this population',dear,'money')),others);
 const outcomes=Outcomes({index:full,snapshot,franchiseId,positions,who,open});
 if(view.as==='Table'){
  const sortable={name:r=>r.p.name,team:r=>franchiseById(r.p.franchiseId).name,money:r=>r.money,games:r=>r.p.games,up:r=>r.up,per:r=>r.perThousand};
  const every=[{key:'compare',label:'Cmp',render:r=>pick(r.p)},...columns().map(c=>({...c,sortable:true,sortValue:sortable[c.key]}))];every.splice(4,0,{key:'status',label:'UPS roster status',sortable:true,sortValue:r=>r.p.rosterStatus,render:r=>ROSTER_STATUS[r.p.rosterStatus]});
  return [...top,counted,DataTable({caption:moneyName+' and '+upName.toLowerCase()+', '+who+', '+weeks,tableClass:'st-ledger st-plain st-value-table',rows:data.rows,sort:view.sort,onSort:v=>{view.sort=v;},mineKey:mine,columns:every}),
   about(h('span',null,'All ',h('b',null,data.rows.length),' '+who+' in this population · median '+(view.money==='salary'?'salary':word)+' '+moneyExact(data.money)+' · median '+upText(data.up)+' '+upShort),'Points per '+moneyCompact(1000)+' uses the '+index.season+' contract salary and favors anyone on a very small one'),tables,...outcomes,freshness(full,book)];
 }
 // ---- one dot, or the list behind a numbered circle
 function detail(rows,{pinned}){
  if(rows.length>1)return h('div',null,h('b',{class:'st-tip-h'},rows.length+' '+who+' at this point'),h('ul',null,rows.map(r=>h('li',null,h('button',{type:'button',class:'linklike','data-player':r.p.id,on:{click:e=>open(r.p,e.currentTarget)}},playerName(r.p)),TeamMark(r.p),h('span',null,moneyExact(r.money)),h('span',null,upText(r.up)),h('small',null,plural(r.p.games,'wk'))))),
   h('small',null,(view.money==='salary'?'salary':word)+' · '+upShort+' · MFL score weeks · select a name for the profile'));
  const [r]=rows,p=r.p;
  return h('div',null,h('div',{class:'st-tip-h'},pinned?h('button',{type:'button',class:'linklike','data-player':p.id,on:{click:e=>open(p,e.currentTarget)}},playerName(p)):h('b',null,playerName(p)),' · '+p.pos),h('div',null,'UPS team: '+franchiseById(p.franchiseId).name),h('div',null,(view.money==='salary'?index.season+' salary ':moneyName+' '),h('b',null,moneyExact(r.money)),' · ',h('b',null,upText(r.up)),' '+upShort),
   h('small',null,weeksWord(p.games)+' · UPS roster status: '+ROSTER_STATUS[p.rosterStatus]+' (MFL, '+day+')'),pinned?h('label',{class:'st-tip-pick'},pick(p),' Compare'):h('small',null,'Enter opens the profile · Esc closes'));
 }
 const describe=rows=>rows.length>1?rows.length+' players at this point: '+rows.map(r=>playerName(r.p)+' '+moneyExact(r.money)+', '+upText(r.up)).join('; '):playerName(rows[0].p)+', '+franchiseById(rows[0].p.franchiseId).name+', '+moneyExact(rows[0].money)+', '+upText(rows[0].up)+' '+upShort+', '+weeksWord(rows[0].p.games);
 const chart=ValueChart({rows:data.rows,middle:{money:data.money,up:data.up},titles:{x:moneyName+(view.money==='counted'?'':', as recorded in MFL'),y:upTitle+', '+weeks,moneyWord:view.money==='salary'?'salary':word,upWord:upShort},isMine:mine,names,nameOf:playerName,describe,detail,picked:()=>view.picked,onPick:ids=>{view.picked=ids;},openProfile:open});
 return [...top,counted,chart,about('Point at a dot, tap it or move to it with the arrow keys for its values. A numbered circle is several players on almost the same spot: select it for the list. View as table lists all '+data.rows.length+' with exact values.',h('span',{class:'st-mine-key'},h('i',{'aria-hidden':'true'}),'Your team: '+franchiseById(franchiseId).name)),
  tables,note('Points per '+moneyCompact(1000)+' uses the '+index.season+' contract salary. It favors anyone on a very small salary, and it leaves out contract length, guarantees and what a replacement would cost, so it is only a description.'),...outcomes,freshness(full,book)];
}
