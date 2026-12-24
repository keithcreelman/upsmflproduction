// Value: points a game beside this season's salary. Two facts on one picture, with the same players in a table. No grade and no single score.
import {h} from '../../lib/dom.js';
import {s} from '../../lib/svg.js';
import {DataTable} from '../table/table.js';
import {Money} from '../money/money.js';
import {toggles} from '../player/browse.js';
import {PlayerButton,TeamMark} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {playerName} from '../../data/player_index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {moneyExact,moneyCompact,plural} from '../../format/index.js';
import {weeksText} from '../standings/as_of.js';
import {valueRows} from '../../data/statistics_model.js';
import {POSITION_NAMES,note,positionPick} from './parts.js';
const view={pos:'WR',as:'Chart',sort:{key:'ppg',dir:'desc'},picked:null};
const step=(most,parts)=>{const raw=most/parts,size=10**Math.floor(Math.log10(raw));return [1,2,5,10].map(k=>k*size).find(k=>k>=raw);};
function Chart(data,{franchiseId,reading}){
 const host=h('div',{class:'st-chart'});let width=0;
 const draw=()=>{
  const W=Math.max(260,host.clientWidth||width||640);if(W===width)return;width=W;
  const H=W<560?320:420,left=38,right=14,top=16,bottom=40,mostX=Math.max(...data.rows.map(r=>r.salary),1000),mostY=Math.max(...data.rows.map(r=>r.ppg),1),sx=step(mostX,W<560?4:8),sy=step(mostY,5),maxX=Math.ceil(mostX/sx)*sx,maxY=Math.ceil(mostY/sy)*sy;
  const x=v=>left+v/maxX*(W-left-right),y=v=>H-bottom-Math.max(0,v)/maxY*(H-top-bottom),ticks=(most,by)=>Array.from({length:Math.round(most/by)+1},(_,i)=>i*by);
  const spots=[];for(const r of [...data.rows].sort((a,b)=>b.ppg-a.ppg)){const at={x:x(r.salary),y:y(r.ppg)},near=spots.find(p=>Math.hypot(p.x-at.x,p.y-at.y)<(W<560?18:14));if(near)near.list.push(r);else spots.push({...at,list:[r]});}
  const choose=p=>{view.picked=p.list.map(r=>r.p.id);reading(p.list);host.querySelectorAll('.st-dot').forEach(n=>n.classList.toggle('is-on',n===p.node));};
  const dot=p=>{const mine=p.list.some(r=>r.p.franchiseId===franchiseId),many=p.list.length>1,label=many?plural(p.list.length,'player')+' here: '+p.list.map(r=>playerName(r.p)).join(', '):playerName(p.list[0].p)+', '+moneyExact(p.list[0].salary)+', '+p.list[0].ppg.toFixed(1)+' a game';
   p.node=s('g',{class:'st-dot'+(mine?' mine':''),role:'button',tabindex:'0','aria-label':label,on:{click:()=>choose(p),focus:()=>choose(p),keydown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(p);reading(p.list,true);}}}},s('title',null,label),s('circle',{class:'hit',cx:p.x,cy:p.y,r:14}),s('circle',{class:'spot',cx:p.x,cy:p.y,r:many?9:mine?7:5}),many?s('text',{x:p.x,y:p.y+4},p.list.length):null);return p.node;};
  host.replaceChildren(s('svg',{width:W,height:H,viewBox:`0 0 ${W} ${H}`,role:'group','aria-label':'Salary across, points a game up'},
   ticks(maxY,sy).map(v=>[s('line',{class:'grid',x1:left,x2:W-right,y1:y(v),y2:y(v)}),s('text',{class:'axis',x:left-6,y:y(v)+4,'text-anchor':'end'},v)]),ticks(maxX,sx).map(v=>s('text',{class:'axis',x:x(v),y:H-bottom+18,'text-anchor':v===maxX?'end':'middle'},moneyCompact(v))),
   s('line',{class:'middle',x1:x(data.salary),x2:x(data.salary),y1:top,y2:H-bottom}),s('line',{class:'middle',x1:left,x2:W-right,y1:y(data.ppg),y2:y(data.ppg)}),
   s('text',{class:'axis',x:(left+W-right)/2,y:H-4,'text-anchor':'middle'},'Salary this season'),spots.map(dot)));
 };
 new ResizeObserver(draw).observe(host);width=0;return host;
}
export function Value({index,snapshot,franchiseId,redraw}){
 const data=valueRows(index,[view.pos]),open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot});
 const top=[h('div',{class:'st-bar'},positionPick(view.pos,v=>{view.pos=v;redraw();}),toggles('Show as',[['Chart','Chart'],['Table','Table']],view.as,v=>{view.as=v;redraw();}).node)];
 const who=data.rows.length?'Players on a UPS roster with a salary and at least '+plural(index.ppgMinimum,'game')+': '+data.rows.length+' '+POSITION_NAMES[view.pos]+'.':'No '+POSITION_NAMES[view.pos]+' have a salary and enough games yet.';
 if(!data.rows.length)return [...top,h('p',{class:'muted'},who)];
 const box=h('div',{class:'st-reading','aria-live':'polite'}),line=r=>h('li',null,PlayerButton({...r.p,injury:null},open),TeamMark(r.p),h('span',null,h('b',null,moneyExact(r.salary)),' · ',h('b',null,r.ppg.toFixed(1)),' a game · '+plural(r.p.games,'game')));
 const reading=(list,enter)=>{box.replaceChildren(h('ul',null,list.map(line)));if(enter)box.querySelector('button')?.focus();};
 const blank=h('p',{class:'muted'},'Pick a dot to see who it is. A number means that many players share the spot.');box.append(blank);
 const table=()=>DataTable({caption:'Salary and points a game, '+POSITION_NAMES[view.pos],tableClass:'st-ledger',rows:data.rows,sort:view.sort,onSort:v=>{view.sort=v;},mineKey:r=>r.p.franchiseId===franchiseId,columns:[{key:'name',label:'Player',id0:true,sortable:true,sortValue:r=>r.p.name,render:r=>PlayerButton(r.p,open)},{key:'team',label:'UPS',sortable:true,sortValue:r=>franchiseById(r.p.franchiseId).name,render:r=>TeamMark(r.p)},
  {key:'salary',label:'Salary',num:true,sortable:true,render:r=>Money({value:r.salary})},{key:'ppg',label:'PPG',num:true,sortable:true,render:r=>r.ppg.toFixed(1)},{key:'games',label:'G',num:true,sortable:true,sortValue:r=>r.p.games,render:r=>String(r.p.games)},{key:'per',label:'Points per '+moneyCompact(1000),num:true,sortable:true,sortValue:r=>r.perThousand,render:r=>h('span',{class:'muted'},r.perThousand===null?'–':r.perThousand.toFixed(1))}]});
 return [...top,h('p',{class:'cap'},who+' Middle salary '+moneyExact(data.salary)+', middle '+data.ppg.toFixed(1)+' a game.'),view.as==='Chart'?h('div',{class:'st-value'},Chart(data,{franchiseId,reading}),box):table(),
  note('Points a game cover '+weeksText(1,index.regularThrough)+'. The dashed lines are the middle salary and the middle points a game.'+(view.as==='Chart'?' Your players are marked in your page’s highlight color and drawn larger.':'')),
  note('These are two facts side by side, not a grade. Points per '+moneyCompact(1000)+' favors anyone on a very small salary, so it is only a description.')];
}
