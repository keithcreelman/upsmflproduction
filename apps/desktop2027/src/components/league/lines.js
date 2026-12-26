// Lines over the weeks of a season: a small one inside a table cell, and a chart with one line picked out. A week without a figure leaves a gap.
import {h} from '../../lib/dom.js';
import {s} from '../../lib/svg.js';
const path=(values,x,y)=>{let pen=false;return values.map((v,i)=>{if(v==null){pen=false;return '';}const at=(pen?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1);pen=true;return at;}).join('');};
/** One team's season in a table cell. label says what it shows for someone who can't see it. */
export function Spark(values,label,mine=false){
 const W=150,H=26,known=values.filter(v=>v!=null),lo=Math.min(...known),hi=Math.max(...known),x=i=>2+i*(W-4)/Math.max(1,values.length-1),y=v=>H-3-(hi===lo?.5:(v-lo)/(hi-lo))*(H-6);
 return s('svg',{class:'ln-spark'+(mine?' is-mine':''),viewBox:'0 0 '+W+' '+H,width:W,height:H,role:'img','aria-label':label},s('path',{d:path(values,x,y)}));
}
/** series: [{id, name, values}]. mine: the id drawn on top in the strong color. flip: lower is better, so 1 is at the top. */
export function Lines({label,series,mine,ticks,tick,flip=false,first=1}){
 const W=720,H=300,L=46,R=12,T=12,B=30,n=series[0].values.length,lo=ticks[0],hi=ticks.at(-1),x=i=>L+i*(W-L-R)/Math.max(1,n-1),y=v=>{const f=(v-lo)/(hi-lo);return T+(flip?f:1-f)*(H-T-B);};
 const order=[...series].sort((a,b)=>Number(a.id===mine)-Number(b.id===mine));
 return h('div',{class:'ln-box'},s('svg',{class:'ln-chart',viewBox:'0 0 '+W+' '+H,role:'img','aria-label':label},
  ticks.map(t=>[s('line',{class:'ln-grid',x1:L,x2:W-R,y1:y(t),y2:y(t)}),s('text',{x:L-8,y:y(t)+4,'text-anchor':'end'},tick(t))]),
  Array.from({length:n},(_,i)=>s('text',{x:x(i),y:H-8,'text-anchor':'middle'},String(first+i))),
  order.map(r=>[s('path',{class:r.id===mine?'is-mine':null,d:path(r.values,x,y)},s('title',null,r.name)),r.id===mine?r.values.map((v,i)=>v==null?null:s('circle',{cx:x(i),cy:y(v),r:4})):null])));
}
