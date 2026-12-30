// The latest thing in the league worth an interruption, in one line on My Matchup and the Scoreboard. It opens Prime Time at that moment, and leaves by itself.
import {h} from '../../../lib/dom.js';
import {alertOf,milestones} from '../../../plays/moments.js';
import {fname} from '../../league/season_model.js';
import {heading,effects,reached} from './moment.js';
/** How long it stays, in seconds. */
export const STAYS=900;
export const latestAlert=(world,id)=>{const items=world?.items()??[],now=world?.at();for(let k=items.length-1;k>=0&&now-items[k].at<=STAYS;k--)if(!items[k].changed&&alertOf(items[k],id))return items[k];return null;};
/** onOpen(item): go to Prime Time with that moment in the big spot. */
export function AlertLine({world,id,href,onOpen}){
 const item=latestAlert(world,id);if(!item)return null;const kind=alertOf(item,id),mark=kind==='milestone'?milestones(item)[0]:null,who=(item.what??item.credits).filter(c=>c.starter),c=who.find(c=>c.id===mark?.player)??who[0],news=effects(item,id),p=world.people[c.id],pts=item.kind==='correction'?c.total:c.points;
 const text=mark?.team?fname(mark.team)+' is past '+mark.points+' for the week':(mark?null:kind==='all-play'?news.find(n=>/All-Play/.test(n.text)):news.find(n=>n.big))?.text??p.name+' '+(pts<0?'−':'+')+Math.abs(pts).toFixed(1)+' for '+fname(c.franchise)+reached(item,c.id).replace(' · ',', '),mins=Math.round((world.at()-item.at)/60);
 return h('p',{class:'gd-alert','data-kind':kind},h('b',null,kind==='milestone'?'Milestone':kind==='all-play'?'All-Play move':heading(item)),' ',h('span',null,text+'.'),' ',h('small',null,mins<1?'Just now':mins+' min ago'),' ',h('a',{class:'gd-link',id:'gd-alert',href,on:{click:()=>onOpen(item)}},'See it in Prime Time'));
}
