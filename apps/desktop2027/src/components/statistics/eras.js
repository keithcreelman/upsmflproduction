// Positions by era: how many points a game each position has scored, season by season, grouped by the seasons that shared the same rules. The rules changed,
// so the same number can mean different things in two eras; the changes are written under the table.
import {followState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {positionEras,ERAS,ERA_MEASURES} from '../../data/value_outcomes.js';
import {POSITION_NAMES} from './parts.js';
import {choice,segment,controls,help,about,box,sub,stateWord,noFigure,freshness} from './ui.js';
import {halfUpText} from '../../data/half_up.js';
const view={measure:'top12',each:'era'},range=e=>e.from===e.to?String(e.from):e.from+'–'+e.to,one=v=>halfUpText(v);
followState('statistics:eras',view);
export function Eras({full:index,book,redraw}){
 if(!book)return [h('p',{class:'muted'},'Not available: no past seasons here.')];
 const set=(key,focus)=>v=>{view[key]=v;redraw(focus);},{columns,rows}=positionEras(book,index,view.measure,view.each),[,title,words]=ERA_MEASURES.find(m=>m[0]===view.measure),eras=view.each==='era';
 const change=(r,i)=>{const d=i&&r.values[i]!==null&&r.values[i-1]!==null?Math.round((r.values[i]-r.values[i-1])*10)/10:null;return eras&&d!==null?h('small',{class:'muted'},(d>0?'+':d<0?'−':'')+one(Math.abs(d))):null;};
 const table=DataTable({caption:title+' by '+(eras?'scoring era':'season')+', points per game',tableClass:'st-ledger st-plain st-eras',rows,columns:[{key:'pos',label:'Position',id0:true,render:r=>h('b',null,POSITION_NAMES[r.pos][0].toUpperCase()+POSITION_NAMES[r.pos].slice(1))},
  ...columns.map((c,i)=>({key:'e'+c.from,label:range(c)+(c.to===index.season?' so far':''),num:true,render:r=>r.values[i]===null?noFigure('Fewer players than that'):h('span',null,one(r.values[i]),' ',change(r,i))}))]});
 return [controls(segment('Columns',[['era','Scoring eras'],['season','Every season']],view.each,set('each')),choice('stats-era-measure','Show',ERA_MEASURES.map(([k,t])=>[k,t]),view.measure,set('measure','stats-era-measure'))),
  about('Points per game in UPS scoring, regular seasons '+book.first+'–'+index.season,'Players scored in at least half of a season’s weeks','Facts about scoring, not a price or a ranking of positions',help('How this is read',[...ERA_MEASURES.map(([,t,w])=>[t,w]),['An era','The seasons that shared the same scoring and the same limit on starting quarterbacks. Its figure is the plain average of its seasons.'],['Small number beside it','The change from the era before.']])),
  box(title,sub(words),table),
  box('What changed, and when',h('dl',{class:'st-facts'},ERAS.map(e=>h('div',null,h('dt',null,range(e)),h('dd',null,e.what))))),
  box('What this doesn’t say',h('dl',{class:'st-facts'},[['Points above a replacement player',[stateWord('na'),' the way to measure it isn’t approved']],['Salary by position in past seasons',[stateWord('stored'),' contracts are on hand for '+index.season+' only']]].map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v))))),freshness(index,book)];
}
