// One prospect's own page, inside Prepare › Prospects: the shared player heading, a Prospect section with everything known before a UPS pick, and the
// player profile's other sections. #/rookie-draft/prospects/<player>/<section>. College production and combine results have no cleared source, so their places say so.
import {h} from '../../lib/dom.js';
import {StatePanel} from '../state/state.js';
import {ROSTER_STATUS} from '../../data/player_index.js';
import {ROOKIE_SCHEDULE,rookieContract,rookieSalaryRange,moneyExact,snapshotDateLabel,position} from '../../format/index.js';
import {viewParts,sectionSlug,sectionHref} from '../kit/kit.js';
import {startAction} from '../kit/act.js';
import {openPlayerProfile} from '../player/profile.js';
import {Panel} from '../player/portrait.js';
import {factsFor} from '../player/facts.js';
import {TABS,body} from '../player/sections.js';
import {comparison,COMPARE_LIMIT} from '../player/parts.js';
import {teamPicks,slotLabel,ROUND_SIX_POSITIONS} from './draft_model.js';
import {nflSpot,nflName} from './prospect_facts.js';
import {setTag,StatusChip,prospectHref,visiting,say} from './prospect_tools.js';
import {fname,select,button,redraw} from './bits.js';
const SECTIONS=['Prospect',...TABS.filter(t=>t!=='Overview'&&t!=='News')],periods={period:'Regular season',mode:'Points',week:null};
/** The player an address asks for: #/rookie-draft/prospects/17502 → '17502'. null on the list itself. */
export const prospectAsked=()=>{const [id]=viewParts();return id&&/^[a-z]?\d{1,7}$/.test(id)?id:null;};
const dayLabel=day=>snapshotDateLabel(day).replace(/, \d{4}$/,'');
const missing=()=>h('span',{class:'dp-missing'},'Not available');
const kv=rows=>h('dl',{class:'dp-kv'},rows.filter(Boolean).map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v))));
const Block=(title,children,tag)=>h('section',{class:'dp-block'},h('div',{class:'dp-head'},h('h3',null,title),tag),children);
/** The contract the rookie scale gives one pick, or the range of a round whose order isn't set. */
function terms({slot=null,round,year}){
 const c=slot?rookieContract(slot):null,range=c?null:rookieSalaryRange(round),years=year+'–'+(year+ROOKIE_SCHEDULE.years-1),last=year+ROOKIE_SCHEDULE.years-1,option=last+1;
 const pay=c?moneyExact(c.salary):range.min===range.max?moneyExact(range.min):moneyExact(range.min)+' to '+moneyExact(range.max)+', by slot';
 const raised=c?.option?moneyExact(c.option.salary):round===1?moneyExact(range.min+ROOKIE_SCHEDULE.optionRaise)+' to '+moneyExact(range.max+ROOKIE_SCHEDULE.optionRaise):null;
 return kv([['Salary',pay+(c||range.min===range.max?' a year, ':'. A year, ')+years],['4th-year option',raised?option+' at '+raised+' · decide by the September '+last+' contract deadline':'Round 1 only'],['Taxi',round===1?'Round 1: not taxi eligible':'Round '+round+': taxi eligible']]);
}
export function ProspectProfile(w,p){
 if(!p)return [StatePanel({kind:'empty',title:'That prospect isn’t on any list here',action:h('a',{class:'ubtn',href:sectionHref('rookie-draft','Prospects')},'Open Prospects')})];
 const {snapshot,index,id}=w,real=w.list.real?index.byId.get(p.id)??null:null,them=real??{id:p.id,name:p.name,pos:position(p.pos??'')||null,team:p.team==='FA'?null:p.team,noTeam:p.team==='FA',bye:null,injury:null,injuryRead:null,franchiseId:null};
 const asked=viewParts()[1]??'',root=h('div',{class:'pp dp-profile'}),status=h('p',{class:'sr-only',role:'status'}),picks=teamPicks(snapshot.draft,id),away=visiting(id);
 let tab=SECTIONS.find(t=>sectionSlug(t)===asked)??'Prospect',editing=false,round=picks.rows[0]?.round??1,waiting=false;
 const news=()=>{if(waiting)return;waiting=true;setTimeout(()=>{waiting=false;if(root.isConnected&&!root.contains(document.activeElement?.closest?.('input,textarea,select')??null))draw();},40);};
 const choose=(t,focus)=>{tab=t;history.replaceState(history.state,'',prospectHref(p,t==='Prospect'?null:sectionSlug(t)));draw();if(focus)root.querySelector('#dp-t-'+sectionSlug(t))?.focus({preventScroll:true});};
 const go=href=>{location.hash=href;};
 function compare(){const all=comparison(id);if(!all.has(p.id)&&!all.add(p.id)){say('Compare holds '+COMPARE_LIMIT+' players. Remove one first.');return;}go(sectionHref('players','Compare'));}
 const tabs=()=>{const list=h('div',{class:'dp-tabs',role:'tablist','aria-label':'Prospect sections'},SECTIONS.map(t=>h('button',{type:'button',role:'tab',class:'ubtn',id:'dp-t-'+sectionSlug(t),'aria-selected':String(t===tab),'aria-controls':'dp-panel',tabindex:t===tab?'0':'-1','data-fk':'dp-tab:'+t,on:{click:()=>choose(t,true)}},t)));
  list.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d)return;e.preventDefault();choose(SECTIONS[(SECTIONS.indexOf(tab)+d+SECTIONS.length)%SECTIONS.length],true);});return list;};
 function notes(){
  const b=w.book(),rank=w.ranks().get(p.id)??null,on=b.rank(p.id),edited=b.edited(p.id),act=(fn,text)=>{fn();draw();if(text)say(text);};
  if(away)return h('p',{class:'dp-mini'},'Not shown. Notes are private to the owner who wrote them.');
  if(editing){
   const place=h('input',{class:'field',id:'pc-rank',type:'number',min:'1',max:String(w.list.rows.length),inputmode:'numeric',value:rank??''}),tier=h('input',{class:'field',id:'pc-tier',type:'number',min:'1',max:'20',inputmode:'numeric',value:b.tier(p.id)??''}),note=h('textarea',{class:'field',id:'pc-note',rows:'3',maxlength:'200'},b.note(p.id));
   const save=()=>{const at=Number.parseInt(place.value,10),t=Number.parseInt(tier.value,10);
    if(at>=1){if(!on)b.add(p.id);if((w.ranks().get(p.id)??null)!==at){const by=w.by(),there=b.order.filter(i=>by.has(i)&&!w.gone(by.get(i))),near=there[Math.min(at,there.length)-1];b.place(p.id,near?b.rank(near):at);}}else if(on&&!w.gone(p))b.drop(p.id);
    if((b.tier(p.id)??null)!==(t>=1&&t<=20?t:null))b.setTier(p.id,t);if(b.note(p.id)!==note.value.trim())b.setNote(p.id,note.value);editing=false;draw();root.querySelector('[data-fk=dp-edit]')?.focus();say('Saved for '+p.name+'.');};
   return h('form',{class:'dr-form',on:{submit:e=>{e.preventDefault();save();}}},h('div',{class:'fo-controls'},w.gone(p)?null:h('label',{class:'fo-field',for:'pc-rank'},'My rank',place),h('label',{class:'fo-field',for:'pc-tier'},'My tier (1 to 20)',tier)),h('label',{class:'fo-field',for:'pc-note'},'My note',note),
    h('p',{class:'muted cap'},w.gone(p)?'A taken prospect has no rank. The tier and note are kept.':'Clear My rank to take the player off your board.'),h('div',{class:'fo-controls'},button('Save',save,{pri:true,fk:'dp-save'}),button('Cancel',()=>{editing=false;draw();root.querySelector('[data-fk=dp-edit]')?.focus();},{fk:'dp-cancel'})));
  }
  const line=[b.tier(p.id)===null?null:'Tier '+b.tier(p.id),b.note(p.id)?'“'+b.note(p.id)+'”':null].filter(Boolean).join(' · ');
  return [h('p',{class:'dp-mini'},'Private to you.'),h('p',{class:'dp-mini'},line||'No tier or note yet.',line&&edited?h('span',{class:'muted'},' · edited '+dayLabel(edited)):null),b.original(p.id)?h('p',{class:'muted cap'},'Original rank '+b.original(p.id)+', kept for your review after the draft.'):null,
   h('div',{class:'fo-controls'},button('Edit rank, tier and note',()=>{editing=true;draw();root.querySelector('#pc-note')?.focus();},{fk:'dp-edit'}),button(b.queued(p.id)?'Queued ✓':'+ Queue',()=>act(()=>b.queued(p.id)?b.dequeue(p.id):b.enqueue(p.id),b.queued(p.id)?p.name+' left your queue.':p.name+' is in your queue.'),{name:b.queued(p.id)?'Queued: '+p.name+'. Take out':'Queue '+p.name,fk:'dp-queue'}))];
 }
 function prospect(){
  const s=w.statusOf(p),made=s.made,team=p.team&&p.team!=='FA'?nflName(p.team):null,rank=w.ranks().get(p.id)??null,six=!p.pos?StatusChip('Not verified'):ROUND_SIX_POSITIONS.includes(p.pos)?StatusChip('Available'):StatusChip('Restricted'),day=snapshotDateLabel(snapshot.rosters?.snapshotDate??snapshot.snapshotDate);
  const over=w.list.real&&snapshot.draft.history.some(x=>x.year===w.list.year),held=real?.franchiseId,inj=real?.injury;
  const statusLine=h('span',null,StatusChip(s.status),' ',h('small',{class:'muted'},made?slotLabel(made)+' '+(made.franchiseId?fname(made.franchiseId):'team not recorded'):s.by?fname(s.by):over&&s.status==='Available'?'not selected in the '+w.list.year+' draft':''));
  const deal=made?Block('Drafted at '+slotLabel(made),terms({slot:slotLabel(made),round:made.round,year:w.list.year}),office()):over?Block('If drafted',h('p',{class:'dp-mini'},'The '+w.list.year+' draft is over and nobody selected this player.'),office())
   :Block('If drafted in Round '+round,[picks.rows.length>1?select('dp-round','Your pick',picks.rows.map(r=>[r.round,'Round '+r.round+(r.own?'':', from '+fname(r.originalFranchiseId))]).filter(([r],i,all)=>all.findIndex(x=>x[0]===r)===i),round,v=>{round=Number(v);draw();}):null,terms({round,year:w.list.year}),round===6&&p.pos&&!ROUND_SIX_POSITIONS.includes(p.pos)?h('p',{class:'muted cap'},'Round 6 doesn’t take this position.'):null],office());
  return h('div',{class:'dp-three'},
   Block('Draft status',kv([['Draft status',statusLine],['NFL draft position',p.nfl?nflSpot(p)+(team?' · '+team:''):w.list.real?'Not drafted'+(team?' · '+team:''):missing()],away?null:['My rank',rank?rank+' · private':w.book().rank(p.id)?'Taken · private':'Not ranked · private'],['Round 6',h('span',null,six,' ',!p.pos?'position not listed':ROUND_SIX_POSITIONS.includes(p.pos)?'Round 6 takes '+p.pos:'offense')],
    w.list.real?['Today ('+day+')',held?h('span',null,StatusChip('On a UPS roster'),' ',fname(held)):'Not on a UPS roster']:null])),
   h('div',{class:'dp-block-pair'},Block('College production',h('p',{class:'dp-mini'},'Final college season by position: ',missing(),h('small',{class:'muted'},'No cleared college statistics source yet.'))),Block('Combine and pro day',h('p',{class:'dp-mini'},'40-yard, vertical, broad, 3-cone: ',missing(),h('small',{class:'muted'},'No cleared combine source yet.')))),
   Block('Injury',kv([['Designation',inj?[inj.status,inj.detail].filter(Boolean).join(' · '):real?.injuryRead?'Not on MFL’s injury list':missing()],['Roster status',held?ROSTER_STATUS[real.rosterStatus]??'Not recorded':'Not on a UPS roster'],['Lineup eligibility',!held?'Not applicable':real.rosterStatus==='ROSTER'?'On the active roster, so can be started':'Can’t be started from '+(real.rosterStatus==='TAXI_SQUAD'?'the taxi squad':'injured reserve')],['Expected return',inj?.expectedReturn??'Only when a source gives one']])),
   deal,Block('My notes',notes()),
   Block('Comparisons',[h('p',{class:'muted'},'Compare up to four players or prospects with the shared Compare tool. Production rows fill in once a cleared source exists.'),real?button('Open Compare',()=>go(sectionHref('players','Compare')),{fk:'dp-open-compare'}):h('p',{class:'muted cap'},'Compare works with players in the league data. This list’s names aren’t.')]));
 }
 const office=()=>h('span',{class:'state dp-from'},'From Front Office');
 function draw(){
  const facts=real?factsFor(real,index,news):null,bio=facts?.who??null,b=w.book(),tagged=b.star(p.id),chosen=comparison(id).has(p.id);
  const line=[p.nfl?'NFL draft '+w.list.year+': '+nflSpot(p).toLowerCase():w.list.real?'Not drafted by the NFL in '+w.list.year:null,p.college??'College not listed',[p.height,p.weight?p.weight+' lb':null].filter(Boolean).join(', ')||null,p.age==null?null:'age '+p.age+(w.list.asOf?' ('+dayLabel(w.list.asOf)+')':'')].filter(Boolean).join(' · ');
  const head=Panel(them,bio,{id:'dp-name',own:line});head.classList.add('pp-hero');
  const x=real?{p:real,index,snapshot,me:id,view:periods,facts,full:true,redraw:draw,start:(a,opener)=>startAction({id:a.id,args:a.args,estimate:a.estimate,opener}),tab:t=>SECTIONS.includes(t)?choose(t,true):openPlayerProfile(p.id,null,{snapshot,tab:t}),open:(next)=>openPlayerProfile(next,document.activeElement,{snapshot}),starts:()=>[],leave:go,
   compareTop:others=>{const all=comparison(id);all.clear();[real,...others].forEach(q=>all.add(q.id));go(sectionHref('players','Compare'));}}:null;
  redraw(root,[h('p',{class:'dp-back'},h('a',{class:'ulink',href:sectionHref('rookie-draft','Prospects'),'data-back':''},'‹ All prospects')),w.list.real===false?h('div',{class:'dr-practice',role:'note'},h('b',null,'Sample player'),h('span',null,'This player isn’t real.')):null,head,
   h('div',{class:'dp-bar'},tabs(),h('div',{class:'dp-bar-end'},real?button(chosen?'Compare ✓':'Compare',compare,{fk:'dp-compare',name:'Compare '+p.name}):null,away?null:h('button',{type:'button',class:'ubtn','aria-pressed':String(tagged),'data-fk':'dp-watch',on:{click:()=>{setTag(w,p,!tagged);draw();say(p.name+(tagged?' no longer has the Rookie Draft tag.':' is on your Watchlist with the Rookie Draft tag.'));}}},(tagged?'★':'☆')+' Watchlist · Rookie Draft'))),
   h('div',{id:'dp-panel',role:'tabpanel','aria-labelledby':'dp-t-'+sectionSlug(tab)},tab==='Prospect'?prospect():x?h('div',{class:'pp-sheet dp-sheet'},body(x,tab)):StatePanel({kind:'unavailable',title:'Not available for this prospect',body:'This list isn’t matched to players in the league data.'})),
   h('p',{class:'muted cap'},(w.list.real?'Facts: league prospect file (built '+snapshotDateLabel(w.list.asOf)+') and MFL player list. Today line: MFL rosters, as of '+snapshotDateLabel(snapshot.rosters?.snapshotDate??snapshot.snapshotDate)+'.':w.list.id==='mine'?'Facts: your own file. The name isn’t checked against MFL.':'Everything about this player is made up.')+(real&&bio?' Photo: ESPN and MFL.':''))]);
 }
 draw();return [h('h2',{class:'sr-only'},'Prospects'),status,root];
}
