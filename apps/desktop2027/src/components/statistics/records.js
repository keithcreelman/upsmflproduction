// Records since the first season kept: the best single weeks and the best regular seasons, credited to the team and owner that had the player THEN.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {toggles} from '../player/browse.js';
import {plural} from '../../format/index.js';
import {weekRecords,seasonRecords} from '../../data/statistics_model.js';
import {FULL_POSITIONS,none,note,positionPick,archiveSource,playerIn} from './parts.js';
const view={pos:'all',playoffs:false};
const team=x=>h('span',{class:'dr-from'},h('span',null,x.team),h('small',{class:'muted'},x.owner));
export function AllTime({book,index,snapshot,redraw}){
 const positions=view.pos==='all'?FULL_POSITIONS:[view.pos],who=playerIn(snapshot,index),numbered=list=>list.map(r=>({...r,place:1+list.filter(x=>x.points>r.points).length}));
 const weeks=numbered(weekRecords(book,index,{positions,playoffs:view.playoffs})),seasons=numbered(seasonRecords(book,index,{positions})),place={key:'place',label:'#',num:true},pointsCol={key:'points',label:'Points',num:true,render:r=>r.points.toFixed(1)};
 return [h('div',{class:'st-bar'},positionPick(view.pos,v=>{view.pos=v;redraw();},{all:true})),
  h('div',{class:'st-two'},h('section',null,h('h2',{class:'dr-h'},'Best single weeks since '+book.first),toggles('Weeks',[['no','Regular season'],['yes','UPS playoffs']],view.playoffs?'yes':'no',v=>{view.playoffs=v==='yes';redraw();}).node,
   DataTable({caption:'Best single weeks since '+book.first+(view.playoffs?', UPS playoffs':', regular season'),tableClass:'dt-text dr-wide',rows:weeks,columns:[place,{key:'who',label:'Player',id0:true,render:who},pointsCol,{key:'when',label:'When',render:r=>r.season+', Week '+r.week},
    {key:'held',label:'UPS team then',render:r=>r.held?h('span',{class:'dr-from'},h('span',null,r.held.team),h('small',{class:'muted'},r.held.owner+' · '+(r.held.started?'started':'on the bench'))):none('Not on an active UPS roster')}]})),
   h('section',null,h('h2',{class:'dr-h'},'Best regular seasons since '+book.first),DataTable({caption:'Best regular seasons since '+book.first,tableClass:'dt-text dr-wide',rows:seasons,columns:[place,{key:'who',label:'Player',id0:true,render:who},pointsCol,{key:'season',label:'Season',render:r=>r.season+(r.season===index.season?' so far':'')},{key:'games',label:'G',num:true},
    {key:'held',label:'UPS teams then',render:r=>r.held.length?h('span',{class:'st-held'},r.held.map(x=>h('span',{class:'dr-from'},h('span',null,x.team),h('small',{class:'muted'},x.owner+' · '+plural(x.weeks,'week')+', '+plural(x.starts,'start'))))):none('Not on an active UPS roster')}]}))),
  note('Points include every week MFL scored a player, whoever had him. The team and owner are the ones from that week or season, not today’s. Weeks on injured reserve or the taxi squad aren’t credited.'),
  note('Seasons used different scoring rules and lengths: the UPS regular season was 13 weeks through 2020 and has been 14 since. 2010 isn’t here because its saved scores leave most players out.'),
  note(archiveSource(book),' '+index.season+' is from the scores this page shows.')];
}
