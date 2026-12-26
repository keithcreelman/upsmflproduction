// Three small things at the end of a page's title line, the same way on every page (R01 N7, N10; shell board 8, commissioner board f11):
//   what the page was called before, for the first season only · a "?" to the rules the page rests on · for a verified commissioner, the way to the matching tools.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {RULEBOOK} from '../../data/rulebook.js';
import {topicHref} from '../rules/rulebook.js';
import {formerName} from '../../data/old_names.js';
import {sectionHref} from '../kit/kit.js';
/** [address, rule topics]. The first address that fits is used, so the longer ones come first. */
const RULES=Object.freeze([
 ['#/front-office/contract-actions',['extending-restructuring','tags','cutting']],['#/front-office/draft-picks',['trades']],['#/front-office/adjustments-and-penalties',['cutting']],['#/front-office',['salary-cap','contracts']],
 ['#/game-day/lineup',['lineups']],['#/game-day/playoffs',['standings']],['#/game-day',['scoring']],['#/market/trade-war-room',['trades']],['#/market',['acquiring']],['#/auctions',['acquiring']],
 ['#/league/standings',['standings']],['#/league/calendar',['deadlines']],['#/league/transactions',['acquiring','trades']],['#/calendar',['deadlines']],['#/statistics',['scoring']],['#/players',['contracts']]]);
export function rulesFor(hash){
 const here=(hash||'').split('?')[0].toLowerCase(),ids=here==='#/league'?['standings']:RULES.find(([at])=>here===at||here.startsWith(at+'/'))?.[1]??[];
 return ids.map(id=>RULEBOOK.topics.find(t=>t.id===id)).filter(Boolean);
}
/** Pages with a matching set of commissioner tools (CM-23): [address, section]. */
const TOOLS=Object.freeze([['#/rookie-draft','Seasonal events'],['#/auctions','Seasonal events'],['#/league/calendar','League administration'],['#/calendar','League administration'],['#/league/transactions','Transactions and repairs'],['#/front-office','Transactions and repairs'],['#/rules-help','Rules and compliance'],['#/game-day/lineup','Rules and compliance'],['#/ups-center','Communications'],['#/build','System health']]);
export const toolsFor=hash=>{const here=(hash||'').split('?')[0].toLowerCase();return TOOLS.find(([at])=>here===at||here.startsWith(at+'/'))?.[1]??null;};
export function PageAux({hash,season,firstSection='',commissioner=false}){
 const old=formerName(hash,season,firstSection),rules=rulesFor(hash),tools=commissioner?toolsFor(hash):null;if(!old&&!rules.length&&!tools)return null;
 return h('div',{class:'pg-aux'},old?h('span',{class:'pg-old'},'Formerly: '+old):null,
  rules.length?h('span',{class:'pg-rules'},h('span',{class:'pg-q','aria-hidden':'true'},'?'),h('span',{class:'sr-only'},'Rules for this page: '),rules.flatMap((t,i)=>[i?' · ':' ',h('a',{class:'ulink',href:topicHref(t.id)},t.title)])):null,
  tools?h('a',{class:'pg-cm',href:sectionHref('commissioner',tools),'aria-label':'Commissioner: '+tools},'Commissioner ',icon('arrow-right')):null);
}
/** Puts it at the end of the page's own title line. A page with no such line is left alone, and Auctions keeps its own link to the commissioner's tools. */
export function addPageAux(page,{hash,season,commissioner}){
 const head=page.querySelector?.('.pg-title,.ar-title');if(!head)return;const tab=page.querySelector('.kit-tabs a'),firstSection=(tab?.getAttribute('href')??'').split('/')[2]??'';
 const aux=PageAux({hash,season,firstSection,commissioner:commissioner&&!page.querySelector('.ar-commish')});if(aux)head.append(aux);
}
