// The small field: where a play started, where it finished, and nothing the play data doesn't state (src/plays/drawing.js). Colors are in prime.css.
import {drawingOf,drawingWords} from '../../../plays/drawing.js';
const NS='http://www.w3.org/2000/svg',MID=26.65;
const s=(tag,attrs={},...kids)=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))if(v!=null)n.setAttribute(k,String(v));for(const c of (attrs.class??'').split(' ')){if(WIDE[c])n.setAttribute('stroke-width',WIDE[c]);if(TALL[c])n.setAttribute('font-size',TALL[c]);}for(const k of kids.flat())if(k!=null)n.append(k);return n;};
// Sizes in yards of the drawing, by what the line or label is.
const WIDE={'pt-yard':.18,'pt-goal-line':.5,'pt-start':.8,'pt-first':.8,'pt-ball':1.1,'pt-x':1.1,'pt-run':1.5,'pt-return':1.5,'pt-sack':1.7,'pt-end':.3},TALL={'pt-yard-n':3.4,'pt-zone':7,'pt-deep-n':3.6};
const X=x=>10+x;
function shapes(d){
 const out=[],Y=MID+d.lane*19;let y=MID,end=null;
 const line=(c,a,b,y1,y2)=>s('line',{class:'pt-draw '+c,x1:X(a),x2:X(b),y1,y2,pathLength:1}),arc=(c,a,b,y1,y2,up)=>s('path',{class:c+' is-air',d:`M${X(a)} ${y1}Q${X((a+b)/2)} ${Math.min(y1,y2)-up} ${X(b)} ${y2}`});
 for(const p of d.steps){
  if(p.k==='kick')out.push(arc('pt-ball',p.a,p.b,MID,MID,16));
  else if(p.k==='field goal'){if(p.b!==null)out.push(arc(p.made?'pt-ball is-good':'pt-ball is-miss',p.a,p.b,MID,p.made?MID:/right/.test(p.how??'')?MID+d.dir*7:/left/.test(p.how??'')?MID-d.dir*7:MID,14));}
  else if(p.k==='pass'){out.push(arc('pt-ball',p.a,p.b,MID,Y,Math.min(11,3+Math.abs(p.b-p.a)/4)));if(p.exact)out.push(s('circle',{class:'pt-catch',cx:X(p.b),cy:Y,r:1.2}));y=Y;}
  else if(p.k==='incomplete'||p.k==='interception'){out.push(arc('pt-ball',p.a,p.b,MID,Y,5),s('path',{class:p.k==='incomplete'?'pt-x':'pt-x is-lost',d:`M${X(p.b)-1.6} ${Y-1.6}l3.2 3.2m0 -3.2l-3.2 3.2`}));y=Y;}
  else if(p.k==='return'){out.push(line('pt-return',p.a,p.b,y,y+5));y+=5;}
  else if(p.k==='sack')out.push(line('pt-sack',p.a,p.b,MID,MID));
  else{out.push(line('pt-run',p.a,p.b,y,Y));y=Y;}
  end=p.k==='incomplete'?null:p.b;
 }
 if(end!==null)out.push(s('ellipse',{class:'pt-end',cx:X(end),cy:y,rx:2,ry:1.25}));return out;
}
/** play → {node, words}. node is null when the play can't be drawn; words then say why. */
export function Field(play){
 const d=drawingOf(play),words=drawingWords(d,play);if(d.why)return {node:null,words};
 const at=(x,c)=>s('line',{class:c,x1:X(x),x2:X(x),y1:0,y2:53.3}),yards=[10,20,30,40,50,60,70,80,90],end=(x,code,turn)=>s('text',{class:'pt-zone',transform:`translate(${x} ${MID})rotate(${turn})`},code);
 // On a punt, the spots that matter are the receiving team's 20, 10 and 5.
 const zone=d.zone?[20,10,5].map(n=>s('rect',{class:'pt-deep is-'+n+(d.within===n?' is-hit':''),x:d.zone.dir>0?X(100-n):X(0),y:0,width:n,height:53.3})):[],marks=d.zone?[20,10,5].map(n=>s('text',{class:'pt-deep-n',x:d.zone.dir>0?X(100-n)+.6:X(n)-.6,y:n===20?5:n===10?9.6:14.2,'text-anchor':d.zone.dir>0?'start':'end'},String(n))):[];
 return {words,node:s('svg',{class:'pt-field',viewBox:'0 0 120 53.3',role:'img','aria-label':words},s('rect',{class:'pt-grass',width:120,height:53.3}),s('rect',{class:'pt-goal',width:10,height:53.3}),s('rect',{class:'pt-goal',x:110,width:10,height:53.3}),zone,end(7.2,play.away,-90),end(112.8,play.home,90),yards.map(x=>[at(x,'pt-yard'),s('text',{class:'pt-yard-n',x:X(x),y:50.8},String(x>50?100-x:x))]),at(0,'pt-goal-line'),at(100,'pt-goal-line'),marks,
  play.kind==='field goal'?null:at(d.los,'pt-start'),d.first!==null?at(d.first,'pt-first'):null,shapes(d))};
}
/** What the lines mean, once, where the drawing is explained. */
export const FIELD_KEY='Blue is where the play started and yellow is the first-down line. A dashed line shows where the ball went from and to, not its flight.';
