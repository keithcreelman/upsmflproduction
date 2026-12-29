// The tables under the brackets: the next rookie draft's first round, payouts, every champion, and All-Play before the seeds are set.
import {viewState} from '../../../core/view_state.js';
import {h} from '../../../lib/dom.js';
import {DataTable} from '../../table/table.js';
import {StatePanel} from '../../state/state.js';
import {PositionChip} from '../../cell/cell.js';
import {openPlayerProfile} from '../../player/profile.js';
import {playerIndex} from '../../../data/player_index.js';
import {dateLabel,snapshotDateLabel,orNotAvailable} from '../../../format/index.js';
import {SIDES} from '../../../data/playoffs_rules.js';
import {fname} from '../../league/season_model.js';
import {ownerNameThen} from '../../../data/owner_names.js';
import {allPlayOrder,draftRows,moments,payoutRows,weeklyHighs,pickLabel,seedText,KEYS} from './model.js';
import {standsToday} from './if_today.js';
import {Section,Note,Team,You,Yours,nameOf,isYou,f1,money,ord,placesText,NOT_SAVED} from './words.js';
const PLACES=Array.from({length:12},(_,i)=>i+1);
const Unknown=()=>h('span',{class:'po-unknown'},NOT_SAVED);
/** One strip of twelve places: filled where the team can still land, solid where it has. */
const Strip=r=>h('span',{class:'po-strip','aria-hidden':'true'},PLACES.map(n=>h('i',{class:r.places?.includes(n)?(r.places.length===1?'is-'+r.state:'is-open'):null},r.state==='settled'&&r.places.includes(n)?h('b',null,'✓'):null)));
const Lab=text=>h('small',{class:'po-lab'},text);
/** What is known about a place: the state in bold, then the places. */
const Stands=r=>{const at=r.places?placesText(r.places):null,[state,small]={unknown:['Not known yet','Seeds aren’t set'],either:['Not known yet','Could be in either bracket'],settled:['Settled: '+at,null],provisional:['Unofficial: '+at,null],open:['Still possible',at],tied:['Not settled',at+'. A tied game, and no rule for it yet']}[r.state];
 return h('span',{class:'po-stands is-'+r.state},h('b',null,state),small?h('small',null,small):null);};
function Player({player},snapshot){
 if(!player)return Unknown();
 const known=playerIndex(snapshot)?.byId.get(player.id);
 return h('span',{class:'po-player'},PositionChip(player.position),known?h('button',{type:'button',class:'ubtn fo-player','data-player':player.id,on:{click:e=>openPlayerProfile(player.id,e.currentTarget,{snapshot})}},player.name):h('span',null,player.name));
}
export function DraftTable(view,snapshot){
 if(!view.format?.draft)return view.season<2011?Section({id:'po-draft',title:'The '+(view.season+1)+' rookie draft',children:Note('The league’s first recorded rookie draft was in 2012, so these brackets set no picks.')}):null;
 const year=view.season+1,times=moments(view),out=h('div'),s=view.snapshot;const kept=viewState('playoffs:draft-table',{at:times[0]?.id??null});let {at}=kept.now;if(!times.some(t=>t.id===at))at=times[0]?.id;
 const holderName=id=>view.current?nameOf(view,id):at==='draft'?view.nextTeams[id].name:nameOf(view,id),you=id=>id!=null&&id===(view.current||at!=='draft'?view.me:view.meNext);
 function draw(){
  kept.put({at});
  const when=times.find(t=>t.id===at),rows=draftRows(view,when?.at??Infinity);
  const holder={key:'holder',label:view.current?(at==='now'?'Held by':'Held then by'):'Held then by',render:r=>r.holder===null||r.holder===undefined?[Lab('Held by '),Unknown()]:[r.holder===r.team&&view.current&&!you(r.holder)?null:Lab('Held by '),h('span',{class:'po-holder'},you(r.holder)?You(view):h('span',null,r.holder===r.team&&view.current?'Own pick':holderName(r.holder)))]};
  const earned={key:'team',label:'Earned by',id0:true,render:r=>r.team?Team(view,r.team):Unknown()};
  out.replaceChildren(view.current?DataTable({caption:'Where each team’s '+year+' first can land, and who holds it',tableClass:'dt-text po-draft',rows,mineKey:r=>r.team===view.me||you(r.holder),columns:[earned,
    {key:'places',label:h('span',{class:'po-strip po-strip-h'},PLACES.map(n=>h('i',null,pickLabel(n)))),render:r=>Strip(r)},
    {key:'state',label:'Where it stands',render:Stands},holder]})
   :DataTable({caption:'The first round of the '+year+' rookie draft: who earned each pick, who held it, who used it and on whom',tableClass:'dt-text po-draft is-past',rows,mineKey:r=>isYou(view,r.team)||you(r.holder)||r.usedBy===view.meNext&&r.usedBy!=null,columns:[
    {key:'slot',label:'Pick',id0:true,render:r=>placesText(r.places)},{...earned,id0:false,render:r=>[Lab('Earned by '),earned.render(r)]},holder,
    {key:'used',label:'Used by',render:r=>[Lab('Used by '),r.usedBy?h('span',null,view.nextTeams[r.usedBy].name,r.usedBy===view.meNext?Yours(view):null):Unknown()]},{key:'player',label:'Player selected',render:r=>Player(r,snapshot)}]}));
 }
 draw();
 const pick=times.length>1?h('label',{class:'po-when'},'Show who held each pick ',h('select',{class:'field','data-fk':'po:moment',on:{change:e=>{at=e.target.value;draw();}}},times.map(t=>h('option',{value:t.id,selected:t.id===at},t.label)))):null;
 const asOf=s?.draft?.inventoryAt?dateLabel(s.live?.moves??s.draft.inventoryAt):null,settled=view.current?draftRows(view).filter(r=>r.state==='settled').length:0;
 return Section({id:'po-draft',title:'The '+year+' rookie draft',side:view.current?settled+' of 12 settled':null,children:[
  h('p',{class:'po-lead'},view.current?'Win the Hawktuah Bowl and the pick is 1.01. Win the title and it’s 1.12.':'Every place in Round 1 was set by these brackets. Who earned a pick, who held it, who used it and the player are four different things.'),pick,out,
  Note(view.current?(!view.sides&&!view.today?'Places appear once the seeds are set.':['The team that finishes in a place earns the pick there. A trade changes who holds it, never where it lands.',draftRows(view).some(r=>r.state==='open')?'Every place shown can still be reached under the playoff and reseeding rules. A lead settles nothing.':'',draftRows(view).some(r=>r.state==='provisional')?'An unofficial place can still change with scoring corrections.':''].filter(Boolean).join(' '))+(asOf?' Holders as of '+asOf+'.':'')+' The official '+year+' order isn’t recorded yet. Rounds 2 to 5 use the same order, and Round 6 is drawn at random.'
   :'Holders come from the league’s recorded trades. A pick reads “'+NOT_SAVED+'” when those trades don’t lead from the team that earned it to the team that used it.')]});
}
export function Payouts(view){
 const rows=payoutRows(view),base={id:'po-payouts',title:'Payouts'};
 if(!rows)return Section({...base,children:StatePanel({kind:'unavailable',title:'Payouts for '+view.season+' aren’t shown',body:'The league’s records don’t have a settled list for that season.'})});
 const status=r=>r.team?h('span',{class:'po-paid'},h('span',null,nameOf(view,r.team),isYou(view,r.team)?Yours(view):null),r.official==='provisional'?h('small',null,'Unofficial'):null):r.tied?'Tied. The league has no rule for that yet':'Not decided',rule=view.payouts.weeklyHigh;
 const all=weeklyHighs(view),done=all.filter(x=>!x.open),won=x=>h('span',{class:'po-paid'},h('span',null,'Week '+x.week+': '+(x.teams?x.teams.map(id=>nameOf(view,id)).join(', ')+', '+f1(x.points)+(x.teams.length>1?' · '+money(x.each)+' each':''):'score not available')),x.official==='provisional'?h('small',null,'Unofficial'):null);
 const highs=all.length?[{key:'Weekly high score, Weeks '+all[0].week+' to '+all.at(-1).week,amount:rule.amount,each:true,note:done.length?done.map(won):'Open to all 12 teams'}]:[];
 return Section({...base,children:[DataTable({caption:'What each prize pays and who has won it',tableClass:'dt-text po-pay',rows:[...rows,...highs],columns:[{key:'key',label:'For',id0:true},
   {key:'amount',label:'Amount',num:true,render:r=>r.amount!=null?[h('b',null,money(r.amount)),r.each?h('small',null,' a week'):null]:r.records?h('b',null,r.records.map(money).join(' or ')):Unknown()},
   {key:'who',label:view.current?'Where it stands':'Winner',render:r=>r.note??(r.why?r.team||r.tied?[status(r),h('small',null,r.why)]:r.why:status(r))}]}),
  highs.length?Note('All 12 teams can win the weekly high score, on a bye or not. A tie splits it evenly.'):null]});
}
export function Champions(history,shown,open){
 if(!history)return Section({id:'po-champions',title:'UPS champions',children:StatePanel({kind:'unavailable',title:'Past seasons aren’t available here',body:'The earlier brackets aren’t available.'})});
 const rows=[...history.seasons].reverse(),named=rows.some(s=>ownerNameThen(s.season,s.champion.franchiseId)),nth=s=>s.champion.titles.length===1?'Only title':ord(s.champion.titles.indexOf(s.season)+1)+' of '+s.champion.titles.length;
 return Section({id:'po-champions',title:'UPS champions',side:rows.at(-1).season+' to '+rows[0].season,children:[DataTable({caption:'Every UPS champion and runner-up',tableClass:'dt-text po-champs',rows,mineKey:s=>s.season===shown,columns:[
   {key:'season',label:'Season',id0:true,render:s=>h('button',{type:'button',class:'ubtn','data-fk':'po:season-'+s.season,'aria-current':s.season===shown?'true':null,'aria-label':'Open the '+s.season+' playoffs',on:{click:()=>open(s.season,true)}},String(s.season))},
   {key:'champion',label:'Champion',render:s=>h('b',{class:'po-champ-name'},s.teams[s.champion.franchiseId].name)},...(named?[{key:'owner',label:'Owner that season',render:s=>ownerNameThen(s.season,s.champion.franchiseId)??'Not available'}]:[]),{key:'title',label:'Title',render:nth},
   {key:'score',label:'Final',num:true,render:s=>s.score.map(f1).join('–')},{key:'second',label:'Runner-up',render:s=>[Lab('over '),s.teams[s.runnerUp.franchiseId].name]}]}),
  Note('Each title belongs to the owner who had the team that season, under the name it used then.'+(named?'':' Sign in to see who that was.')+' Press a season to see its brackets.')]});
}
export function AllPlay(view){
 const s=view.snapshot,rows=allPlayOrder(s);
 return Section({id:'po-seeds',title:'All-Play so far',side:s.throughWeek?'Through Week '+s.throughWeek+', '+snapshotDateLabel(s.snapshotDate):'No week is final yet',children:[Note('Seeds are set once Week '+(view.weeks[0]-1)+' is final. This isn’t the bracket: division winners get in first, then the best All-Play records.'),
  DataTable({caption:'Teams by All-Play',tableClass:'dt-text po-allplay',rows,mineKey:r=>isYou(view,r.franchiseId),columns:[{key:'team',label:'Team',id0:true,render:r=>Team(view,r.franchiseId)},
   {key:'ap',label:'All-Play',num:true,render:r=>[r.allPlayWins,r.allPlayLosses,...(r.allPlayTies?[r.allPlayTies]:[])].join('–')},{key:'pct',label:'Pct.',num:true,render:r=>orNotAvailable(r.allPlayPct,v=>v.toFixed(3).replace(/^0/,''))},{key:'pf',label:'Points For',num:true,render:r=>orNotAvailable(r.pointsFor,f1)}]})]});
}
/** Before the seeds are set: both sides as they would be if the season ended today, and what is already certain about each team. */
export function IfToday(view){
 const t=view.today,rows=new Map(allPlayOrder(view.snapshot).map(r=>[r.franchiseId,r])),left=t.weeksLeft,record=r=>[r.allPlayWins,r.allPlayLosses,...(r.allPlayTies?[r.allPlayTies]:[])].join('–');
 const level=t.open.filter(o=>o.ids.length).map(o=>o.ids.map(id=>fname(id)).join(' and '));
 return Section({id:'po-seeds',title:'If the season ended today',side:left===1?'One week left':left>1?left+' weeks left':null,children:[h('div',{class:'po-duo'},KEYS.map(k=>h('div',null,h('h4',null,SIDES[k].name),DataTable({caption:SIDES[k].name+' if the season ended today',tableClass:'dt-text po-today',rows:t.seeds[k].map(id=>rows.get(id)),mineKey:r=>isYou(view,r.franchiseId),columns:[
   {key:'seed',label:'Seed',render:r=>h('b',{class:'po-seed'},seedText({key:k,seeds:t.seeds[k]},r.franchiseId))},{key:'team',label:'Team',id0:true,render:r=>h('span',null,nameOf(view,r.franchiseId),isYou(view,r.franchiseId)?Yours(view):null)},
   {key:'ap',label:'All-Play',num:true,render:record},{key:'stands',label:'Status',render:r=>standsToday(t,r.franchiseId)}]})))),
  level.length?Note('Level on every step the league’s rules give: '+level.join('; ')+'. Their order here isn’t decided.'):null]});
}
