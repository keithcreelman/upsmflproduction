// The same weeks in two seasons, side by side, as approved. A player with no MFL score in one of them says so; nothing is filled in.
import {followState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {announce} from '../../core/announcer.js';
import {POSITIONS,plural,snapshotDateLabel} from '../../format/index.js';
import {playerName,matchesPlayer} from '../../data/player_index.js';
import {halfUp,halfUpText,changeText} from '../../data/half_up.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {PlayerButton,TeamMark,comparison} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {PAGE_SIZE} from '../player/browse.js';
import {weeksText} from '../standings/as_of.js';
import {sameRules} from '../../data/statistics_model.js';
import {none,note,archiveSource} from './parts.js';
import {filters,inPosition} from './state.js';
import {positionBar,segment,controls,spring,help,about,noFigure,freshness} from './ui.js';
import {Grid} from './grid.js';
import {sectionHref} from '../kit/kit.js';
import {PeriodMenu} from './period.js';
import {ExportMenu,exportRows,csvText,download} from './saved.js';
import {groupWords} from './player_table.js';
const view={sort:{key:'points',dir:'desc'}},one=v=>v===null?none('—'):halfUpText(v),tenths=v=>v===null||v===undefined?null:halfUp(v);
followState('statistics:same-weeks',view);
/** index and other: the two seasons over the same weeks. saved(): the Saved view menu. */
export function SameWeeks({snapshot,index,other,full,book,franchiseId,stamp,redraw,saved}){
 const pos=filters.pos,who=groupWords(pos),weeks=index.to-index.from+1,span=weeksText(index.from,index.to),spot=POSITIONS.includes(pos),rules=sameRules(index.season,other.season);let shown=PAGE_SIZE;
 // the other season's record is whole, so a player it has no score for played none of those weeks: a count, and his points stay unknown
 const rows=index.players.filter(p=>inPosition(p.pos,pos)&&p.games).map(p=>{const q=other.byId.get(p.id),then=q?.games?q:null;return {p,then,games:p.games,points:p.points,ppg:p.ppg,perWeek:p.points/weeks,oldGames:then?then.games:0,oldPoints:then?.points??null,oldPpg:then?.ppg??null,oldRank:then?.pointsRank?.rank??null,change:then?p.ppg-then.ppg:null};});
 const enough=rows.filter(r=>r.games>=index.ppgMinimum),pool=(filters.minimum?enough:rows).filter(r=>matchesPlayer(r.p,filters.query)&&(filters.team==='all'||(filters.team==='free'?!r.p.franchiseId:r.p.franchiseId===filters.team)));
 const value=k=>k==='name'?r=>r.p.name??'':k==='team'?r=>r.p.franchiseId?franchiseById(r.p.franchiseId).name:null:r=>r[k];
 const ordered=()=>{const v=value(view.sort.key),sign=view.sort.dir==='desc'?-1:1;return [...pool].sort((a,b)=>{const x=v(a),y=v(b);if(x===null||y===null)return x===y?0:x===null?1:-1;return (typeof x==='string'?x.localeCompare(y):x-y)*sign||(b.points-a.points);});};
 // the same picks as every other Statistics table
 const picks=comparison(franchiseId),compare=h('a',{class:'ubtn sm st-go',href:sectionHref('statistics','Compare')});
 function sync(){compare.textContent=picks.size?'Compare ('+picks.size+')':'Compare';document.querySelectorAll('.st-page [data-pick]').forEach(c=>{c.checked=picks.has(c.dataset.pick);c.disabled=picks.full&&!c.checked;});}
 const pick={key:'compare',label:h('span',{class:'sr-only'},'Compare'),hold:true,render:r=>r.p.known===false?none('–'):h('input',{type:'checkbox','data-pick':r.p.id,checked:picks.has(r.p.id),disabled:picks.full&&!picks.has(r.p.id),'aria-label':'Compare '+playerName(r.p),on:{change:e=>{if(e.target.checked)picks.add(r.p.id);else picks.remove(r.p.id);sync();}}})};
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot,onClose:sync}),now=index.season+' · '+span,then=other.season+' · '+span,num=(key,label,band,render,more={})=>({key,label,band,num:true,sortable:true,sortValue:()=>0,render,...more});
 const signed=v=>v===null?noFigure('No '+other.season+' score to compare'):changeText(v);
 const columns=[{key:'name',label:'Player',id0:true,sortable:true,sortValue:()=>0,csvColumns:[['Player',r=>playerName(r.p)],['Pos',r=>r.p.pos]],render:r=>r.p.known===false?h('b',null,playerName(r.p)):PlayerButton({...r.p,bye:null,injury:null},open,{pos:!spot})},{key:'team',label:index.past?'UPS now':'UPS team',sortable:true,sortValue:()=>0,csv:r=>r.p.franchiseId?franchiseById(r.p.franchiseId).name:'Free agent',render:r=>r.p.franchiseId?TeamMark(r.p):none('none')},
  num('games','G',now,r=>String(r.games),{sub:'MFL wks',csv:r=>r.games}),num('points','Pts',now,r=>one(r.points),{csv:r=>r.points}),num('ppg','PPG',now,r=>one(r.ppg),{csv:r=>tenths(r.ppg)}),num('perWeek','Pts/wk',now,r=>one(r.perWeek),{csv:r=>tenths(r.perWeek)}),
  num('oldGames','G',then,r=>r.oldGames?String(r.oldGames):none('0'),{sub:'MFL wks',csv:r=>r.oldGames}),num('oldPoints','Pts',then,r=>r.oldPoints===null?none('no rows'):one(r.oldPoints),{csv:r=>r.oldPoints}),num('oldPpg','PPG',then,r=>one(r.oldPpg),{csv:r=>tenths(r.oldPpg)}),num('oldRank','Pts rk',then,r=>r.oldRank===null?none('—'):String(r.oldRank),{csv:r=>r.oldRank}),
  num('change','PPG change','Change',r=>signed(r.change),{csv:r=>tenths(r.change)})];
 // a short season on injured reserve is said, not left to be read as a poor one: the shown players MFL lists there today, and the day it was read
 const hurt=list=>{const on=index.past?[]:list.filter(r=>/^IR/.test(r.p.injury?.status??'')),said=on.slice(0,3).map(r=>playerName(r.p)+': '+plural(r.games,'MFL score week')+' in '+index.season);
  return on.length?[said.join('; ')+(on.length>3?'; and '+(on.length-3)+' more':'')+' ('+(on.length>1?'all ':'')+'on injured reserve, MFL injury report, '+snapshotDateLabel(snapshot.injuries.snapshotDate)+')']:[];};
 const out=h('div',{class:'fo-results'}),foot=h('p',{class:'st-foot',role:'status',tabindex:'-1'}),more=h('div',{class:'player-more'});
 function draw(){const list=ordered(),part=list.slice(0,shown),notes=[...hurt(part),part.some(r=>!r.then)?other.season+' “no rows”: MFL has no score for the player in those weeks':null].filter(Boolean);
  out.replaceChildren(part.length?Grid({caption:'The same weeks in '+index.season+' and '+other.season+', '+who,tableClass:'st-ledger st-same',columns:[pick,...columns],rows:part,sort:view.sort,mineKey:r=>r.p.franchiseId===franchiseId,onSort:s=>{view.sort=s;draw();out.querySelector('.sortbtn[data-k="'+s.key+'"]')?.focus();}}):h('p',{class:'muted'},'No players match.'));
  foot.replaceChildren(h('span',null,h('b',null,'Rows 1–'+part.length+' of '+list.length+' shown'),filters.minimum?' · the '+who+' that meet the '+index.ppgMinimum+'-week minimum in '+index.season:' · '+who+' with an MFL score in '+index.season),filters.minimum&&rows.length>enough.length?h('span',null,(rows.length-enough.length)+' below the minimum hidden'):'',...notes.map(t=>h('span',null,t)));
  more.replaceChildren(...[list.length>part.length?h('button',{type:'button',class:'ubtn sm',on:{click:()=>{shown+=PAGE_SIZE;draw();}}},'Show '+Math.min(PAGE_SIZE,list.length-part.length)+' more'):null,filters.minimum&&rows.length>enough.length?h('button',{type:'button',class:'linklike',on:{click:()=>{filters.minimum=false;redraw();}}},'Show all '+rows.length):null].filter(Boolean));}
 draw();sync();
 const save=ExportMenu(()=>{download('ups-statistics-same-weeks-'+index.season+'-'+other.season+'.csv',csvText(exportRows({title:'UPS Statistics · Same weeks · '+index.season+' and '+other.season+' · '+span+' · '+pos,asOf:stamp+' · '+archiveSource(book),rows:ordered(),columns:columns.map(c=>({...c,label:c.band&&c.band!=='Change'?c.band.slice(0,4)+' '+c.label:c.label}))})));announce('stats-export:'+Date.now(),'Exported '+plural(pool.length,'player')+'.');});
 return [positionBar(pos,v=>{filters.pos=v;redraw();},{all:true}),controls(PeriodMenu({index,book,change:redraw}),segment('Show',[['yes','Meets the '+index.ppgMinimum+'-week minimum ('+enough.length+')'],['no','All with an MFL score ('+rows.length+')']],filters.minimum?'yes':'no',v=>{filters.minimum=v==='yes';redraw();}),saved,spring(),compare,save),
  about(rules?h('span',null,h('b',null,'Same scoring rules: '),'the '+other.season+' and '+index.season+' UPS rules are identical (MFL rules export, checked '+snapshotDateLabel(rules)+')'):'Each season uses its own scoring rules. These two weren’t compared rule by rule, so part of a change can come from the rules','PPG divides by MFL score weeks; points per week divides by the '+weeks+' weeks',help('About same weeks',[['The same weeks',span+' of both seasons. A regular season was 13 weeks through 2020 and has been 14 since, so a pair with an older season stops at Week 13.'],['No rows','MFL has no score for the player in those weeks of '+other.season+': often a rookie or a player who missed them all. It isn’t a zero.'],['PPG change',index.season+' points per game less '+other.season+' points per game. It is a fact, not a forecast.']])),
  out,h('div',{class:'st-about st-count'},foot,more),filters.team!=='all'||filters.query?note('The team and player filters from the table are still on.'):null,note(archiveSource(book)),freshness(full,book)].filter(Boolean);
}
