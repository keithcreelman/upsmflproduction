// More of Rules & Help: proposing a rule change, how-to guides, writing to other owners, and the MFL pages for jobs still done there.
// Nothing here is sent anywhere. A draft is copied by the owner and posted by the owner. What needs the league server says it isn't connected.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {store} from '../../core/store.js';
import {Button,Checkbox} from '../controls/controls.js';
import {Card} from '../card/card.js';
import {DataTable} from '../table/table.js';
import {StatePanel} from '../state/state.js';
import {Note} from '../../screens/shared.js';
import {sectionHref} from '../kit/kit.js';
import {LEAGUE_LINKS,MFL_PAGES} from '../../data/league_links.js';
import {SIM_FRANCHISES} from '../../data/sim_franchises.js';
export const outside=(l,label=l.label)=>h('a',{class:'ulink',href:l.href,target:'_blank',rel:'noopener noreferrer'},label,' ',icon('external'),h('span',{class:'sr-only'},' (opens outside Desktop 2.0)'));
export const NotConnected=text=>h('p',{class:'ut-off'},h('span',{class:'state not-verified'},'Not connected'),' ',text);
/** A form that writes text to copy. fields: [{key,label,rows|options,max}]. keep: the store key, or null to hold it for this visit only. */
const held={};
function Draft({id,fields,keep,compose,ready,copyLabel}){
 const value=keep?store.get(keep)??{}:held[id]??={},status=h('p',{role:'status',class:'muted cap'}),copy=Button({label:copyLabel,variant:'pri',onClick:run}),clear=Button({label:'Clear',onClick:()=>{for(const [k,el] of inputs){el.value=k==='to'?el.options[0].value:'';delete value[k];}if(keep)store.remove(keep);status.textContent='Cleared.';check();}});
 const inputs=new Map(fields.map(f=>{const el=f.options?h('select',{id:id+'-'+f.key,class:'field'},f.options.map(o=>h('option',{value:o},o))):f.rows?h('textarea',{id:id+'-'+f.key,class:'ufield-input',rows:String(f.rows),maxlength:String(f.max)}):h('input',{id:id+'-'+f.key,class:'ufield-input',type:'text',maxlength:String(f.max)});
  el.value=value[f.key]??(f.options?f.options[0]:'');el.dataset.noRecord='';el.addEventListener(f.options?'change':'input',()=>{value[f.key]=el.value;if(keep)store.set(keep,value);check();});return [f.key,el];}));
 const now=()=>Object.fromEntries([...inputs].map(([k,el])=>[k,el.value.trim()]));
 function check(){copy.disabled=!ready(now());}
 async function run(){try{await navigator.clipboard.writeText(compose(now()));status.textContent='Copied. It hasn’t been sent. Paste it where you want to post it.';}catch{status.textContent='Couldn’t copy. Select the text and copy it yourself.';}}
 check();return h('div',{class:'ut-draft'},fields.map(f=>h('label',{class:'ufield',for:id+'-'+f.key},f.label,inputs.get(f.key))),h('div',{class:'filters'},copy,clear),status);
}
export const proposalText=v=>['Rule proposal: '+v.title,'','What would change:',v.change,...(v.why?['','Why:',v.why]:[])].join('\n');
export const messageText=v=>'To: '+v.to+'\n\n'+v.text;
export const Propose=()=>h('div',{class:'ut-propose'},h('section',null,h('h3',null,'Votes in progress'),StatePanel({kind:'unavailable',title:'Votes aren’t connected here',body:'This page can’t see whether a vote is open. Rule votes are held in the league’s Discord. Finished votes are listed below.'})),
 h('section',null,h('h3',null,'Suggest a rule change'),NotConnected('Write it here, copy it, and send it to the commissioner yourself. Your draft stays in this browser.'),
  Draft({id:'prop',keep:'ruleProposal',copyLabel:'Copy proposal',ready:v=>v.title&&v.change,compose:proposalText,fields:[{key:'title',label:'Title',max:120},{key:'change',label:'What would change',rows:4,max:2000},{key:'why',label:'Why (optional)',rows:3,max:2000}]})));
export const Messages=()=>h('div',{class:'ut-changes'},h('h2',{id:'help-heading',tabindex:'-1'},'Messages and polls'),
 h('div',{class:'ut-cards'},h('section',null,h('h3',null,'Message board'),h('p',null,'League posts are on MFL’s message board.'),outside(MFL_PAGES.board)),
  h('section',null,h('h3',null,'League polls'),h('p',null,'Polls are held on MFL. Results are there too.'),outside(MFL_PAGES.polls)),
  h('section',null,h('h3',null,'Weekly nominations'),h('p',null,'The weekly nomination and vote feature isn’t part of this site.'))),
 h('section',null,h('h3',null,'Write to an owner'),NotConnected('Write it here and copy it. It isn’t saved or sent.'),
  Draft({id:'msg',keep:null,copyLabel:'Copy message',ready:v=>v.text,compose:messageText,fields:[{key:'to',label:'To',options:['Whole league',...SIM_FRANCHISES.map(f=>f.name)]},{key:'text',label:'Message',rows:5,max:2000}]})));
const site=(area,s)=>sectionHref(area,s);
/** [job, [steps], [where here, address], the MFL page where it is finished or null]. */
export const GUIDES=Object.freeze([
 ['Set your lineup',['Open Game Day, then Lineup.','Check the warnings for empty spots, byes and injured starters.','Try changes, then set the lineup on MFL.'],['Game Day › Lineup',site('game-day','Lineup')],'lineup'],
 ['Add or drop a player',['Open Market, then Free agents.','Compare players and check your cap room.','Put in the claim on MFL.'],['Market › Free agents',site('market','Free agents')],'addDrop'],
 ['Work out a trade',['Open Market, then Trade war room.','Pick a team and build both sides.','Make the offer on the league’s Trades page.'],['Market › Trade war room',site('market','Trade war room')],'trades'],
 ['Plan next season’s cap',['Open Front Office, then Cap Plan.','Choose who to keep, cut, extend or tag.','Save the plan. It changes nothing in the league.'],['Front Office › Cap Plan',site('front-office','Cap Plan')],null],
 ['Get ready for an auction',['Open Auctions, then Prepare.','Check your room and who could be available.','Bid on MFL when the auction opens.'],['Auctions › Prepare',site('auctions','Prepare')],'auction'],
 ['Check your draft picks',['Open Rookie Draft, then My picks.','See which picks you hold and which you traded.'],['Rookie Draft › My picks',site('rookie-draft','My picks')],null],
 ['Look up a past season',['Open League, then History.','Pick a season, an owner or a record.'],['League › History',site('league','History')],null]]);
export const Guides=()=>h('div',null,h('h2',{id:'help-heading',tabindex:'-1'},'How-to guides'),h('div',{class:'ut-cards'},GUIDES.map(([job,steps,[where,href],mfl])=>h('section',null,h('h3',null,job),h('ol',{class:'ut-lines'},steps.map(s=>h('li',null,s))),
 h('p',null,h('a',{class:'ulink',href},where)),mfl?h('p',null,outside(MFL_PAGES[mfl],MFL_PAGES[mfl].label+' on MFL')):null))));
const ON_MFL=[['Set your lineup','lineup'],['Add or drop players','addDrop'],['Make or answer a trade offer','trades'],['Bid in an auction','auction'],['Follow live scoring','scoring'],['Read the message board','board'],['Vote in a poll','polls'],['Read player news','news'],['See your franchise’s details','franchise'],['Everything else','reports']];
export const OnMfl=()=>h('div',null,h('h2',{id:'help-heading',tabindex:'-1'},'Classic MFL and Mobile 2.0'),h('p',null,'These open in a new tab. MFL may ask you to sign in.'),
 DataTable({caption:'Pages on Classic MFL',tableClass:'dt-text ut-table',rows:ON_MFL.map(([job,key])=>({job,page:MFL_PAGES[key]})),columns:[{key:'job',label:'To do this',id0:true},{key:'page',label:'Open',render:r=>outside(r.page)}]}),
 h('p',null,outside(LEAGUE_LINKS.classic,'Classic MFL home'),' · ',outside(LEAGUE_LINKS.mobile,'Mobile 2.0')),Note('Mobile 2.0 opens at its first page. It has no address for each section yet.'));
/** The MFL page for the same job as the page you're on, for the footer. */
export const classicFor=hash=>MFL_PAGES[[[/^#\/game-day\/lineup/,'lineup'],[/^#\/game-day/,'scoring'],[/^#\/market\/trade/,'trades'],[/^#\/market/,'addDrop'],[/^#\/auctions/,'auction'],[/^#\/league\/transactions/,'moves'],[/^#\/league\/standings/,'standings'],[/^#\/(calendar|league\/calendar)/,'calendar'],[/^#\/players/,'news'],[/^#\/front-office/,'rosters']].find(([re])=>re.test(hash))?.[1]]??null;
// ---------- Settings ----------
export const ALERT_KINDS=Object.freeze([['transactions','Transactions','Moves and trades'],['draft','Draft activity','Picks and your turn'],['auction','Auction notices','Nominations and being outbid'],['news','Player news','Injuries and status changes'],['league','League activity','Votes, results and dates'],['editorial','UPS Center','New issues']]);
export function AlertChoices(){
 const saved=store.get('alertChoices')??{};
 return Card({id:'set-alerts',title:'Notification choices',children:[NotConnected('Your choices are kept in this browser. They don’t change any alert yet, here or on Discord.'),
  h('p',null,h('b',null,'Required actions'),' are always on: an open lineup spot, a roster over the limit and anything else you must do.'),
  h('div',{class:'ut-alerts',role:'group','aria-label':'Optional notifications on this site'},ALERT_KINDS.map(([key,label,about])=>Checkbox({label,note:about,checked:saved[key]!==false,onChange:v=>{saved[key]=v;store.set('alertChoices',saved);}}))),
  Note('Discord messages keep working as they do today.')]});
}
export const TeamDetails=()=>Card({id:'set-details',title:'Team name, logo and contact details',children:[h('p',null,'These are changed on MFL, after you sign in there. A new name shows here the next time league data is updated.'),outside(MFL_PAGES.franchise),Note('Team artwork on this site is being reviewed separately.')]});
