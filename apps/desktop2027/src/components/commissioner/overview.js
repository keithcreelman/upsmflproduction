// The workspace's first page (commissioner boards f11 and f12): what needs the commissioner, what is only good to know, what is coming, and where every tool is.
// A thing that needs doing is counted once, in the section that owns it, and linked from here. Good-to-know lines are never counted.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {StackTable} from '../draft/bits.js';
import {sectionHref} from '../kit/kit.js';
import {outside} from '../rules/help_more.js';
import {LEAGUE_LINKS} from '../../data/league_links.js';
import {RULEBOOK} from '../../data/rulebook.js';
import {phaseOf,homeNow} from '../home/phase.js';
import {stripOf} from '../home/season_view.js';
import {upcoming} from '../home/home_more.js';
import {plural,snapshotDateLabel} from '../../format/index.js';
import {etClock} from '../../live/when.js';
import {ANSWERS,answersConnected} from './answers.js';
import {SECTIONS,contractFindings,commissionerMoves,notSeen} from './model.js';
import {TOOLS,STANDS,HOLDS,LATER} from './tools.js';
import {H,mark} from './parts.js';
const AREA='commissioner',to=(text,href)=>h('a',{class:'cm-go',href},text,' ',icon('arrow-right')),EVENTS=['draft','era','faa'];
const stat=(label,value,note)=>h('div',null,h('dt',null,label),h('dd',null,h('b',null,value),h('small',null,note)));
/** Good to know and nothing to do: {when, title, note, link}. */
export function information(s){
 const out=[],moves=commissionerMoves(s),retired=contractFindings(s).retired;
 out.push({when:snapshotDateLabel(RULEBOOK.textDate),title:'Rulebook '+RULEBOOK.version+' is what owners read',note:'In Rules & Help',link:to('Rules & Help',sectionHref('rules-help','Rulebook'))});
 if(moves?.length)out.push({when:etClock(moves[0].at*1000,0),title:'Your latest entry on MFL',note:plural(moves.length,'entry','entries')+' by the commissioner this season',link:to('Audit history',sectionHref(AREA,'Audit history'))});
 if(retired?.length)out.push({when:'Injury list',title:plural(retired.length,'player')+' on a roster listed as retired',note:'Confirm a retirement before you act on it',link:to('Transactions and repairs',sectionHref(AREA,'Transactions and repairs'))});
 return out;
}
export function Overview(s,items,answers,TeamView){
 const phase=phaseOf(s,homeNow(s)),strip=stripOf(s,phase),blind=notSeen(answers),live=EVENTS.includes(phase.id),dates=s.calendar?upcoming(s.calendar,5):null,row=(when,title,note,link)=>h('li',null,h('span',{class:'cm-when'},when),h('div',null,h('b',null,title),note?h('small',null,note):null),link);
 return [h('dl',{class:'cm-stats'},stat('League phase',strip.title,strip.line??'From the league calendar and MFL’s schedule'),stat('Commissioner · needs action',items.length?String(items.length):blind.length?'Partly checked':'None',blind.length?plural(blind.length,'list')+' couldn’t be checked':'Every list was checked'),
   stat('Seasonal consoles',live?strip.title:'None live',live?'Under way now':'They open for the Rookie Draft and each auction'),stat('System health',answersConnected()?'See the list':'Not verified',answersConnected()?'Jobs and switches':'This site can’t read the league server’s health yet')),
  h('div',{class:'cm-key'},h('p',null,h('span',{class:'cm-key-a'},'Alerts'),'Your franchise’s own required actions, as for every owner. Updates sit below them and are never counted.'),h('p',null,h('span',{class:'cm-key-c'},'Commissioner'),'League administration that needs you. Only a verified commissioner sees it.'),h('p',{class:'muted'},'Two separate counts, never added together. Each thing is counted once, in the section where it lives.')),
  H('Needs action',null,'counted once each'),items.length?h('ul',{class:'cm-lines'},items.map(i=>row(mark('wait','To handle'),i.title,i.note,to(i.section,sectionHref(AREA,i.section))))):h('p',null,'Nothing found that needs you. This covers rosters, cap room, contracts and league dates.'),
  blind.length?h('div',{class:'cm-blind'},h('b',null,'Not checked here'),h('p',null,'This list can’t include these yet: '+blind.map(b=>ANSWERS[b.name].what+(b.part?' (only part was read)':'')).join(', ')+'.')):null,
  H('For information',null,'not counted, nothing to do'),h('ul',{class:'cm-lines'},information(s).map(i=>row(i.when,i.title,i.note,i.link))),h('p',{class:'muted cap'},'During an auction, a missed nomination is counted in Rules and compliance. The auction pages link to it and don’t count it again.'),
  H('Coming up',null,'from the one league calendar'),dates?h('ul',{class:'cm-lines'},dates.rows.map(d=>row(d.when,d.name,d.text+(d.expected?'. Expected by league rule':''),to('League calendar','#/calendar'))),dates.unset.length?row(mark('off','Not set'),dates.unset.join(', '),'Owners see that no date is set, never a guess.',to('Set a date',sectionHref(AREA,'League administration'))):null):h('p',null,'The league calendar isn’t available.'),
  h('div',{class:'cm-cols'},h('section',null,H('Awaiting a league vote'),h('p',null,'The Rookie Draft clock and automatic queue picks.'),h('p',null,'Late lineup review. It’s off.'),h('p',{class:'muted cap'},'Neither is a rule. Proposals are read in Rules & Help.')),
   h('section',null,H('Seasonal consoles'),h('p',null,h('a',{class:'ulink',href:sectionHref(AREA,'Seasonal events')},'Rookie Draft console and Auctions workspace')),h('p',{class:'muted cap'},'Each also opens from its own page.')),
   h('section',null,H('Shortcuts'),h('p',null,'The Commissioner link beside a page’s title opens the tools for that page.'),h('p',null,'On another team’s pages, Commissioner actions is in the band at the top.'))),
  H('Look at a team'),TeamView(s),
  H('Where everything lives','cm-map','eight sections, every tool you have today'),StackTable({caption:'Commissioner tools and where each one is',tableClass:'ut-table cm-map',rows:SECTIONS.map((section,i)=>({section,n:i+1})),columns:[{key:'section',label:'Section',id0:true,render:r=>[h('span',null,r.n+' · '),h('a',{class:'ulink',href:sectionHref(AREA,r.section)},r.section)]},{key:'holds',label:'What it holds',render:r=>HOLDS[r.section].holds},
   {key:'tools',label:'Tools you have today',render:r=>{const t=TOOLS.filter(x=>x.section===r.section);return t.length?h('ul',{role:'list',class:'cm-map-tools'},t.map(x=>h('li',null,h('span',null,x.tool),h('small',null,STANDS[x.state])))):'This page';}},{key:'rule',label:'Rule',render:r=>HOLDS[r.section].rule??h('span',{class:'muted'},'None')}]}),
  h('p',{class:'muted cap'},'Tools on the current site open from ',outside(LEAGUE_LINKS.site),'. Switching to MFL’s commissioner sign-in also stays there.'),
  H('Steps with no screen today',null,'done by hand; each gets a screen later'),StackTable({caption:'Steps with no screen today',tableClass:'ut-table',rows:LATER,columns:[{key:'step',label:'Step',id0:true},{key:'section',label:'Section',render:r=>h('a',{class:'ulink',href:sectionHref(AREA,r.section)},r.section)},{key:'state',label:'Screen',render:()=>mark('off','Later')}]})];
}
