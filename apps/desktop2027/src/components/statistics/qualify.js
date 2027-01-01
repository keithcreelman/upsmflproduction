// Who a Statistics table shows, the same in each: qualified, not qualified or all, and how many games it takes. Qualifying decides who has a PPG rank, never who can be shown. The usual
// minimum is half the weeks shown. Another one is this page's own: ranks everywhere else in the app keep the usual one.
import {plural} from '../../format/index.js';
import {withMinimum} from '../../data/player_index.js';
import {RATE_LEAST,RATE_PARTS,rateLeast} from '../../data/minimums.js';
import {filters} from './state.js';
import {choice,segment} from './ui.js';
const weeksOf=index=>index.games??index.to-index.from+1;
/** The index with the minimum chosen here, or as it was. A choice belongs to the number of weeks it was made for: ten games means nothing over the last four weeks. */
export const byMinimum=index=>filters.least&&filters.least.of===weeksOf(index)?withMinimum(index,filters.least.n):index;
export const showing=()=>filters.minimum?'yes':filters.under?'under':'all';
/** The players to show, out of lines that each have a score. */
export const shownOf=(lines,index)=>{const who=showing();return who==='all'?lines:lines.filter(r=>r.games>=index.ppgMinimum===(who==='yes'));};
export const showEveryone=()=>{filters.minimum=false;filters.under=false;};
/** The two controls. lines: everyone at the position with a score. */
export function QualifyControls({index,lines,redraw}){
 const enough=lines.filter(r=>r.games>=index.ppgMinimum).length,of=weeksOf(index),usual=index.usualMinimum??index.ppgMinimum;
 return [segment('Show',[['yes','Qualified ('+enough+')'],['under','Not qualified ('+(lines.length-enough)+')'],['all','All ('+lines.length+')']],showing(),v=>{filters.minimum=v==='yes';filters.under=v==='under';redraw();}),
  choice('stats-least','Minimum',Array.from({length:of},(_,i)=>[i+1,plural(i+1,'game')]),index.ppgMinimum,v=>{filters.least=Number(v)===usual?null:{n:Number(v),of};redraw('stats-least');})];
}
/** How many chances a rate needs to be ranked: the usual number, or less. Only beside figures that have one. */
export function RateMinimum({weeks,positions,redraw}){
 const spots=positions.filter(p=>RATE_LEAST[p]),one=spots.length===1?spots[0]:null;if(!spots.length)return null;
 const words=part=>part===0?'Any number':one?rateLeast(one,weeks,part)+' '+RATE_LEAST[one].unit:part===1?'The usual':Math.round(part*100)+'% of the usual';
 return choice('stats-rate-least','Rates need',RATE_PARTS.map(p=>[p,words(p)]),filters.part,v=>{filters.part=Number(v);redraw('stats-rate-least');});
}
/** How many the choice leaves out, or null. */
export const leftOut=(lines,index)=>{const n=lines.length-shownOf(lines,index).length,who=showing();return !n||who==='all'?null:n+(who==='yes'?' below':' at or above')+' the '+index.ppgMinimum+'-week minimum hidden';};
/** Said while the minimum isn't the usual one. */
export const ownMinimum=(index,shares=false)=>(index.usualMinimum===undefined?null:'Your minimum of '+plural(index.ppgMinimum,'game')+' decides the PPG'+(shares?', Startable, Boom and Bust':'')+' ranks on this page only. The usual one is half the weeks: '+index.usualMinimum+'.');
/** For the title of a file. */
export const minimumWords=index=>({yes:'At least '+plural(index.ppgMinimum,'game'),under:'Under '+plural(index.ppgMinimum,'game'),all:null})[showing()];
