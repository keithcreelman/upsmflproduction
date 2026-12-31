// Salary with AAV, once, for every page that shows both (C-1, approved December 31, 2026). Salary leads. AAV stands under it only when it is a different amount, in an outlined box with an arrow and the
// word, so color is never the only sign. A place at his position that differs is said even when the amounts are the same. An AAV that isn't on record is always named.
import {h} from '../../lib/dom.js';
import {aavLine} from '../../data/contract_report.js';
import {moneyCompact} from '../../format/index.js';
/** pos: his position, for a place. season: the one a changed AAV starts in. line: aavLine()'s answer. */
export function AavLine(line,{pos='',season=null}={}){
 if(!line)return null;
 if(line.kind==='missing')return h('span',{class:'sal-aav is-none'},'AAV not on record');
 if(line.kind==='differs')return h('span',{class:'sal-aav',title:`AAV is ${line.way>0?'higher':'lower'} than this salary`},h('i',{'aria-hidden':'true'},line.way>0?'▲':'▼'),' AAV ',moneyCompact(line.aav),line.rank===null?null:` ${pos}${line.rank}`,h('span',{class:'sr-only'},line.way>0?', higher than this salary':', lower than this salary'));
 return [line.from===null?null:h('span',{class:'sal-aav'},'AAV ',moneyCompact(line.from),season?` from ${season}`:' later'),line.rank===null?null:h('small',{class:'sal-rank'},`AAV rank ${pos}${line.rank}`)];
}
/** salary: dollars. aav, next: on record now and next season. rank, payRank: places, only where the page shows places. */
export function SalaryAav({salary,aav,next=null,pos='',rank=null,payRank=null,season=null,places=false}){
 if(salary==null)return h('span',{class:'none'},'–');
 return h('span',{class:'sal'},h(places?'b':'span',null,moneyCompact(salary)),places&&payRank!==null?` ${pos}${payRank}`:null,AavLine(aavLine(salary,aav,{next,rank:places?rank:null,payRank:places?payRank:null}),{pos,season}));
}
