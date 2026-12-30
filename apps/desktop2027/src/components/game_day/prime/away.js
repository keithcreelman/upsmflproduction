// What happened since this owner last looked: his matchup, the high score, All-Play and the biggest moments, before the list itself.
// Only what was really seen is counted. Plays that came while no page was open aren't known here, and that is said; the scores then and now are.
import {h} from '../../../lib/dom.js';
import {store} from '../../../core/store.js';
import {personal} from '../../../core/whose.js';
import {fname} from '../../league/season_model.js';
import {etDayClock} from '../../../live/when.js';
import {alertOf} from '../../../plays/moments.js';
import {one,plural} from '../bits.js';
import {heading,effects,gameName} from './moment.js';
/** Away this long, in seconds, and there is a summary. Less than that, Catch Up at the top of the list is enough. */
export const AWAY=900;
const own=personal(store),KEY='gameday.prime.seen',clockAt=s=>etDayClock(s*1000).replace(/ ET$/,'');
/** Where the last look is kept between visits: the signed-in owner's own place in this browser. */
export const visits=id=>({get(){return own.get(KEY,{})?.[id]??null;},set(v){own.set(KEY,{...own.get(KEY,{}),[id]:v});}});
/** Every team's score, and the high score, as they were at a look. */
export const look=world=>({week:world.week,at:world.at(),points:Object.fromEntries(world.table().filter(r=>r.begun).map(r=>[r.id,r.points]))});
const allPlayOf=(points,id)=>{const me=points[id];if(me==null)return null;const r={w:0,l:0,t:0};for(const [o,v] of Object.entries(points))if(o!==id)r[me>v?'w':me<v?'l':'t']++;return r.w+'–'+r.l+(r.t?'–'+r.t:'');};
const best=points=>Object.entries(points).sort((a,b)=>b[1]-a[1])[0]??null,margin=(p,a,b)=>p[a]==null||p[b]==null?null:Math.round((p[a]-p[b])*10)/10,stand=(d,b)=>d===null?null:d?(d>0?'ahead of ':'behind ')+fname(b)+' by '+one(Math.abs(d)):'level with '+fname(b);
/** from: the last look. Null when nothing has changed since. Plays by bench players aren't in the list below unless it is asked for them, so they aren't counted here. */
export function summary(world,id,from){
 const now=look(world).points,then=from.points,items=world.items().filter(i=>i.at>from.at&&(i.what??i.credits).some(c=>c.starter)),lines=[],foes=world.pairs.filter(p=>p.a===id||p.b===id).map(p=>p.a===id?p.b:p.a);
 for(const o of foes){const a=margin(then,id,o),b=margin(now,id,o);if(b!==null)lines.push(['Your matchup',a===b?'Still '+stand(b,o):'Now '+stand(b,o)+(a===null?'':'. You were '+stand(a,o))]);}
 if(now[id]!=null&&allPlayOf(now,id)!==allPlayOf(then,id))lines.push(['All-Play this week',(allPlayOf(then,id)?'From '+allPlayOf(then,id)+' to ':'Now ')+allPlayOf(now,id)]);
 const h0=best(then),h1=best(now);if(h1&&(!h0||h0[0]!==h1[0]||h0[1]!==h1[1]))lines.push(['High score',fname(h1[0])+' '+one(h1[1])+(!h0?'':h0[0]===h1[0]?', up from '+one(h0[1]):'. It was '+fname(h0[0])+', '+one(h0[1]))]);
 const others=world.pairs.filter(p=>!foes.includes(p.a)&&!foes.includes(p.b)&&p.a!==id&&p.b!==id).filter(p=>{const a=margin(then,p.a,p.b),b=margin(now,p.a,p.b);return a!==null&&b&&Math.sign(a)!==Math.sign(b);});if(others.length)lines.push([plural(others.length,'other lead change'),others.map(p=>{const d=margin(now,p.a,p.b);return fname(d>0?p.a:p.b)+' now leads '+fname(d>0?p.b:p.a)+' by '+one(Math.abs(d));}).join('. ')]);
 const fixes=items.filter(i=>i.kind==='correction'&&i.what.some(x=>x.starter)).length;if(fixes)lines.push(['Corrections',plural(fixes,'play')+' scored differently now']);
 const big=items.filter(i=>i.significant&&!(i.changed&&i.changed<=world.at())).sort((a,b)=>Number(Boolean(alertOf(b,id)))-Number(Boolean(alertOf(a,id)))||b.weight-a.weight).slice(0,4).sort((a,b)=>a.at-b.at);
 return big.length||lines.some(([,v])=>!v.startsWith('Still '))?{lines,big,count:items.length,from:from.at}:null;
}
/** gap: when this browser's own list of moments begins, if that is after the last look. */
export function Away({world,id,from,gap=null,onDetails,onClose}){
 const s=summary(world,id,from);if(!s)return null;const who=i=>world.people[(i.what??i.credits).find(c=>c.starter)?.id]?.name;
 return h('section',{class:'pt-away','aria-labelledby':'pt-h-away'},h('div',{class:'pt-away-h'},h('h3',{id:'pt-h-away'},'Since '+clockAt(s.from)),h('button',{type:'button',class:'ubtn sm','data-fk':'pt-away-x',on:{click:onClose}},'Done')),
  h('dl',null,s.lines.map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))),
  s.big.length?h('ul',null,s.big.map(i=>h('li',null,h('button',{type:'button',class:'gd-link','data-fk':'pt-away:'+i.key,on:{click:()=>onDetails(i)}},heading(i)+': '+who(i)),h('small',null,[clockAt(i.at),gameName(world,i.game),effects(i,id).find(n=>n.big)?.text].filter(Boolean).join(' · '))))):null,
  h('p',{class:'gd-soft'},gap!==null?'Scoring from before '+clockAt(gap)+' came while this page wasn’t open, so the list starts there. The scores above are complete.':plural(s.count,'scoring play')+' since then, all in the list below.'));
}
