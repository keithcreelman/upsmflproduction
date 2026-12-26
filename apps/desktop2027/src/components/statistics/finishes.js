// A player's weekly finishes, read without color: the bar's height says the band, and every week without a score has its own mark.
import {h} from '../../lib/dom.js';
import {WeekStrip} from '../player/parts.js';
export const FinishNumbers=WeekStrip;
/** The kind of a finished week: top, middle, lower, zero, minus, bye, none (no MFL score) or unsure (scored, not ranked). */
export const kindOf=f=>f.bye?'bye':f.points===null?'none':f.points===0?'zero':f.points<0?'minus':f.place===null?'unsure':f.place<=12?'top':f.place<=24?'middle':'lower';
export const MARK={zero:'0',minus:'−',bye:'B',none:'–',unsure:'?'};
export const weekWords=(f,pos)=>'Week '+f.week+': '+(f.bye?'NFL bye':f.points===null?'no MFL score':f.points.toFixed(1)+' points'+(f.place===null?', not ranked':', '+f.place+' of '+f.of+' '+pos));
const cell=(kind,title)=>h('i',{class:'st-fin '+kind,title:title??null,'aria-hidden':'true'},MARK[kind]??null);
export function FinishBars(p){const words=p.finishes.map(f=>weekWords(f,p.pos??'players'));return h('span',{class:'st-finishes',role:'img','aria-label':words.join('; ')},p.finishes.map((f,i)=>cell(kindOf(f),words[i])));}
const key=(kind,words)=>h('span',{class:'st-key'},h('span',{class:'st-finishes'},cell(kind)),words);
export const FinishLegend=numbers=>numbers?h('div',{class:'st-legend'},h('b',null,'Weekly finish:'),'The number is the player’s place at the position that week. A filled box is a top-12 week and an outlined one is 13–24. B is an NFL bye, 0 is a scored zero, and – is no MFL score, which is not a zero.')
 :h('div',{class:'st-legend'},h('b',null,'Weekly finish:'),key('top','Full bar: top 12 at the position'),key('middle','Two-thirds: 13–24'),key('lower','One-third: below 24'),key('zero','Played, 0 points'),key('minus','Negative'),key('bye','Team bye'),key('none','No MFL score (not a bye, not a zero)'),key('unsure','Uncertain'),h('span',null,'Color repeats the bar height. Why a player didn’t play isn’t available here.'));
