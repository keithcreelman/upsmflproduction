// The Value chart: one dot a player, money across and points up. It names the players that matter, every dot can be read by mouse, touch or keyboard, and dots
// that share a spot become one numbered circle that opens to its list. The same players are in a table, so nothing is only in the picture.
import {h} from '../../lib/dom.js';
import {s} from '../../lib/svg.js';
import {mergePoints} from '../../data/statistics_model.js';
import {moneyExact,moneyCompact} from '../../format/index.js';
import {halfUpText} from '../../data/half_up.js';

const NARROW=700,MERGE=6,REACH=22,TIP=330;
/** 1, 2, 5 or 10 times a power of ten: the first step that needs no more than `parts` steps. */
export const chartStep=(most,parts)=>{const raw=most/parts,size=10**Math.floor(Math.log10(raw));return [1,2,5,10].map(k=>k*size).find(k=>k>=raw-1e-9);};
/** Where each name goes: beside its dot when there is room, else a little further off with a line back to it. A name with no room at all is left out; the dot still says who it is. */
export function placeNames(names,taken,{left,right,top,bottom,widthOf}){
 const out=[],over=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h,H=15;
 for(const n of names){
  const w=widthOf(n.text)+4,r=n.r+5,spots=[[r,0,'start'],[-r,0,'end'],[r,-13,'start'],[r,13,'start'],[-r,-13,'end'],[-r,13,'end'],[r+12,-26,'start'],[r+12,26,'start'],[-r-12,-26,'end'],[-r-12,26,'end'],[r+22,-40,'start'],[r+22,40,'start']];
  let best=null;
  for(const [dx,dy,anchor] of spots){
   const x=n.x+dx,y=n.y+dy,b={x:anchor==='end'?x-w:x,y:y-H/2-1,w,h:H};
   if(b.x<left||b.x+b.w>right||b.y<top||b.y+b.h>bottom)continue;
   if(out.some(o=>over(o.b,b)))continue;
   const hits=taken.filter(t=>t.of!==n.of&&over({x:t.x-t.r,y:t.y-t.r,w:t.r*2,h:t.r*2},b)).length+(taken.fixed??[]).filter(f=>over(f,b)).length*3
    // A name that starts nearer someone else's dot would be read as theirs.
    +taken.filter(t=>t.of!==n.of&&Math.hypot(t.x-x,t.y-y)<Math.hypot(dx,dy)).length;
   if(!best||hits<best.hits)best={x,y,anchor,b,hits,far:Math.abs(dy)>20};
   if(!hits)break;
  }
  if(best)out.push({...best,name:n});
 }
 return out;
}
/**
 * ValueChart({rows, middle: {money, up}, titles: {x, y, moneyWord, upWord}, isMine, names: Set of player ids, nameOf, describe, detail, picked, onPick, openProfile})
 *   detail(list, {pinned}) -> Node, the reading for one dot or one numbered circle.   onPick(ids|null) remembers the open one across a redraw.
 */
export function ValueChart({rows,middle,titles,isMine,names,nameOf,describe,detail,picked,onPick,openProfile}){
 const probe=h('span',{class:'st-probe','aria-hidden':'true'}),host=h('div',{class:'st-chart'},probe),below=h('div',{class:'st-reading','aria-live':'polite'});let width=0,spots=[],svg=null,layer=null,wide=true,W=0,H=0,open=null,pinned=false,at=0;
 const key=spot=>spot.list.map(r=>r.p.id).join(' ');
 function close(back){const node=open?.node;open?.node.classList.remove('is-on');open=null;pinned=false;layer?.replaceChildren();below.replaceChildren();onPick(null);if(back)node?.focus();}
 function show(spot,pin){
  if(open===spot&&(pinned||!pin))return;
  open?.node.classList.remove('is-on');open=spot;pinned=pin;spot.node.classList.add('is-on');if(pin)onPick(spot.list.map(r=>r.p.id));
  const body=h('div',{class:'st-tip'+(pin?' is-open':''),on:{keydown:e=>{if(e.key==='Escape'){e.stopPropagation();close(true);}}}},detail(spot.list,{pinned:pin}));
  if(!wide){below.replaceChildren(body);layer.replaceChildren();return;}
  below.replaceChildren();
  const tall=spot.list.length>1?64+spot.list.length*30:pin?150:112,side=spot.x+18+TIP>W?spot.x-18-TIP:spot.x+18,x=Math.max(0,Math.min(W-TIP,side)),y=Math.max(0,Math.min(H-tall,spot.y-tall/3));
  const frame=s('foreignObject',{x,y,width:TIP,height:tall});frame.append(body);
  layer.replaceChildren(s('path',{class:'lead',d:`M${spot.x} ${spot.y}L${x>spot.x?x:x+TIP} ${Math.min(y+tall-4,Math.max(y+4,spot.y))}`}),frame);
  const need=body.offsetHeight+2;if(need>tall){frame.setAttribute('height',need);frame.setAttribute('y',Math.max(0,Math.min(H-need,y)));}
 }
 const along=by=>{const order=spots.map((v,i)=>i).sort((a,b)=>by==='x'?spots[a].x-spots[b].x||spots[b].y-spots[a].y:spots[b].y-spots[a].y||spots[a].x-spots[b].x);return order;};
 function go(i){spots[at]?.node.setAttribute('tabindex','-1');at=i;spots[at].node.setAttribute('tabindex','0');spots[at].node.focus();}
 function keys(e,spot){
  const i=spots.indexOf(spot),move={ArrowRight:['x',1],ArrowLeft:['x',-1],ArrowUp:['y',1],ArrowDown:['y',-1]}[e.key];
  if(move){const order=along(move[0]),n=order.indexOf(i)+move[1];if(order[n]!==undefined)go(order[n]);}
  else if(e.key==='Home'||e.key==='End'){const order=along('x');go(e.key==='Home'?order[0]:order.at(-1));}
  else if(e.key==='Enter'||e.key===' '){if(spot.list.length>1||e.key===' '){show(spot,true);(wide?layer:below).querySelector('button')?.focus();}else openProfile(spot.list[0].p,spot.node);}
  else if(e.key==='Escape'&&open)close(true);
  else return;
  e.preventDefault();
 }
 const nearest=e=>{const on=e.target.closest?.('.st-dot');if(on)return spots.find(v=>v.node===on);const box=svg.getBoundingClientRect(),x=(e.clientX-box.left)*W/box.width,y=(e.clientY-box.top)*H/box.height;let best=null,d=REACH;for(const v of spots){const n=Math.hypot(v.x-x,v.y-y);if(n<d){d=n;best=v;}}return best;};
 function draw(){
  const now=Math.max(260,Math.round(host.clientWidth||640));if(now===width)return;width=W=now;wide=W>=NARROW;H=wide?470:360;
  const L=wide?70:40,T=20,R=wide?28:10,B=wide?56:52,mostX=Math.max(...rows.map(r=>r.money),1),mostY=Math.max(...rows.map(r=>r.up),1),lowY=Math.min(0,...rows.map(r=>r.up)),sx=chartStep(mostX,wide?8:4),sy=chartStep(mostY-lowY,6),room=(most,by)=>{const v=Math.ceil(most/by-1e-9)*by;return most>v*.98?v+by:v;},maxX=room(mostX,sx),maxY=room(mostY,sy),minY=Math.floor(lowY/sy)*sy;
  const x=v=>L+v/maxX*(W-L-R),y=v=>T+(1-(v-minY)/(maxY-minY))*(H-T-B),ticks=(from,most,by)=>Array.from({length:Math.round((most-from)/by)+1},(_,i)=>from+i*by);
  const order=[...rows].sort((a,b)=>b.up-a.up||a.money-b.money);
  const before=spots;spots=mergePoints(order.map(row=>({row,x:x(row.money),y:y(row.up)})),MERGE,isMine);
  for(const v of spots){v.mine=v.list.some(isMine);v.many=v.list.length>1;v.r=v.many?9:v.mine?6:4.5;}
  const pen=document.createElement('canvas').getContext('2d'),look=getComputedStyle(probe);pen.font='600 '+look.fontSize+' '+look.fontFamily;const widthOf=text=>pen.measureText(text).width;
  const medX=`Median ${titles.moneyWord} ${moneyExact(middle.money)}`,medY=`Median ${halfUpText(middle.up)} ${titles.upWord}`,crowd=spots.map(v=>({x:v.x,y:v.y,r:v.r+1,of:v}));
  crowd.fixed=[{x:x(middle.money)+6,y:H-B-20,w:widthOf(medX),h:16},{x:W-R-4-widthOf(medY),y:y(middle.up)-20,w:widthOf(medY),h:16}];
  const wanted=spots.filter(v=>v.mine||v.list.some(r=>names.has(r.p.id))).map(v=>{const lead=v.list.find(r=>names.has(r.p.id))??v.list[0];return {of:v,x:v.x,y:v.y,r:v.r,text:nameOf(lead.p)+(v.many?' +'+(v.list.length-1):'')};});
  // His own team first, then the highest: the names that must be there get the room.
  const named=placeNames(wide?wanted.sort((a,b)=>Number(b.of.mine)-Number(a.of.mine)||a.y-b.y):wanted.filter(n=>n.of.mine||n.of.list.some(r=>order.indexOf(r)<4)),crowd,{left:L+2,right:W-2,top:2,bottom:H-B,widthOf}).filter(n=>wide||!n.far);
  const dot=v=>{v.node=s('g',{class:'st-dot'+(v.mine?' mine':'')+(v.many?' many':''),role:'button',tabindex:'-1','data-player':v.many?null:v.list[0].p.id,'aria-label':describe(v.list),on:{focus:()=>{const i=spots.indexOf(v);if(i!==at){spots[at]?.node.setAttribute('tabindex','-1');at=i;v.node.setAttribute('tabindex','0');}if(!pinned)show(v,false);},keydown:e=>keys(e,v)}},
    s('circle',{class:'hit',cx:v.x,cy:v.y,r:12}),s('circle',{class:'spot',cx:v.x,cy:v.y,r:v.r,'stroke-width':v.many?1.5:1}),v.many?s('text',{x:v.x,y:v.y+4},v.list.length):null);return v.node;};
  layer=s('g',{class:'top'});
  svg=s('svg',{width:W,height:H,viewBox:`0 0 ${W} ${H}`,role:'group','aria-label':`${titles.x} across, ${titles.y} up. ${rows.length} players. Arrow keys move between dots, Enter opens one.`,
    on:{click:e=>{if(e.target.closest?.('foreignObject'))return;const v=nearest(e);if(v){show(v,true);}else if(open)close();},pointermove:e=>{if(pinned||e.pointerType!=='mouse'||e.target.closest?.('foreignObject'))return;const v=nearest(e);if(v)show(v,false);else if(open)close();},pointerleave:()=>{if(!pinned&&open&&!svg.contains(document.activeElement))close();}}},
   ticks(0,maxX,sx).map(v=>[s('line',{class:'grid',x1:x(v),x2:x(v),y1:T,y2:H-B}),s('text',{class:'axis',x:x(v),y:H-B+16,'text-anchor':!wide&&v===maxX?'end':'middle'},wide?moneyExact(v):moneyCompact(v))]),
   ticks(minY,maxY,sy).map(v=>[s('line',{class:'grid',x1:L,x2:W-R,y1:y(v),y2:y(v)}),s('text',{class:'axis',x:L-8,y:y(v)+4,'text-anchor':'end'},v)]),
   s('line',{class:'middle',x1:x(middle.money),x2:x(middle.money),y1:T,y2:H-B}),s('line',{class:'middle',x1:L,x2:W-R,y1:y(middle.up),y2:y(middle.up)}),
   named.filter(n=>n.far).map(n=>s('line',{class:'lead',x1:n.name.x,y1:n.name.y,x2:n.x,y2:n.y})),spots.map(dot),
   named.map(n=>s('text',{class:'name',x:n.x,y:n.y+4,'text-anchor':n.anchor},n.name.text)),
   s('text',{class:'name mid',x:x(middle.money)+6,y:H-B-8},medX),s('text',{class:'name mid',x:W-R-4,y:y(middle.up)-6,'text-anchor':'end'},medY),
   s('text',{class:'title',x:(L+W-R)/2,y:H-10,'text-anchor':'middle'},titles.x),s('text',{class:'title',transform:`translate(${wide?16:11} ${(T+H-B)/2}) rotate(-90)`,'text-anchor':'middle'},titles.y),layer);
  // The page can change width while a dot has the focus (the player's page opens beside it). The same player's dot keeps it.
  const had=before.find(v=>v.node===document.activeElement)?.list[0].p.id;
  host.replaceChildren(probe,svg);at=0;spots[0]?.node.setAttribute('tabindex','0');open=null;pinned=false;
  const again=picked()&&spots.find(v=>v.list.some(r=>picked().includes(r.p.id)));if(again){at=spots.indexOf(again);spots[0].node.setAttribute('tabindex','-1');again.node.setAttribute('tabindex','0');show(again,true);}
  if(had)spots.find(v=>v.list.some(r=>r.p.id===had))?.node.focus({preventScroll:true});
 }
 new ResizeObserver(draw).observe(host);
 return h('div',{class:'st-value'},host,below);
}
