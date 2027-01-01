// A request to open Statistics on something: a player, a position, a group of columns. Whoever links there leaves it here; Statistics takes it once when it
// opens. Kept in memory only, so an address never carries a player's name.
import {STATS_ORDER,statNames} from './player_stats.js';
let waiting=null;
/** {pos?, query?, set?}: the position, the player search and the group of columns to open with. */
export const askStatistics=want=>{waiting=Object.freeze({...want});};
export const takeStatisticsAsk=()=>{const w=waiting;waiting=null;return w;};
/** Statistics found by name: [{label, group, positions}]. Every word typed has to be in the name or its group. */
export function findStatistics(query,most=6){
 const words=query.toLowerCase().split(/\s+/).filter(Boolean);if(!words.length||query.trim().length<2)return [];
 const out=new Map();
 for(const pos of STATS_ORDER)for(const {group,label} of statNames(pos)){const text=(label+' '+group).toLowerCase();if(!words.every(w=>w.length>2?text.includes(w):text.startsWith(w)||text.includes(' '+w)))continue;const key=group+'|'+label;if(!out.has(key))out.set(key,{label,group,positions:[]});out.get(key).positions.push(pos);}
 const first=x=>x.label.toLowerCase().startsWith(words[0])?0:1;
 return [...out.values()].sort((a,b)=>first(a)-first(b)).slice(0,most);
}
