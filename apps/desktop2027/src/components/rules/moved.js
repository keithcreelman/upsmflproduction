// "Where did everything go?": old page names and where they live now, with the guides, the words and the report form beside them, as approved.
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {sectionHref} from '../kit/kit.js';
import {Ruled} from '../league/parts.js';
import {LEAGUE_LINKS} from '../../data/league_links.js';
import {saveDraft} from '../../feedback/report.js';
import {plural} from '../../format/index.js';
import {GUIDES,START,guideHref,outside} from './help_more.js';

const at=(area,name,slug)=>[area+' › '+name,sectionHref(slug,name)],fo=n=>at('Front Office',n,'front-office'),gd=n=>at('Game Day',n,'game-day'),mk=n=>at('Market',n,'market'),lg=n=>at('League',n,'league'),au=n=>at('Auctions',n,'auctions'),rd=n=>at('Rookie Draft',n,'rookie-draft'),help=n=>at('Rules & Help',n,'rules-help');
/** [old name, where it is now, address, [[another place, address]]]. Only places that exist in this version. */
export const MOVED=Object.freeze([
 ['Lineup Submission',...gd('Lineup')],['Live Scoring',...gd('My Matchups'),[['Scoreboard',gd('Scoreboard')[1]]]],['Add/Drop Players',...mk('Free agents')],['Blind Bid Waiver Request',...mk('My bids')],
 ['Propose Trade · Pending Trades · Trade Bait','Market › Trade war room › Builder · Offers · Trade block',mk('Trade war room')[1]],['IR / Taxi Squad moves',...fo('Roster & Contracts'),[['Contract Actions',fo('Contract Actions')[1]]]],['Rosters (all teams)',...lg('Franchises')],
 ['Standings · Schedule',...lg('Standings'),[['Scores & Schedule',lg('Scores & Schedule')[1]]]],['Transactions',...lg('Transactions')],['Draft Room',...rd('Draft Room')],['Auction Room',...au('Room')],['Player Search · Stats','Players','#/players',[['Statistics','#/statistics']]],
 ['League Calendar','Calendar (top bar)','#/calendar',[['League › Calendar',lg('Calendar')[1]]]],['Message Board',...help('Messages and polls')],['Franchise Setup (name, logo)','Account menu › Settings','#/settings'],['UPS Home Hub','Home','#/home'],['UPS Front Office · Roster Workbench','Front Office','#/front-office'],
 ['UPS Rookie Draft Hub · Auction Hub','Rookie Draft','#/rookie-draft',[['Auctions','#/auctions']]],['Auction War Room: research on every franchise',...au('Prepare')],['Auction War Room: live monitoring and compliance','Commissioner workspace › Seasonal events (commissioner only)',sectionHref('commissioner','Seasonal events')],
 ['Contract actions and cap planning',...fo('Contract Actions'),[['Cap Plan',fo('Cap Plan')[1]]]],['Draft picks you hold',...fo('Draft Picks')],['Auction results',...au('League results')],['Rookie draft results',...rd('Results')],['Weekly articles and previews','UPS Center','#/ups-center'],['Champions and past seasons',...lg('History')],['Rulebook',...help('Rulebook')]]);
const OUTSIDE=[['Lite Mode',LEAGUE_LINKS.classic]];   // they leave this site
/** Rows whose old or new name holds every word typed. */
export const findMoved=q=>{const terms=q.toLowerCase().split(/\s+/).filter(Boolean);return [...MOVED.map(m=>({old:m[0],now:m[1],href:m[2],also:m[3]??[]})),...OUTSIDE.map(([old,out])=>({old,now:out.label,out,also:[]}))].filter(r=>terms.every(w=>[r.old,r.now,...r.also.map(a=>a[0])].join(' ').toLowerCase().includes(w)));};
export const GLOSSARY=Object.freeze([['All-Play','Your record if you had played every team each week. Playoff seeding is by All-Play %, not by your win-loss record.'],['Taxi squad','Up to 10 rookies, off the cap, with 3 one-week call-ups before promotion is permanent.'],['TCV','Total contract value. A contract is a length, a salary per year, and a TCV that is 75% guaranteed.'],
 ['MYM','Mid-Year Multi: turning an in-season pickup into a multi-year contract.'],['MYAC','Multi-Year Auction Contract: the contract set after winning a player at auction.'],['ERA','Expired Rookie Auction.'],['IDP','Individual defensive players. In UPS usage, IDP also includes kickers and punters.'],['Tag','One offense tag and one defense/ST tag a year. A tagged player hits next summer’s auction.'],
 ['AAV','Average annual value: the contract’s total divided by its years.'],['WW','Waiver wire.'],['FCFS','First come, first served.'],['IR','Injured reserve.'],['PPG','Points per game: points divided by weeks with a score.'],['Weekly finish','Where a player’s score ranked at the position that week.'],
 ['Projected','Worked out from what is signed today. It will change.'],['Not available','The number isn’t known. It never means zero.'],['Not confirmed','A move was sent but MFL hasn’t shown it yet. Check before you try again.']]);
const words=rows=>h('dl',{class:'ru-words'},rows.map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v))));
export const Glossary=()=>[h('h2',{id:'help-heading',tabindex:'-1'},'Glossary'),words(GLOSSARY),h('p',{class:'muted cap'},'These are the words this site uses. For the rule itself, see the Rulebook.')];
/** What happened, then the site's own report form, which adds the page and a picture. Nothing is sent. */
function Report(actions){
 const note=h('textarea',{id:'moved-note',class:'ufield-input',rows:'3',maxlength:'2000','data-no-record':''}),error=h('p',{role:'alert',class:'ut-vote-error'});
 return h('section',{class:'hp'},h('h3',null,'Report a problem'),h('p',{class:'muted'},'Nothing is sent for you. The next step fills in the page, lets you add a screenshot, and gives you the report to share.'),h('div',{class:'ut-draft'},h('label',{class:'ufield',for:'moved-note'},'What happened?',note)),error,
  h('p',null,h('span',{class:'muted'},'Page: '),'Rules & Help › Where did everything go?'),Button({label:'Review the report',variant:'pri',onClick:e=>{if(!note.value.trim()){error.textContent='Say what happened first.';note.focus();return;}error.textContent='';saveDraft({note:note.value,doing:null});actions.reportIssue(e.currentTarget);}}));
}
export function Moved(actions){
 const table=h('div'),status=h('p',{role:'status',class:'muted cap'});
 const now=r=>h('span',{class:'ru-now'},r.out?outside(r.out):h('a',{class:'ulink',href:r.href},r.now),r.also.map(([t,href])=>[' · ',h('a',{class:'ulink',href},t)]));
 function draw(q){const rows=findMoved(q);status.textContent=q.trim()?rows.length?plural(rows.length,'page')+' found':'No old page by that name. Press / to search the whole site.':'';
  table.replaceChildren(...(rows.length?[Ruled({caption:'Old pages and where they are now',className:'ru-moved',head:['You knew it as','Now'],rows:rows.map(r=>({cells:[{head:true,node:r.old},[h('span',{'aria-hidden':'true',class:'ru-arrow'},'→'),now(r)]]}))})]:[]));}
 draw('');
 return h('div',{class:'ru-gone'},h('div',null,h('h2',{id:'help-heading',tabindex:'-1'},'Classic MFL and old UPS pages, and where they live now'),
   h('label',{class:'sr-only',for:'moved-find'},'Old page name'),h('input',{id:'moved-find',type:'search',class:'field',placeholder:'Type an old page name, like pending trades',on:{input:e=>draw(e.target.value)}}),status,table,
   h('p',{class:'muted cap'},'Classic MFL stays one click away in the footer. UPS checks don’t apply there.')),
  h('aside',{class:'ru-side','aria-label':'Guides, words and reports'},
   h('section',{class:'hp'},h('h3',null,'How-to guides ',h('small',null,'one per journey')),h('dl',{class:'ru-journeys'},[[START,'The full welcome guide'],...GUIDES.slice(0,6).map(([job,,[where]])=>[job,where])].map(([job,where])=>h('div',null,h('dt',null,h('a',{href:guideHref(job)},job)),h('dd',null,where))))),
   h('section',{class:'hp'},h('h3',null,'Glossary'),words(GLOSSARY.slice(0,8)),h('p',null,h('a',{class:'ulink',href:sectionHref('rules-help','Glossary')},'All the words'))),Report(actions)));
}
