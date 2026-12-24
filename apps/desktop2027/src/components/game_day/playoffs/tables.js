// The tables under the brackets: the next rookie draft's first round, payouts, every champion, and All-Play before the seeds are set.
import {h} from '../../../lib/dom.js';
import {DataTable} from '../../table/table.js';
import {StatePanel} from '../../state/state.js';
import {PositionChip} from '../../cell/cell.js';
import {openPlayerProfile} from '../../player/profile.js';
import {playerIndex} from '../../../data/player_index.js';
import {dateLabel,snapshotDateLabel,orNotAvailable} from '../../../format/index.js';
import {allPlayOrder,draftRows,moments,payoutRows,weeklyHighs,pickLabel} from './model.js';
import {Section,Note,Team,Mark,You,nameOf,isYou,f1,money,ord,placesText,NOT_SAVED} from './words.js';
const PLACES=Array.from({length:12},(_,i)=>i+1);
const Unknown=()=>h('span',{class:'po-unknown'},NOT_SAVED);
/** One strip of twelve places: filled where the team can still land, solid where it has. */
const Strip=r=>h('span',{class:'po-strip','aria-hidden':'true'},PLACES.map(n=>h('i',{class:r.places?.includes(n)?(r.places.length===1?'is-'+r.state:'is-open'):null})));
const Lab=text=>h('small',{class:'po-lab'},text);
const STATE={unknown:['Not known yet','Seeds aren’t set'],settled:['Settled',null],provisional:['Provisional',null],open:['Still possible',null],tied:['Not settled','A tied game, and no rule for it yet']};
function Player({player},snapshot){
 if(!player)return Unknown();
 const known=playerIndex(snapshot)?.byId.get(player.id);
 return h('span',{class:'po-player'},PositionChip(player.position),known?h('button',{type:'button',class:'ubtn fo-player','data-player':player.id,on:{click:e=>openPlayerProfile(player.id,e.currentTarget,{snapshot})}},player.name):h('span',null,player.name));
}
export function DraftTable(view,snapshot){
 if(!view.format?.draft)return view.season<2011?Section({id:'po-draft',title:'The '+(view.season+1)+' rookie draft',children:Note('The league’s first recorded rookie draft was in 2012, so these brackets set no picks.')}):null;
 const year=view.season+1,times=moments(view),out=h('div'),s=view.snapshot;let at=times[0]?.id;
 const holderName=id=>view.current?nameOf(view,id):at==='draft'?view.nextTeams[id].name:nameOf(view,id),you=id=>id!=null&&id===(view.current||at!=='draft'?view.me:view.meNext);
 function draw(){
  const when=times.find(t=>t.id===at),rows=draftRows(view,when?.at??Infinity);
  const holder={key:'holder',label:view.current?(at==='now'?'Held by':'Held then by'):'Held then by',render:r=>r.holder===null||r.holder===undefined?[Lab('Held by '),Unknown()]:[Lab('Held by '),h('span',{class:'po-holder'},you(r.holder)?You():h('span',null,holderName(r.holder)),h('small',null,r.holder===r.team?' Own pick':' By trade'))]};
  const earned={key:'team',label:'Earned by',id0:true,render:r=>r.team?Team(view,r.team):Unknown()};
  out.replaceChildren(view.current?DataTable({caption:'Where each team’s '+year+' first can land, and who holds it',tableClass:'dt-text po-draft',rows,mineKey:r=>r.team===view.me||you(r.holder),columns:[earned,
    {key:'places',label:h('span',{class:'po-strip po-strip-h'},PLACES.map(n=>h('i',null,pickLabel(n)))),render:r=>Strip(r)},
    {key:'state',label:'Where it stands',render:r=>h('span',{class:'po-stands is-'+r.state},h('b',null,r.places?placesText(r.places):STATE[r.state][0]),h('small',null,r.places?[STATE[r.state][0],STATE[r.state][1]].filter(Boolean).join('. '):STATE[r.state][1]))},holder]})
   :DataTable({caption:'The first round of the '+year+' rookie draft: who earned each pick, who held it, who used it and on whom',tableClass:'dt-text po-draft is-past',rows,mineKey:r=>isYou(view,r.team)||you(r.holder)||r.usedBy===view.meNext&&r.usedBy!=null,columns:[
    {key:'slot',label:'Pick',id0:true,render:r=>placesText(r.places)},{...earned,id0:false,render:r=>[Lab('Earned by '),earned.render(r)]},holder,
    {key:'used',label:'Used by',render:r=>[Lab('Used by '),r.usedBy?h('span',null,view.nextTeams[r.usedBy].name,r.usedBy===view.meNext?[' ',You()]:null):Unknown()]},{key:'player',label:'Player selected',render:r=>Player(r,snapshot)}]}));
 }
 draw();
 const pick=times.length>1?h('label',{class:'po-when'},'Show who held each pick ',h('select',{class:'field','data-fk':'po:moment',on:{change:e=>{at=e.target.value;draw();}}},times.map(t=>h('option',{value:t.id},t.label)))):null;
 const asOf=s?.draft?.inventoryAt?dateLabel(s.live?.moves??s.draft.inventoryAt):null,settled=view.current?draftRows(view).filter(r=>r.state==='settled').length:0;
 return Section({id:'po-draft',title:'The '+year+' rookie draft, Round 1',side:view.current?settled+' of 12 settled':null,children:[
  h('p',{class:'po-lead'},view.current?'The team that finishes in a place earns the pick there. A trade changes who holds it, never where it lands.':'Four different things: who earned the pick, who held it then, who used it, and the player.'),pick,out,
  Note(view.current?(!view.sides?'Places appear once the seeds are set.':[draftRows(view).some(r=>r.state==='open')?'Every place shown can still be reached under the playoff and reseeding rules. A lead settles nothing.':'',draftRows(view).some(r=>r.state==='provisional')?'A provisional place can still change with scoring corrections.':''].filter(Boolean).join(' '))+(asOf?' Holders as of '+asOf+'.':'')+' The official '+year+' order isn’t recorded yet. Rounds 2 to 5 use the same order, and Round 6 is drawn at random.'
   :'Holders come from the league’s recorded trades. A pick reads “'+NOT_SAVED+'” when those trades don’t lead from the team that earned it to the team that used it.')]});
}
export function Payouts(view){
 const rows=payoutRows(view),base={id:'po-payouts',title:view.season+' payouts'};
 if(!rows)return Section({...base,children:StatePanel({kind:'unavailable',title:'Payouts for '+view.season+' aren’t shown',body:'The league’s records don’t have a settled list for that season.'})});
 const status=r=>r.team?h('span',{class:'po-paid'},h('span',null,nameOf(view,r.team),isYou(view,r.team)?[' ',You()]:null),r.official==='provisional'?h('small',null,'Provisional'):null):r.tied?'Tied. The league has no rule for that yet':'Not decided',rule=view.payouts.weeklyHigh;
 const highs=weeklyHighs(view).map(x=>({key:'High score, Week '+x.week,amount:rule.amount,note:x.open?'Open to all 12 teams':x.teams?h('span',{class:'po-paid'},h('span',null,x.teams.map(id=>nameOf(view,id)).join(', ')+', '+f1(x.points)+(x.teams.length>1?' · '+money(x.each)+' each':'')),x.official==='provisional'?h('small',null,'Provisional'):null):'Score not available'}));
 return Section({...base,children:[DataTable({caption:'What each prize pays and who has won it',tableClass:'dt-text po-pay',rows:[...rows,...highs],columns:[{key:'key',label:'For',id0:true},
   {key:'amount',label:'Amount',num:true,render:r=>r.amount!=null?h('b',null,money(r.amount)):r.records?h('b',null,r.records.map(money).join(' or ')):Unknown()},
   {key:'who',label:view.current?'Where it stands':'Winner',render:r=>r.note??(r.why?[status(r),h('small',null,r.why)]:status(r))}]}),
  highs.length?Note('Every team can win a weekly high score, on a bye or not. A tie splits it evenly.'):null]});
}
export function Champions(history,shown,open){
 if(!history)return Section({id:'po-champions',title:'UPS champions',children:StatePanel({kind:'unavailable',title:'Past seasons aren’t available here',body:'This copy doesn’t have the earlier brackets.'})});
 const rows=[...history.seasons].reverse(),nth=s=>s.champion.titles.length===1?'Only title':ord(s.champion.titles.indexOf(s.season)+1)+' of '+s.champion.titles.length;
 return Section({id:'po-champions',title:'UPS champions',side:rows.at(-1).season+' to '+rows[0].season,children:[DataTable({caption:'Every UPS champion and runner-up',tableClass:'dt-text po-champs',rows,mineKey:s=>s.season===shown,columns:[
   {key:'season',label:'Season',id0:true,render:s=>h('button',{type:'button',class:'ubtn','data-fk':'po:season-'+s.season,'aria-current':s.season===shown?'true':null,'aria-label':'Open the '+s.season+' playoffs',on:{click:()=>open(s.season,true)}},String(s.season))},
   {key:'champion',label:'Champion',render:s=>h('b',{class:'po-champ-name'},s.teams[s.champion.franchiseId].name)},{key:'owner',label:'Owner that season',render:s=>s.champion.owner},{key:'title',label:'Titles',render:nth},
   {key:'score',label:'Final',num:true,render:s=>s.score.map(f1).join('–')},{key:'second',label:'Runner-up',render:s=>[Lab('over '),s.teams[s.runnerUp.franchiseId].name]}]}),
  Note('Each title belongs to the owner who had the team that season, under the name it used then.')]});
}
export function AllPlay(view){
 const s=view.snapshot,rows=allPlayOrder(s);
 return Section({id:'po-seeds',title:'All-Play so far',side:s.throughWeek?'Through Week '+s.throughWeek+', '+snapshotDateLabel(s.snapshotDate):'No week is final yet',children:[Note('Seeds are set once Week '+(view.weeks[0]-1)+' is final. This isn’t the bracket: division winners get in first, then the best All-Play records.'),
  DataTable({caption:'Teams by All-Play',tableClass:'dt-text po-allplay',rows,mineKey:r=>isYou(view,r.franchiseId),columns:[{key:'team',label:'Team',id0:true,render:r=>Team(view,r.franchiseId)},
   {key:'ap',label:'All-Play',num:true,render:r=>[r.allPlayWins,r.allPlayLosses,...(r.allPlayTies?[r.allPlayTies]:[])].join('–')},{key:'pct',label:'Pct.',num:true,render:r=>orNotAvailable(r.allPlayPct,v=>v.toFixed(3).replace(/^0/,''))},{key:'pf',label:'Points For',num:true,render:r=>orNotAvailable(r.pointsFor,f1)}]})]});
}
export {Mark};
