// Where a player stands at the position: the number, and a short bar that says the same thing.
import {h} from '../../lib/dom.js';
import {s} from '../../lib/svg.js';
export function PercentileBar(value){
 const n=Math.round(value);
 return h('span',{class:'st-pct'},s('svg',{viewBox:'0 0 100 10',preserveAspectRatio:'none','aria-hidden':'true',focusable:'false'},s('rect',{class:'is-all',width:100,height:10}),s('rect',{class:'is-here',width:n,height:10})),h('span',null,String(n)));
}
