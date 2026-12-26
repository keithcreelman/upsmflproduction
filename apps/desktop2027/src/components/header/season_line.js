// One line that points to the page the day makes useful (R01 N9; shell board 10): "Draft day: open the Draft Room". It only points. The reader stays where they
// are, the tabs keep their order, and nothing about it is counted, stored or sent. Shown inside the area it is about, and never on the page it points to.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {sectionFrom,sectionHref} from '../kit/kit.js';
import {phaseOf,homeNow} from '../home/phase.js';
const areaOf=hash=>/^#\/([a-z0-9-]+)/.exec(hash||'')?.[1]??'';
/** {area, when, words, to} for today, or null. Only an event that is on now, by the league's own dates. */
export function suggestionFor(phase){
 if(phase.id==='draft')return {area:'rookie-draft',when:'Draft day',words:'open the Draft Room',section:'Draft Room'};
 if((phase.id==='faa'||phase.id==='era')&&phase.auction.opened!==false)return {area:'auctions',when:(phase.id==='faa'?'Free Agent Auction':'Expired Rookie Auction')+' under way',words:'open the Room',section:'Room'};
 if(phase.id==='deadline'&&phase.closed!==true)return {area:'market',when:'Trade deadline today',words:'open the Trade war room',section:'Trade war room'};
 if(phase.id==='playoffs')return {area:'game-day',when:'Playoffs',words:'open the brackets',section:'Playoffs'};
 return null;
}
const same=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase();
/** sections: the names on the page's tabs. here: the one that is open. */
export function SeasonLine(snapshot,hash,sections,here=sectionFrom(sections,hash)){
 if(!snapshot?.calendar)return null;const s=suggestionFor(phaseOf(snapshot,homeNow(snapshot)));
 if(!s||areaOf(hash)!==s.area||!sections.some(x=>same(x,s.section))||same(here,s.section))return null;
 return h('p',{class:'season-line'},h('b',null,s.when+':'),' ',h('a',{class:'ulink',href:sectionHref(s.area,s.section)},s.words,' ',icon('arrow-right')),h('span',{class:'muted cap'},'You stay on '+here+'.'));
}
/** Puts the line under a page's own section tabs, when there is one to show. */
export function addSeasonLine(page,snapshot,hash){
 const tabs=page.querySelector?.('.kit-tabs');if(!tabs)return;const line=SeasonLine(snapshot,hash,[...tabs.querySelectorAll('a')].map(a=>a.textContent),tabs.querySelector('[aria-current="page"]')?.textContent);if(line)tabs.after(line);
}
