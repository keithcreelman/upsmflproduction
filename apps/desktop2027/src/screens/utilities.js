import {savedAccount} from '../components/kit/saved.js';
import {h,append} from '../lib/dom.js';
import {defineScreen} from '../core/tier.js';
import {PageTitle,Note} from './shared.js';
import {DataTable} from '../components/table/table.js';
import {Button} from '../components/controls/controls.js';
import {FranchiseCell} from '../components/cell/cell.js';
import {Money} from '../components/money/money.js';
import {openDialog} from '../components/dialog/dialog.js';
import {dateTimeLabel} from '../format/index.js';
import {LEAGUE as LOCAL_STANDINGS} from '../data/league_now.js';
import {LeagueHelp} from '../components/rules/rulebook.js';
import {PageHead} from '../components/kit/kit.js';
import {SIM_FRANCHISES,franchiseById} from '../data/sim_franchises.js';
import {COMMISSIONER_SECTIONS,ACCESS_REASONS,RULE_TOPICS,rookieRuleExample,commissionerActive,startCommissioner,stopCommissioner,commissionerItems,openFranchiseSample,excuseSample,ownerAccessHistory,commissionerHistory} from '../data/sim_utilities.js';
const link=(label,route)=>h('a',{class:'ulink',href:'#/'+route},label);
const team=id=>FranchiseCell({franchise:franchiseById(id)});
const facts=rows=>h('dl',{class:'ukv'},rows.flatMap(([k,v])=>[h('dt',null,k),h('dd',null,v)]));
const helpTabs=['Rulebook','Proposals and changes','Where did everything go?','Glossary'];
const subnav=(labels,active,fn,name)=>h('div',{class:'research-presets',role:'group','aria-label':name},labels.map(v=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(v===active),on:{click:()=>fn(v)}},v)));
const mappings=[['Roster Workbench','Front Office','front-office'],['My Team','Front Office','front-office'],['Contract actions','Front Office','front-office'],['Auction War Room franchise research','Auctions › Prepare','auctions'],['Auction War Room live monitoring','Commissioner rehearsal › Seasonal events','commissioner'],['Player research','Players','players'],['Matchups and lineup','Game Day','game-day'],['Reports','League › History','league'],['Published issues','UPS Center','ups-center'],['Rulebook and proposals','Rules & Help','rules-help']];
export const rulesHelpScreen=defineScreen({id:'rules-help',title:'Rules & Help',destination:null,tier: 'simulated',render:ctx=>{
 if(LOCAL_STANDINGS)return LeagueHelp(ctx);
 let tab='Rulebook',topic=RULE_TOPICS.find(t=>t.id===new URLSearchParams(location.hash.split('?')[1]||'').get('topic'))||RULE_TOPICS[0],q='';
 const heading=h('h2',{id:'help-heading',tabindex:'-1'}),panel=h('section',{class:'fo-panel','aria-labelledby':'help-heading'});
 function redraw(){draw();heading.focus();}
 function rule(){
  const example=rookieRuleExample();
  const list=h('div',{class:'ut-topiclist'});
  const search=h('input',{type:'search',class:'field','aria-label':'Find a rule topic',placeholder:'Find a topic',value:q,on:{input:e=>{q=e.target.value;refresh();}}});
  function refresh(){const found=RULE_TOPICS.filter(r=>[r.title,r.summary].some(v=>v.toLowerCase().includes(q.toLowerCase().trim())));list.replaceChildren(...found.map(t=>h('button',{type:'button',class:'ubtn','aria-pressed':String(t===topic),on:{click:()=>{topic=t;redraw();}}},t.title)));if(!found.length)list.append(Note('No matching topic.'));}
  refresh();
  return h('div',{class:'ut-split ut-rule-layout'},h('aside',{class:'ut-rail','aria-label':'Rule topics'},search,list),h('article',{class:'ut-rule'},h('h3',null,topic.title),h('section',null,h('h4',null,'Official rule'),Note('Official rule text and effective version have not been imported. This page is not the rulebook of record.')),h('section',null,h('h4',null,'Explanation · approved design guidance'),h('p',null,topic.summary)),h('section',null,h('h4',null,'Worked example'),h('p',null,topic.example),topic.id==='contracts'?facts([['Sample slot',example.slot],['Annual rookie salary',Money({value:example.salary})],['Three-year total',Money({value:example.tcv})]]):null),h('section',null,h('h4',null,'Earlier versions and proposals'),Note('Not verified; no official rule changes are invented.'))),h('aside',{class:'ut-context','aria-label':'Rule record'},h('h3',null,'Rule record'),facts([['Official source','Not imported'],['Effective version','Not verified']]),h('h3',null,'Related workspace'),link('Open related area',topic.route)));
 }
 function draw(){heading.textContent=tab;panel.replaceChildren(heading,subnav(helpTabs,tab,v=>{tab=v;redraw();},'Help sections'));
 if(tab==='Rulebook')panel.append(rule());
 else if(tab==='Proposals and changes')panel.append(h('div',{class:'ut-split'},h('section',null,h('h3',null,'Open proposals'),Note('No verified proposal list is connected.')),h('section',null,h('h3',null,'Decided changes'),Note('Read-only record pending source import. No voting or rule editing in this build.'))));
 else if(tab==='Where did everything go?')panel.append(DataTable({caption:'Old tools and new destinations',rows:mappings.map(([old,dest,route])=>({old,dest,route})),columns:[{key:'old',label:'Old tool',id0:true},{key:'dest',label:'New home',render:r=>link(r.dest,r.route)}]}),h('h3',null,'Getting started'),Note('Use Alerts for required actions, Search to find pages, and the account menu to change your simulated franchise.'),Button({label:'Report an issue',onClick:e=>ctx.actions.reportIssue(e.currentTarget)}));
 else panel.append(facts([['Alerts','Required actions; optional updates do not count.'],['All-Play','Weekly comparison with every other franchise.'],['Withheld','Private information not provided in the requested view.'],['Not confirmed','An outcome is uncertain; check status before trying again.'],['Simulated','A rehearsal, not live league data.']]));
 }
 draw();
 return h('div',{class:'pg research-page ut-page'},PageTitle('Rules & Help','Design guidance · Sample'),panel);
}});
function auditTable(rows,caption){return rows.length?DataTable({caption,rows,columns:[{key:'time',label:'Time',render:r=>dateTimeLabel(r.time)},{key:'actor',label:'Actor (simulated)',render:r=>team(r.actor)},{key:'target',label:'Franchise',render:r=>team(r.target)},{key:'action',label:'Access or action',id0:true},{key:'reason',label:'Reason'}]}):Note('No sample access records for this view.');}
/** What this browser keeps and what the site never shows, in plain words. */
const leaguePrivacy=()=>h('div',{class:'pg research-page ut-page'},PageHead({title:'Privacy and data',right:link('Back to Settings','settings')}),h('div',{class:'ut-rule'},
 h('section',null,h('h2',null,'Kept in this browser'),h('p',null,'Your appearance choices, watchlist, Home layout and saved reports stay in this browser. '+(savedAccount()?'Clearing the browser removes them from it.':'Clearing the browser removes them, and they don’t follow you to another device.'))),
 savedAccount()?h('section',null,h('h2',null,'Saved to your account'),h('p',null,'When you choose it in Settings, your plans, scenarios, watchlist, columns and settings are also saved to your account, so they’re there on your other devices. No page here shows them to anyone else. In Settings you can delete any of them, delete them all, or save them as a file.')):null,
 h('section',null,h('h2',null,'Not shown to anyone'),h('p',null,'Pending and losing blind bids, trade notes and private messages aren’t on this site. Only moves MFL has already recorded are listed.')),
 h('section',null,h('h2',null,'Viewing another team'),h('p',null,'Choosing another team only changes which team the pages are about. It isn’t a sign-in and it can’t change anything in the league.')),
 h('section',null,h('h2',null,'Reports'),h('p',null,'Report an issue saves your note in this browser. Nothing is sent until you copy or export it yourself.')),
 h('p',null,link('About this data','build'))));
export const privacyScreen=defineScreen({id:'settings-privacy',title:'Privacy and data',destination:null,tier: 'simulated',render:({franchise})=>LOCAL_STANDINGS?leaguePrivacy():h('div',{class:'pg research-page ut-page'},PageTitle('Privacy and data',franchise.name+' · Sample'),link('Back to Settings','settings'),h('div',{class:'ut-split ut-privacy-layout'},h('section',{class:'ut-privacy-main'},h('h2',null,'Privacy protections'),DataTable({caption:'Privacy protections and evidence',rows:['Permission-aware search','Private bid protection','Private notes and watchlists','Read-only commissioner viewing','Access history','Session recovery'].map(name=>({name,status:'Designed · not verified'})),columns:[{key:'name',label:'Protection',id0:true},{key:'status',label:'Evidence'}]}),h('h2',null,'Access history'),Note('Only this selected sample franchise’s entries are listed. Records are in-memory rehearsal events, not a secure or persistent audit log.'),auditTable(ownerAccessHistory(franchise.id),'My sample access history')),h('aside',{class:'ut-context'},h('h2',null,'On this device'),Note('Preferences and reports are kept in this browser. UI event capture excludes typed values. The simulation does not authenticate owners or prove server-side privacy.'),link('About this build','build'))))});
const cmViews=new Map();
export const commissionerScreen=defineScreen({id:'commissioner',title:'Commissioner rehearsal',destination:null,tier: 'simulated',render:ctx=>{
 if(LOCAL_STANDINGS)return h('div',{class:'pg research-page ut-page'},PageHead({title:'Commissioner tools'}),Note('Commissioner tools aren’t on this site yet. Keep using the current site for them.'),h('p',null,link('Go to Home','home')));
 const actor=ctx.franchise.id;
 const heading=h('h2',{id:'cm-heading',tabindex:'-1'}),panel=h('section',{class:'fo-panel','aria-labelledby':'cm-heading'}),rail=h('nav',{class:'ut-rail','aria-label':'Commissioner sections'});
 let section=cmViews.get(actor)||'Overview',view=null,msg='';
 function choose(v){section=v;cmViews.set(actor,v);view=null;draw();heading.focus();}
 function start(){if(startCommissioner(actor))ctx.actions.refresh();}
 function end(){stopCommissioner();cmViews.delete(actor);ctx.actions.refresh();location.hash='#/home';}
 function viewDialog(opener){
  const target=h('select',{id:'cm-target',class:'field'},SIM_FRANCHISES.filter(f=>f.id!==actor).map(f=>h('option',{value:f.id},f.name)));
  const why=h('select',{id:'cm-reason',class:'field','data-no-record':''},h('option',{value:''},'Choose a reason'),ACCESS_REASONS.map(v=>h('option',{value:v},v)));
  const error=h('p',{role:'status',class:'muted'});
  openDialog({title:'View another sample franchise',returnFocus:opener,body:[h('label',{for:'cm-target'},'Franchise'),target,h('label',{for:'cm-reason'},'Reason required'),why,Note('This opens an isolated read-only summary, not the franchise’s actual session.'),error],actions:[{label:'Cancel'},{label:'Record reason and view',variant:'pri',keepOpen:true,onClick:api=>{const r=openFranchiseSample(actor,target.value,why.value);if(!r){error.textContent='Choose a reason before viewing.';return;}view=r;api.close();draw();heading.focus();}}]});
 }
 function preview(){return [h('div',{class:'ut-viewbanner'},h('strong',null,'Viewing as '+view.franchise.name),' · Read only · Sample reason recorded',Button({label:'End franchise view',onClick:()=>{view=null;draw();heading.focus();}})),h('h3',null,'Public summary'),facts([['Franchise',team(view.franchise.id)],['Viewing reason',view.entry.reason],['Cap and roster figures','Not verified']]),h('h3',null,'Private to this owner'),DataTable({caption:'Withheld private fields',rows:view.protected,columns:[{key:'label',label:'Field',id0:true},{key:'status',label:'Visibility'}]}),Note('No protected records were loaded into this summary. Real server enforcement has not been tested.')];}
 function overview(){const items=commissionerItems(actor);return [h('div',{class:'lg-summary ut-cm-summary'},h('div',null,h('small',{class:'muted'},'Commissioner queue'),h('strong',null,items.length)),h('div',null,h('small',{class:'muted'},'Authority'),h('strong',null,'Not verified')),h('div',null,h('small',{class:'muted'},'Live systems'),h('strong',null,'Disconnected'))),h('h3',null,'Needs commissioner attention'),items.length?h('ul',{class:'ulist ut-cm-queue'},items.map(p=>h('li',null,h('span',null,h('strong',null,p.title),h('small',{class:'muted'},p.section+' · Sample')),Button({label:'Open '+p.section,onClick:()=>choose(p.section)})))):Note('No sample items remain.'),Note('Commissioner items are separate from owner Alerts. Each item is counted once in its owning section.'),h('div',{class:'ut-cm-context'},h('section',null,h('h3',null,'Coming up'),Note('No verified commissioner calendar is connected.'),link('Open Calendar','calendar')),h('section',null,h('h3',null,'Awaiting league data'),Note('Live health and exception status are not verified.'),Button({label:'Review system health',onClick:()=>choose('System health')}))),h('h3',null,'Where everything lives'),DataTable({caption:'Commissioner workspace map',rows:COMMISSIONER_SECTIONS.map(([label,tools])=>({label,tools})),columns:[{key:'label',label:'Section',id0:true},{key:'tools',label:'Existing tool destination'}]})];}
 function compliance(){const item=commissionerItems(actor).find(p=>p.id==='sample-nomination');return [h('h3',null,'Missed nominations'),item?[Note('Sample missed nomination · The Long Haulers. No real fine amount is verified.'),Button({label:'Review sample excuse',onClick:e=>{
  const reason=h('select',{id:'cm-excuse-reason',class:'field','data-no-record':''},h('option',{value:''},'Choose a reason'),h('option',{value:'Sample commissioner review'},'Sample commissioner review'));
  const error=h('p',{role:'status',class:'muted'});
  openDialog({title:'Confirm sample excuse',returnFocus:e.currentTarget,body:[Note('No actual fine or compliance record will change.'),h('label',{for:'cm-excuse-reason'},'Reason required'),reason,error],actions:[{label:'Cancel'},{label:'Confirm rehearsal excuse',variant:'pri',keepOpen:true,onClick:api=>{if(!excuseSample(actor,reason.value)){error.textContent='Choose a reason.';return;}api.close();ctx.actions.refresh();}}]});
 }})]:Note('No remaining sample nomination item.'),h('h3',null,'Proposals and decisions'),link('Rules & Help','rules-help')];}
 function page(){
  switch(section){
   case 'Overview':return overview();
   case 'League administration':return [h('h3',null,'League administration'),facts([['MFL Settings','Disconnected'],['Update League Calendar','Not configured'],['Franchise access','Not verified']]),link('Calendar','calendar')];
   case 'Transactions and repairs':return [h('h3',null,'Unconfirmed transactions'),Note('Sample contract transaction · Not confirmed. Check authoritative status before repair or resubmission.'),Button({label:'Check live transaction',disabled:true}),h('h3',null,'Contract corrections and trade exceptions'),Note('No routine owner approvals. Exception classification and server enforcement pending.'),Button({label:'Apply correction',disabled:true})];
   case 'Seasonal events':return [h('div',{class:'lg-explain'},h('section',{class:'ut-live'},h('h3',null,'Live draft console'),Note('Live · not connected. No automatic picks or writes.'),Button({label:'Open live console',disabled:true})),h('section',{class:'ut-rehearsal'},h('h3',null,'Rehearsal draft console'),Note('Rehearsal · no live results, no posts.'),link('Open Rookie Draft rehearsal','rookie-draft'))),h('h3',null,'Auctions workspace'),link('Auctions › Prepare','auctions'),Note('Monitoring and compliance belong here. Franchise research remains in Auctions › Prepare.')];
   case 'Rules and compliance':return compliance();
   case 'Communications':return [h('h3',null,'Announcements and Discord'),Note('Preview only. Discord routing, permissions and delivery not verified. Rehearsals never post.'),Button({label:'Preview post confirmation',onClick:e=>openDialog({title:'Rehearsal post confirmation',returnFocus:e.currentTarget,body:Note('Sample announcement only. No destination is connected. Nothing will be posted.'),actions:[{label:'Cancel'},{label:'Post to Discord',disabled:true}]})})];
   case 'System health':return [h('h3',null,'Data and safeguards'),DataTable({caption:'System health · not connected',rows:['MFL reads','Transaction worker','D1','Discord routing','Kill switches','Identity verification'].map(name=>({name,status:'Not verified'})),columns:[{key:'name',label:'Service or safeguard',id0:true},{key:'status',label:'State'}]})];
   case 'Audit history':return [Note('Only this simulated commissioner’s tab-local rehearsal records are shown. Not a verified audit trail.'),auditTable(commissionerHistory(actor),'Sample commissioner audit history')];
   default:return [];
  }
 }
 function draw(){heading.textContent=view?'Franchise view':section;rail.replaceChildren(...COMMISSIONER_SECTIONS.map(([v])=>h('button',{type:'button',class:'ubtn','aria-current':v===section&&!view?'page':null,on:{click:()=>choose(v)}},v,commissionerItems(actor).some(p=>p.section===v)?h('small',{class:'muted'},' · 1'):null)));panel.replaceChildren(heading,h('p',{role:'status'},msg));append(panel,view?preview():page());}
 if(!commissionerActive(actor))return h('div',{class:'pg research-page ut-page'},PageTitle('Commissioner rehearsal','Authority not verified'),Note('Only isolated sample workflows are available. Entering does not sign in, grant commissioner access or connect to MFL.'),Button({label:'Start commissioner rehearsal',variant:'pri',onClick:start}),h('p',null,link('Back to Home','home')));
 draw();return h('div',{class:'pg research-page ut-page'},PageTitle('Commissioner workspace','Rehearsal only'),h('div',{class:'ut-cmbanner'},h('strong',null,'Simulated commissioner · no verified authority'),h('span',null,'Account: ',team(actor)),Button({label:'View sample franchise',onClick:e=>viewDialog(e.currentTarget)}),Button({label:'Back to my franchise',onClick:end})),h('div',{class:'ut-split ut-cm-layout'},rail,panel));
}});
