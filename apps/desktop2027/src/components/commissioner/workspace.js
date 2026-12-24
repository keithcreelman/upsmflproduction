// The commissioner's workspace: eight sections, one address each (#/commissioner/<section>). Nothing here is drawn, counted or asked for unless the league says
// the person signed in is the commissioner (access.js). Everyone else gets the page any unknown address gets. Looking at another team changes nothing here:
// the pages are about the whole league, and what an owner keeps privately is never read for them.
// Every change ends at one last step, and that step sends nothing in this version.
import {h} from '../../lib/dom.js';
import {LEAGUE} from '../../data/league_now.js';
import {PageHead,SectionTabs,sectionFrom,sectionHref} from '../kit/kit.js';
import {Label} from '../label/label.js';
import {Money} from '../money/money.js';
import {StackTable,team,playerName} from '../draft/bits.js';
import {playerIndex} from '../../data/player_index.js';
import {officeTeam} from '../../data/cap_team.js';
import {outside} from '../rules/help_more.js';
import {MFL_PAGES,LEAGUE_LINKS} from '../../data/league_links.js';
import {weekdayDateLabel,snapshotDateLabel,easternTimeLabel,plural} from '../../format/index.js';
import {etClock} from '../../live/when.js';
import {leagueNow} from '../../live/league_clock.js';
import {isCommissioner,forgetWith} from './access.js';
import {ANSWERS,answer,askAll,answersConnected} from './answers.js';
import {SECTIONS,nameOf,attention,countIn,notSeen,commissionerMoves} from './model.js';
import {SAVED_DATES,DATES_READ,leagueDates} from '../../data/league_dates_2027.js';
import {TOOLS,STANDS} from './tools.js';
import {Form,From,H,lines,mark,nothing,teamOptions,typedIn} from './parts.js';
import {Transactions,Compliance} from './work.js';
import {Seasonal} from './seasonal.js';
export const AREA='commissioner';
const link=(text,href)=>h('a',{class:'ulink',href},text);
let view={showAll:false,look:''},asked=false,dates=null,askDates=null;
forgetWith(()=>{view={showAll:false,look:''};asked=false;});
/** f(season) -> Promise of the league calendar's answer. null: this copy can't ask, and the saved answer is used. */
export const useDates=f=>{askDates=f;};
const allAnswers=()=>({...Object.fromEntries(Object.keys(ANSWERS).map(n=>[n,answer(n)])),now:leagueNow()});
const datesFor=s=>leagueDates(dates??(s.season+1===Number(SAVED_DATES.season)?SAVED_DATES:null),s.calendar?.rows??[],s.season+1);
export const itemsNow=()=>isCommissioner()&&LEAGUE?attention({snapshot:LEAGUE,dates:datesFor(LEAGUE),answers:allAnswers()}):[];
const WITHHELD=['Blind bids that are waiting: players, amounts, order and drops','How many bids a team has in','Cap room after bids','Auction maximums and target prices','Plans and saved scenarios','Draft board and queue','Watchlist and notes','Private messages'];

function Overview(s,items){
 const answers=allAnswers(),blind=notSeen(answers);
 return [h('div',{class:'cm-two'},h('section',null,H(items.length?plural(items.length,'thing')+' to handle':'Nothing found that needs you'),
   items.length?h('ul',{class:'cm-items'},items.map(i=>h('li',null,h('div',null,h('b',null,i.title),i.note?h('small',{class:'muted cap'},i.note):null),link(i.section,sectionHref(AREA,i.section))))):h('p',{class:'muted'},'This covers rosters, cap room, contracts and league dates.'),
   blind.length?h('div',{class:'cm-blind'},h('b',null,'Not checked here'),h('p',null,'This list can’t include these yet: '+blind.map(b=>ANSWERS[b.name].what+(b.part?' (only part was read)':'')).join(', ')+'.')):null),
  h('section',null,H('Look at a team'),TeamView(s))),
 H('Every tool you have today'),StackTable({caption:'Commissioner tools and where each one is',tableClass:'ut-table',rows:TOOLS,columns:[{key:'tool',label:'Tool',id0:true},{key:'section',label:'Section',render:r=>link(r.section,sectionHref(AREA,r.section))},{key:'state',label:'Where it stands',render:r=>STANDS[r.state]}]}),
 h('p',{class:'muted cap'},'Tools on the current site open from ',outside(LEAGUE_LINKS.classic),'.')];
}
/** What the whole league can already see about a team, with the private parts named and never fetched. */
function TeamView(s){
 const pick=h('select',{id:'cm-look',class:'field','data-no-record':'',on:{change:e=>{view.look=e.target.value;redraw();}}},teamOptions().map(([v,t])=>h('option',{value:v,selected:v===view.look},t))),id=view.look;let t=null;if(id)try{t=officeTeam(s,id);}catch{/* said below */}
 return h('div',{class:'cm-look'},h('label',{class:'fo-field',for:'cm-look'},'Team',pick),id?h('div',null,h('dl',{class:'ukv'},[['Active roster',t?String(t.counts.active):'Not known'],['Injured reserve',t?String(t.counts.ir):'Not known'],['Taxi squad',t?String(t.counts.taxi):'Not known'],['Cap room',Money({value:t?.cap.room??null})]].flatMap(([k,v])=>[h('dt',null,k),h('dd',null,v)])),
   h('p',null,link('See the team page',sectionHref('league','Franchises')+'/'+id)),h('h4',null,'Private to this owner'),h('ul',{class:'cm-withheld'},WITHHELD.map(x=>h('li',null,h('span',null,x),Label({family:'data',value:'withheld'})))),h('p',{class:'muted cap'},'Withheld means it’s never sent to this page.')):h('p',{class:'muted'},'You see what the whole league can see. Private things stay private.'));
}
const REASONS=['The owner asked for help','Checking how the page looks to them','Checking a problem they reported'];
function Administration(s,items){
 const rows=datesFor(s),season=s.season+1,limits=[['Cap limit',Money({value:s.contracts?.summaries?.[0]?.capSetting??null})],['Active roster','27 to 30'],['Injured reserve','Up to 15'],['Taxi squad','Up to 10']];
 const state=d=>!d.day?mark('off','Not set'):d.expected?mark('wait','Expected, not confirmed'):d.site==='differs'?mark('over','Two different days'):mark('ok','Set');
 return [H('League dates for '+season),StackTable({caption:'League dates for '+season,tableClass:'ut-table',rows,columns:[{key:'name',label:'Date',id0:true},{key:'day',label:'When',render:d=>d.day?weekdayDateLabel(d.day)+(d.time?', '+d.time:''):h('span',{class:'muted'},'Not set')},{key:'state',label:'Status',render:state},{key:'site',label:'On this site',render:d=>d.site==='behind'?'Not showing yet':d.site==='differs'?'Shows another day':d.key===null?'Not on the calendar page':d.day?'Same':'Not set'}]}),
  h('p',{class:'muted cap'},dates?'From the league calendar just now.':season===Number(SAVED_DATES.season)?'From the league calendar, read '+snapshotDateLabel(DATES_READ)+'.':'The league calendar for '+season+' hasn’t been read.',' ',link('Open the calendar','#/calendar')),
  H('Set or move a date'),Form({id:'date',label:'Review the change',fields:[{key:'id',label:'Date',options:[['','Choose one'],...rows.map(d=>[d.id,d.name])]},{key:'day',label:'New day',type:'date'},{key:'time',label:'Time, Eastern',type:'time',hint:'Leave it empty if the hour isn’t decided.'},{key:'why',label:'Reason',max:200}],
   check:v=>!v.id?'Choose a date.':!/^\d{4}-\d\d-\d\d$/.test(v.day)?'Choose the new day.':v.day.slice(0,4)!==String(season)?'That day isn’t in '+season+'.':!v.why?'Give a reason.':null,
   review:v=>{const d=rows.find(x=>x.id===v.id);return {title:'Change a league date',confirm:'Save the date',lines:[d.name,'Now: '+(d.day?weekdayDateLabel(d.day)+(d.time?', '+d.time:''):'not set'),'New: '+weekdayDateLabel(v.day)+(v.time?', '+easternTimeLabel(v.time):', no hour set'),'Reason: '+v.why,['ups_contract_deadline','ups_tag_deadline'].includes(d.id)?'This date closes contract moves for every owner.':null,'MFL’s own calendar is a separate step.']};}}),
  H('Open a team’s own view'),h('p',null,'Read only. The owner sees that you looked, when and why. Their private things stay withheld.'),
  Form({id:'open',label:'Review',fields:[{key:'team',label:'Team',options:teamOptions()},{key:'why',label:'Reason',options:[['','Choose a reason'],...REASONS.map(r=>[r,r])]}],check:v=>!v.team?'Choose a team.':!v.why?'Choose a reason. It’s recorded for the owner.':null,
   review:v=>({title:'Open '+nameOf(v.team)+'’s view',confirm:'Record it and open',lines:['Reason: '+v.why,'You stay signed in as yourself, and nothing can be changed from that view.','It opens only after the visit is recorded. That record isn’t connected yet, so the view can’t open.']})}),
  H('Season limits'),h('dl',{class:'ukv'},limits.flatMap(([k,v])=>[h('dt',null,k),h('dd',null,v)])),h('p',{class:'muted cap'},'These come from the rules and MFL’s settings. Change them on ',outside(LEAGUE_LINKS.classic,'Classic MFL'),'.')];
}
const WHERE=[['board','MFL message board'],['all','Email every owner, through MFL'],['one','Email one owner, through MFL']];
function Communications(){
 const v=typedIn('post');
 return [H('Write to the league'),h('p',null,'Read it over before the last step. Nothing goes out on its own, and nothing here posts to Discord.'),
  Form({id:'post',label:'Preview the message',again:redraw,fields:[{key:'where',label:'Where',options:WHERE,redraw:true},...(v.where==='one'?[{key:'team',label:'Team',options:teamOptions()}]:[]),{key:'subject',label:'Subject',max:120},{key:'body',label:'Message',rows:7,max:4000}],
   check:x=>x.where==='one'&&!x.team?'Choose a team.':!x.subject?'Write a subject.':!x.body?'Write the message.':null,
   review:x=>({title:'Send this message?',confirm:x.where==='board'?'Post it':'Send it',lines:['Goes to: '+(x.where==='board'?'the MFL message board. Every owner can read it':x.where==='all'?'all 12 owners, by email':nameOf(x.team)+', by email'),'Subject: '+x.subject,h('span',{class:'cm-body'},x.body)]})}),
  h('p',null,outside(MFL_PAGES.board),' · ',outside(MFL_PAGES.polls)),H('Discord'),h('p',null,'League posts to Discord, and which channel each one uses, stay on the current site.')];
}
function Health(s){
 const live=Object.entries(s.live??{}).filter(([,v])=>Number.isFinite(v)),NAMES={teams:'Rosters, contracts and cap',injuries:'Injuries',adjustments:'Charges and credits',transactions:'Moves',scores:'Scores'};
 return [H('This site'),h('dl',{class:'ukv'},[['League data saved',snapshotDateLabel(s.snapshotDate)],...live.filter(([k])=>NAMES[k]).map(([k,v])=>[NAMES[k],'Updated '+etClock(v)]),['Sending to MFL','Off'],['Commissioner answers from the league server',answersConnected()?'Connected':'Not connected']].flatMap(([k,v])=>[h('dt',null,k),h('dd',null,v)])),
  H('League server'),From('health',(d,whole)=>[StackTable({caption:'Scheduled jobs',tableClass:'ut-table',rows:d.jobs,columns:[{key:'name',label:'Job',id0:true},{key:'at',label:'Last ran',render:r=>r.at===null?'Not known':etClock(r.at)},{key:'status',label:'Status',render:r=>r.status||'Not known'}]}),
   d.flags.length?StackTable({caption:'Switches',tableClass:'ut-table',rows:d.flags,columns:[{key:'name',label:'Switch',id0:true},{key:'on',label:'Now',render:r=>r.on===null?mark('unknown','Not known'):r.on?'On':'Off'}]}):nothing(whole,'No switches are listed.')]),
  H('Settings the server is missing'),From('settings',(d,whole)=>d.missing.length?lines(d.missing.map(m=>m.key+(m.group?' ('+m.group+')':''))):nothing(whole,'None. Names are checked here, never values.')),
  H('Turn a switch on or off'),Form({id:'switch',label:'Review the change',fields:[{key:'name',label:'Switch',options:answer('health').state==='ready'&&answer('health').data.flags.length?[['','Choose one'],...answer('health').data.flags.map(f=>[f.key,f.name])]:undefined,max:80},{key:'to',label:'Change to',options:[['off','Off'],['on','On']]},{key:'why',label:'Reason',max:200}],check:v=>!v.name?'Name the switch.':!v.why?'Give a reason.':null,
   review:v=>({title:'Turn “'+(answer('health').data?.flags.find(f=>f.key===v.name)?.name??v.name)+'” '+v.to,confirm:'Turn it '+v.to,lines:['It changes what owners can do right away.','Reason: '+v.why]})})];
}
function History(s){
 const moves=commissionerMoves(s),index=playerIndex(s),people=new Map((s.transactions?.players??[]).map(p=>[p.playerId,p.name])),shown=view.showAll?moves:moves?.slice(0,20);
 const names=refs=>refs.filter(r=>r[0]==='p').map((r,i)=>[i?', ':null,playerName(r.slice(1),index?.byId.get(r.slice(1))?.name??people.get(r.slice(1))??'MFL player '+r.slice(1),s,index)]);
 return [H('Moves you entered on MFL in '+s.season),moves===null?h('p',{class:'muted'},'This copy doesn’t have the season’s moves.'):!moves.length?h('p',{class:'muted'},'MFL’s log has none.'):[StackTable({caption:'Commissioner entries',tableClass:'ut-table',rows:shown,columns:[{key:'at',label:'When',id0:true,render:r=>etClock(r.at*1000,0)},{key:'team',label:'Team',render:r=>team(r.franchiseId)},{key:'in',label:'Added',render:r=>r.added.some(x=>x[0]==='p')?h('span',null,names(r.added)):'None'},{key:'out',label:'Removed',render:r=>r.removed.some(x=>x[0]==='p')?h('span',null,names(r.removed)):'None'}]}),
   moves.length>shown.length?h('button',{type:'button',class:'ubtn','data-fk':'cm-all',on:{click:()=>{view.showAll=true;redraw();}}},'Show all '+moves.length):null,h('p',{class:'muted cap'},'From MFL’s log. It names the commissioner, not the reason.')],
  H('Entries that passed over a check'),From('submissions',(d)=>d.entries===null?h('p',{class:'muted'},'These couldn’t be read.'):d.entries.length?StackTable({caption:'Entries that passed over a check',tableClass:'ut-table',rows:d.entries,columns:[{key:'name',label:'Player',id0:true},{key:'team',label:'Team',render:r=>team(r.team)},{key:'passed',label:'Check passed over',render:r=>r.passed.join(', ')||'Not recorded'},{key:'reason',label:'Reason'},{key:'at',label:'When',render:r=>r.at===null?'Not known':etClock(r.at,0)}]}):h('p',{class:'muted'},'None recorded.'),'these entries'),
  H('Times you opened a team’s own view'),h('p',{class:'ut-off'},'Not connected. The record of visits has no place on the league server yet, so those views can’t open.')];
}
const DRAW={'Overview':Overview,'League administration':Administration,'Transactions and repairs':Transactions,'Seasonal events':Seasonal,'Rules and compliance':Compliance,'Communications':Communications,'System health':Health,'Audit history':History};
let drawn=null;
/** Draws the open section again in place, keeping the reader's spot. */
function redraw(){
 if(!drawn?.isConnected||!isCommissioner())return;const key=drawn.contains(document.activeElement)?document.activeElement.id||document.activeElement.dataset.fk:null;
 const next=build();drawn.replaceWith(next);drawn=next;if(key)(next.querySelector('#'+CSS.escape(key))??next.querySelector('[data-fk="'+CSS.escape(key)+'"]'))?.focus({preventScroll:true});
}
function build(){
 const s=LEAGUE,section=sectionFrom(SECTIONS),items=itemsNow(),n=countIn(items,section);
 return h('div',{class:'pg research-page ut-page dr-page cm-page'},PageHead({title:'Commissioner',stamp:'Only you can see this. Nothing here is sent.'}),SectionTabs({area:AREA,label:'Commissioner sections',sections:SECTIONS,active:section}),
  h('section',{class:'fo-panel','aria-labelledby':'cm-heading'},h('h2',{id:'cm-heading',tabindex:'-1'},section,section!=='Overview'&&n?h('span',{class:'cm-n'},n+' to handle'):null),DRAW[section](s,items,redraw)));
}
export function CommissionerPage(){
 if(!isCommissioner()||!LEAGUE)return null;
 if(!asked){asked=true;askAll().then(got=>{if(got)redraw();});
  const season=LEAGUE.season+1;askDates?.(season).then(b=>{if(isCommissioner()&&b?.ok===true&&String(b.season)===String(season)){dates=b;redraw();}}).catch(()=>{});}
 return drawn=build();
}

