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
import {sectionHref,sectionSlug,viewParts} from '../kit/kit.js';
import {Votes} from './votes.js';
import {LEAGUE_LINKS,MFL_PAGES} from '../../data/league_links.js';
import {LEAGUE} from '../../data/league_now.js';
import {finalStep} from '../../live_rooms/room_kit.js';
import {mine,ownPlace,whose} from '../../core/whose.js';
import {alertChoices} from '../../data/alert_choices.js';
import {boardPost,ownerEmail} from '../../data/mfl_messages.js';
import {SIM_FRANCHISES} from '../../data/sim_franchises.js';
/** An MFL league page for the season this site's league data is from: MFL's addresses carry the year, and it moves on when the data does. */
const inSeason=href=>LEAGUE?href.replace(/(myfantasyleague\.com\/)20\d\d\//,'$1'+LEAGUE.season+'/'):href;
export const outside=(l,label=l.label)=>h('a',{class:'ulink',href:inSeason(l.href),target:'_blank',rel:'noopener noreferrer'},label,' ',icon('external'),h('span',{class:'sr-only'},' (opens outside Desktop 2.0)'));
export const NotConnected=text=>h('p',{class:'ut-off'},h('span',{class:'state not-verified'},'Not connected'),' ',text);
/** A form that writes text to copy. fields: [{key,label,rows|options,max}]. keep: the store key, or null to hold it for this visit only.
 *  send: {label, step(values) -> {title,confirm,lines}}: the last step too, which sends nothing in this version. The text stays either way.
 *  What a signed-in owner writes is theirs, and is gone from the page once they sign out. */
const held={};
function Draft({id,fields,keep:name,compose,ready,copyLabel,send=null}){
 const at=name&&ownPlace(store),keep=at&&at.key(name);   // where it was opened: a word typed after a sign-out never lands under the next person's name
 const value=keep?at.store.get(keep)??{}:held[mine(id)]??={},status=h('p',{role:'status',class:'muted cap'}),copy=Button({label:copyLabel,variant:send?undefined:'pri',onClick:run}),go=send?Button({label:send.label,variant:'pri',onClick:e=>finalStep({...send.step(now()),opener:e.currentTarget})}):null,clear=Button({label:'Clear',onClick:()=>{for(const [k,el] of inputs){el.value=k==='to'?el.options[0].value:'';delete value[k];}if(keep)at.store.remove(keep);status.textContent='Cleared.';check();}});
 const inputs=new Map(fields.map(f=>{const el=f.options?h('select',{id:id+'-'+f.key,class:'field'},f.options.map(o=>h('option',{value:o},o))):f.rows?h('textarea',{id:id+'-'+f.key,class:'ufield-input',rows:String(f.rows),maxlength:String(f.max)}):h('input',{id:id+'-'+f.key,class:'ufield-input',type:'text',maxlength:String(f.max)});
  el.value=value[f.key]??(f.options?f.options[0]:'');el.dataset.noRecord='';el.addEventListener(f.options?'change':'input',()=>{value[f.key]=el.value;if(keep)at.store.set(keep,value);check();});return [f.key,el];}));
 const now=()=>Object.fromEntries([...inputs].map(([k,el])=>[k,el.value.trim()]));
 function check(){copy.disabled=!ready(now());if(go)go.disabled=copy.disabled;}
 async function run(){try{await navigator.clipboard.writeText(compose(now()));status.textContent='Copied. It hasn’t been sent. Paste it where you want to post it.';}catch{status.textContent='Couldn’t copy. Select the text and copy it yourself.';}}
 check();return h('div',{class:'ut-draft'},fields.map(f=>h('label',{class:'ufield',for:id+'-'+f.key},f.label,inputs.get(f.key))),h('div',{class:'filters'},go,copy,clear),status);
}
export const proposalText=v=>['Rule proposal: '+v.title,'','What would change:',v.change,...(v.why?['','Why:',v.why]:[])].join('\n');
export const messageText=v=>'To: '+v.to+(v.subject?'\nSubject: '+v.subject:'')+'\n\n'+v.text;
export const Propose=()=>h('div',{class:'ut-propose'},h('section',null,h('h3',null,'Votes in progress'),Votes()),
 h('section',null,h('h3',null,'Suggest a rule change'),NotConnected('Write it here, copy it, and send it to the commissioner yourself. '+(whose()===''?'Your draft lasts only until you close this page or sign in.':'Your draft stays in this browser.')),
  Draft({id:'prop',keep:'ruleProposal',copyLabel:'Copy proposal',ready:v=>v.title&&v.change,compose:proposalText,fields:[{key:'title',label:'Title',max:120},{key:'change',label:'What would change',rows:4,max:2000},{key:'why',label:'Why (optional)',rows:3,max:2000}]})));
export const Messages=()=>h('div',{class:'ut-changes'},h('h2',{id:'help-heading',tabindex:'-1'},'Messages and polls'),
 h('div',{class:'ut-cards'},h('section',null,h('h3',null,'Message board'),h('p',null,'League posts are on MFL’s message board. Read it there; you can write a post below.'),outside(MFL_PAGES.board)),
  h('section',null,h('h3',null,'League polls'),h('p',null,'Polls are held on MFL. Results are there too.'),outside(MFL_PAGES.polls)),
  h('section',null,h('h3',null,'Weekly nominations'),h('p',null,'The weekly nomination and vote feature isn’t part of this site.'))),
 h('div',{class:'ut-write'},h('section',null,h('h3',null,'Post to the message board'),NotConnected('It isn’t saved or sent. Copy it and paste it on the board.'),
  Draft({id:'board',keep:null,copyLabel:'Copy post',ready:v=>boardPost({subject:v.subject,body:v.text}),compose:v=>v.subject+'\n\n'+v.text,send:{label:'Review the post',step:v=>({title:'Post this?',confirm:'Post it',lines:['To the league’s message board. Every owner can read it.','Subject: '+v.subject,h('span',{class:'ut-vote-text'},v.text)]})},fields:[{key:'subject',label:'Subject',max:120},{key:'text',label:'Post',rows:5,max:4000}]})),
 h('section',null,h('h3',null,'Write to an owner'),NotConnected('Write it here and copy it. It isn’t saved or sent.'),
  Draft({id:'msg',keep:null,copyLabel:'Copy message',ready:v=>ownerEmail({to:teamNamed(v.to),subject:v.subject,body:v.text}),compose:messageText,send:{label:'Review the message',step:v=>({title:'Send this?',confirm:'Send it',lines:['To: '+v.to+', by email from MFL. Only that owner gets it.','Subject: '+v.subject,h('span',{class:'ut-vote-text'},v.text)]})},fields:[{key:'to',label:'To',options:['Choose an owner',...SIM_FRANCHISES.map(f=>f.name)]},{key:'subject',label:'Subject',max:120},{key:'text',label:'Message',rows:5,max:4000}]}))));
const teamNamed=name=>SIM_FRANCHISES.find(f=>f.name===name)?.id;
const site=(area,s)=>sectionHref(area,s);
/** [job, [steps], [where here, address], the MFL page where it is finished or null]. One for each thing an owner does. */
export const GUIDES=Object.freeze([
 ['Set your lineup',['Open Game Day, then My Matchup. Press a spot to change who is in it.','Check the warnings for empty spots, byes and injured starters.','Try changes, then set the lineup on MFL.'],['Game Day › My Matchup',site('game-day','My Matchup')],'lineup'],
 ['Extend a player',['Open Front Office, then Decisions & Cap Plan.','Pick the player and compare what each choice costs.','Press Add to plan to weigh it, or Execute to send it to MFL.'],['Front Office › Decisions & Cap Plan',site('front-office','Decisions & Cap Plan')],null],
 ['Place blind bids',['Open Market, then Free agents, and compare players.','Check your cap room, then see your bids under My bids.','Put in the claim on MFL.'],['Market › My bids',site('market','My bids')],'addDrop'],
 ['Make or answer a trade',['Open Market, then Trade war room.','Pick a team and build both sides, or open Offers to read one.','Make or answer the offer on the league’s Trades page.'],['Market › Trade war room',site('market','Trade war room')],'trades'],
 ['Free Agent Auction',['Open Auctions, then Prepare.','Check your room and who could be available.','Bid on MFL when the auction opens.'],['Auctions › Prepare',site('auctions','Prepare')],'auction'],
 ['Rookie Draft',['Open Rookie Draft, then My picks.','See which picks you hold and which you traded.','Rank players under Prospects.'],['Rookie Draft › My picks',site('rookie-draft','My picks')],null],
 ['Plan next season’s cap',['Open Front Office, then Decisions & Cap Plan.','Add the choices you’re weighing to a plan.','Compare it with what you’re already committed to. A plan changes nothing in the league.'],['Front Office › Decisions & Cap Plan',site('front-office','Decisions & Cap Plan')],null],
 ['Look up a past season',['Open League, then History.','Pick a season, an owner or a record.'],['League › History',site('league','History')],null]]);
/** The nine places in the header, in order: [name, address, what it's for]. */
export const NINE_PLACES=Object.freeze([['Home','#/home','What needs you today, your matchup and the league’s news.'],['Front Office','#/front-office','Your roster, contracts and cap.'],['Game Day','#/game-day','Your matchup and lineup, Prime Time, the scoreboard and the playoffs.'],['Players','#/players','Every player, your watchlist, comparisons and injuries.'],['Market','#/market','Free agents, blind bids and trades.'],['Rookie Draft','#/rookie-draft','Your picks, prospects, the draft room and past drafts.'],['Auctions','#/auctions','Getting ready, the auction room and results.'],['Statistics','#/statistics','Player stats, trends, value and records.'],['League','#/league','Standings, franchises, transactions, history and the calendar.']]);
export const guideHref=job=>sectionHref('rules-help','How-to guides')+'/'+sectionSlug(job);
export const START='Start here: the nine places';
export function Guides(){
 const asked=viewParts()[0],card=(job,...body)=>h('section',{id:'guide-'+sectionSlug(job),tabindex:'-1'},h('h3',null,job),body);
 const root=h('div',{class:'ru-guides'},h('h2',{id:'help-heading',tabindex:'-1'},'How-to guides'),
  card(START,h('dl',{class:'ru-nine'},NINE_PLACES.map(([name,href,about])=>h('div',null,h('dt',null,h('a',{class:'ulink',href},name)),h('dd',null,about)))),h('p',{class:'muted'},'Alerts, search, the calendar, this help and UPS Center are at the right of the header. Press / on any page to search.')),
  h('div',{class:'ut-cards'},GUIDES.map(([job,steps,[where,href],mfl])=>card(job,h('ol',{class:'ut-lines'},steps.map(s=>h('li',null,s))),h('p',null,h('a',{class:'ulink',href},where)),mfl?h('p',null,outside(MFL_PAGES[mfl],MFL_PAGES[mfl].label+' on MFL')):null))));
 if(asked)queueMicrotask(()=>{const el=root.querySelector('#guide-'+CSS.escape(asked));el?.scrollIntoView({block:'start'});el?.focus({preventScroll:true});});
 return root;
}
const ON_MFL=[['Set your lineup','lineup'],['Add or drop players','addDrop'],['Make or answer a trade offer','trades'],['Bid in an auction','auction'],['Follow live scoring','scoring'],['Read the message board','board'],['Vote in a poll','polls'],['Read player news','news'],['See your franchise’s details','franchise'],['Everything else','reports']];
/** The league on MFL with Lite Mode asked for (decision D2, December 16, 2026). Whether it turns on from here hasn't been checked, so the page says that. */
const LITE=LEAGUE_LINKS.lite??null;
export const OnMfl=()=>h('div',null,h('h2',{id:'help-heading',tabindex:'-1'},'Classic MFL and Mobile 2.0'),h('p',null,'These open in a new tab. MFL may ask you to sign in.'),
 DataTable({caption:'Pages on Classic MFL',tableClass:'dt-text ut-table',rows:ON_MFL.map(([job,key])=>({job,page:MFL_PAGES[key]})),columns:[{key:'job',label:'To do this',id0:true},{key:'page',label:'Open',render:r=>outside(r.page)}]}),
 h('p',null,outside(LITE??LEAGUE_LINKS.classic,'Classic MFL home'),' · ',outside(LEAGUE_LINKS.mobile,'Mobile 2.0')),LITE?h('p',null,'Classic MFL home opens the league on MFL and asks for Lite Mode. We haven’t checked that it turns on from here. MFL’s own pages don’t make UPS checks.'):null,Note('Mobile 2.0 opens at its first page. It has no address for each section yet.'));
/** The MFL page for the same job as the page you're on, for the footer. */
export const classicFor=hash=>{const page=MFL_PAGES[[[/^#\/game-day\/my-matchup/,'lineup'],[/^#\/game-day/,'scoring'],[/^#\/market\/trade/,'trades'],[/^#\/market/,'addDrop'],[/^#\/auctions/,'auction'],[/^#\/league\/transactions/,'moves'],[/^#\/league\/standings/,'standings'],[/^#\/(calendar|league\/calendar)/,'calendar'],[/^#\/players/,'news'],[/^#\/front-office/,'rosters']].find(([re])=>re.test(hash))?.[1]]??null;return page&&{...page,href:inSeason(page.href)};};
// ---------- Settings ----------
export const ALERT_KINDS=Object.freeze([['transactions','Transactions','Moves and trades'],['draft','Draft activity','Picks and your turn'],['auction','Auction notices','Nominations and being outbid'],['news','Player news','Injuries and status changes'],['league','League activity','Votes, results and dates'],['editorial','UPS Center','New issues']]);
export function AlertChoices(){
 const kept=alertChoices(store),saved=kept.get();
 return Card({id:'set-alerts',title:'Notification choices',children:[NotConnected((whose()===''?'You aren’t signed in, so your choices last only until you close this page or sign in.':'Your choices are kept in this browser.')+' They don’t change any alert yet, here or on Discord. The league server has a place for two of them only, Auction notices (being outbid) and Player news (injuries), and saving there is switched off.'),
  h('p',null,h('b',null,'Required actions'),' are always on: an open lineup spot, a roster over the limit and anything else you must do.'),
  h('div',{class:'ut-alerts',role:'group','aria-label':'Optional notifications on this site'},ALERT_KINDS.map(([key,label,about])=>Checkbox({label,note:about,checked:saved[key]!==false,onChange:v=>kept.set(key,v)}))),
  Note('Discord messages keep working as they do today.')]});
}
export const TeamDetails=()=>Card({id:'set-details',title:'Team name, logo and contact details',children:[h('p',null,'These are changed on MFL, after you sign in there. A new name shows here the next time league data is updated.'),outside(MFL_PAGES.franchise),Note('Team artwork on this site is being reviewed separately.')]});
