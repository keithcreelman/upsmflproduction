// The league rules' own words: the card on a topic's page, every rule by section, one rule in full, and the page each rule is used on.
// The words come from src/data/official_rules.js, which copies them. Nothing here writes, joins or settles a rule.
import {h} from '../../lib/dom.js';
import {sectionHref} from '../kit/kit.js';
import {Mark,Ruled} from '../league/parts.js';
import {OFFICIAL} from '../../data/official_rules.js';
import {RULEBOOK} from '../../data/rulebook.js';
import {snapshotDateLabel,plural} from '../../format/index.js';

const AREA='rules-help',BY_ID=new Map(OFFICIAL.rules.map(r=>[r.at,r]));
export const rulesHref='#/'+AREA+'/all-rules',changesHref='#/'+AREA+'/recent-changes';
export const ruleHref=at=>rulesHref+'/'+at;
export const ruleAt=at=>BY_ID.get(at)??null;
export const citedBy=topic=>(OFFICIAL.cited[topic]??[]).map(at=>BY_ID.get(at));
const sectionName=r=>OFFICIAL.sections.find(s=>s.number===r.section).name;
const numberOf=number=>number==='A'?'Appendix':'Section '+number;
export const sectionLabel=r=>numberOf(r.section)+' · '+sectionName(r);
/** "Changed May 8, 2026", or that the rulebook doesn't say. A date is never worked out from anything else. */
export const changedLabel=r=>r.changed?'Changed '+snapshotDateLabel(r.changed):'Date not recorded';

const fo=(view,slug)=>[['Front Office','Decisions & Cap Plan',...(view?[view]:[])].join(' › '),sectionHref('front-office','Decisions & Cap Plan')+(slug?'/'+slug:'')],at=(area,name,slug)=>[area+' › '+name,sectionHref(slug,name)];
/** The pages a rule can be used on: [what it's called, its address]. */
export const PLACES=Object.freeze({
 lineup:at('Game Day','My Matchup','game-day'),playoffs:at('Game Day','Playoffs','game-day'),
 roster:at('Front Office','Roster','front-office'),cap:at('Front Office','Decisions & Cap Plan','front-office'),adjustments:at('Front Office','Adjustments & Penalties','front-office'),
 actions:fo(),tags:fo('Tag','tags'),extend:fo('Extension','extend'),restructure:fo('Restructure','restructure'),options:fo('Rookie option','rookie-options'),
 agents:at('Market','Free agents','market'),bids:at('Market','My bids','market'),trades:at('Market','Trade war room','market'),waivers:at('Market','Results','market'),
 prepare:at('Auctions','Prepare','auctions'),room:at('Auctions','Room','auctions'),won:at('Auctions','My results','auctions'),
 picks:at('Rookie Draft','My picks','rookie-draft'),allPicks:at('Rookie Draft','All picks','rookie-draft'),draftRoom:at('Rookie Draft','Draft Room','rookie-draft'),
 standings:at('League','Standings','league'),scores:at('League','Scores & Schedule','league'),calendar:['Calendar','#/calendar'],scoring:at('Statistics','Methods','statistics'),proposals:at('Rules & Help','Proposals and changes',AREA),careers:['League › Owner careers',sectionHref('league','History')+'/owner-careers'],
});
const used=(place,...rules)=>rules.map(r=>[r,place]);
/** Rule -> the page an owner uses it on. A rule no page uses is in NO_PAGE, so a new rule can't be missed. */
export const RULE_USED=Object.freeze(Object.fromEntries([
 ...used('picks','s1-a1'),...used('draftRoom','s2-t1-8'),...used('allPicks','s2-t1-10'),
 ...used('prepare','s1-a2','s1-a3','s1-d4','s2-t5-7','s6-f1','s6-f2'),...used('room','s2-t1-1'),...used('won','s2-t1-2','s2-t1-3'),
 ...used('bids','s1-a4','s2-t1-5'),...used('waivers','s2-t1-4'),...used('agents','s1-a5','s2-t1-6'),
 ...used('trades','s1-a6','s1-d3','s2-t1-7','s2-t5-4','s6-e1','s6-e2','s6-e3','s6-e4'),
 ...used('roster','s1-b1','s1-c1','s7-g4'),...used('lineup','s1-b4','s2-t6-1','s7-g3'),
 ...used('actions','s1-b2','s1-b3','s1-c2','s1-c3','s1-d1','s1-d2','s1-d5','s1-d6','s2-t2-1','s2-t2-2','s2-t2-3','s2-t2-4','s2-t3-1','s2-t3-2','s2-t5-1','s2-t5-2','s2-t5-3','s2-t5-5','s2-t5-6','s6-b1','s6-b3','s6-c1','s6-c2','s6-c3','s6-c4','s6-c5'),
 ...used('extend','s1-c4','s2-t3-3'),...used('restructure','s1-c5','s2-t3-4'),...used('options','s1-c6','s2-t3-7'),...used('tags','s1-c8','s2-t3-5','s2-t3-6'),
 ...used('cap','s1-c7','s2-t3-8','s6-a1','s6-a2'),...used('adjustments','s2-t4-1','s2-t4-2','s2-t4-3','s2-t4-3a','s2-t4-4','s2-t4-5'),
 ...used('standings','s3-5-f-1-1-division-winners','s3-5-f-1-2-wild-cards','s3-5-f-1-3-seeds-3-6','s3-5-f-1-4-seeds-1-2-and-byes'),...used('playoffs','s3-5-f-1-5-ties-in-playoff-games'),
 ...used('scores','s7-g6'),...used('proposals','s7-g1','s7-g2','sa-bot-grounding-clar-vote-change-grace-window-after-auto-close-hall-bot-rule'),...used('careers','s3-5-d-2-mid-season-mid-auction-takeover-ownership-rule'),
]));
export const NO_PAGE=Object.freeze(['s1-a7','s1-a7b','s2-t1-9','s7-g5']);   // a dispersal draft, a new owner, a team without one
/** Topic -> the page it's used on. */
export const TOPIC_USED=Object.freeze({lineups:'lineup','salary-cap':'cap',taxi:'actions',acquiring:'agents',cutting:'actions',trades:'trades','extending-restructuring':'actions',tags:'tags',contracts:'roster',deadlines:'calendar',standings:'standings',scoring:'scoring','dues-fines-payouts':'adjustments'});
export const usedLink=place=>{const [name,href]=PLACES[place];return h('a',{class:'ulink',href},name);};

/** The rule's name in front of its colon stands out, as on the approved page. The words are the same. */
const lead=t=>{const at=t.indexOf(':');return at>0&&at<60&&at<t.length-1?[h('b',null,t.slice(0,at+1)),t.slice(at+1)]:t;};
/** A rule's lines as lists inside lists, and its tables as tables. */
export function RuleLines(lines,caption){
 const out=[];let stack=[],table=null;
 for(const l of lines){
  if(l.cells){if(!table||l.head){table={head:l.head?l.cells:null,rows:[]};out.push(table);}if(!l.head)table.rows.push({cells:l.cells});stack=[];continue;}
  table=null;const depth=l.depth?Math.min(l.depth,stack.length):0;stack=stack.slice(0,depth+1);   // a line never sits deeper than one step under the line above it
  if(stack.length<=depth){const ul=h('ul',{class:'ut-lines'});if(depth)stack[depth-1].lastElementChild.append(ul);else out.push(ul);stack.push(ul);}
  stack[depth].append(h('li',null,lead(l.text)));
 }
 return out.map((x,i)=>x.rows?Ruled({caption:caption+', table '+(i+1),className:'ru-table',head:x.head,rows:x.rows}):x);
}
const cardHead=(r,right)=>h('div',{class:'ru-h'},Mark('rule'),h('h3',null,r.id+' · '+r.title),h('span',{class:'muted'},sectionLabel(r)),h('span',{class:'muted'},changedLabel(r)),right);
const leftOut=r=>r.left?h('p',{class:'muted cap'},plural(r.left,'line')+' of this rule '+(r.left===1?'isn’t':'aren’t')+' shown: notes for whoever keeps the rulebook, or wording a later ruling changed.'):null;
const NOT_COPIED='This rule’s wording isn’t on this page yet. Ask the commissioner if you need it.';
/** The green-edged card on a topic's page: a few of the rule's own lines, and where the rest is. */
export function Excerpt(topic){
 const e=OFFICIAL.excerpts[topic];
 if(!e)return h('section',{class:'ru-card is-rule'},h('div',{class:'ru-h'},Mark('none'),h('h3',null,'No numbered rule')),h('p',null,'The rulebook cites no numbered rule for this topic. What follows is guidance.'));
 const r=BY_ID.get(e.rule);
 return h('section',{class:'ru-card is-rule'},cardHead(r,h('span',{class:'ru-more'},'Excerpt · ',h('a',{class:'ulink',href:ruleHref(r.at)},'Full rule text',h('span',{'aria-hidden':'true'},' ›')))),e.lines.map(i=>h('p',null,lead(r.lines[i].text))));
}
const topicsFor=r=>RULEBOOK.topics.filter(t=>OFFICIAL.cited[t.id]?.includes(r.at));
const placeOf=r=>RULE_USED[r.at]?usedLink(RULE_USED[r.at]):h('span',{class:'muted'},'No page here uses it');
export const RulePage=(r,heading,topicHref,sentence)=>h('article',{class:'ut-rule ru-page'},
 h('p',{class:'ru-crumb'},h('a',{class:'ulink',href:rulesHref},'All rules'),' › ',h('b',null,sectionLabel(r))),(heading.textContent=r.id+' · '+r.title,heading),
 h('section',{class:'ru-card is-rule'},h('div',{class:'ru-h'},Mark('rule'),h('span',{class:'muted'},changedLabel(r)),r.retired?Mark('earlier','Retired'):null),r.lines?.length?[RuleLines(r.lines,r.title),leftOut(r)]:h('p',null,r.why??NOT_COPIED)),
 h('dl',{class:'lg-facts'},h('div',null,h('dt',null,'Where it’s used'),h('dd',null,placeOf(r))),
  topicsFor(r).length?h('div',null,h('dt',null,'Explained in'),h('dd',null,topicsFor(r).map((t,i)=>[i?', ':'',h('a',{class:'ulink',href:topicHref(t.id)},sentence(t.title))]))):null));
/** Every rule listed, by section, with its recorded date and the page it's used on. */
export const AllRules=heading=>(heading.textContent='All rules by section',h('article',{class:'ut-rule ru-page'},heading,
 h('p',{class:'ut-summary'},plural(OFFICIAL.rules.length,'rule')+'. Pick one to read it. The same letter and number can appear in two sections.'),
 OFFICIAL.sections.map(s=>{const own=OFFICIAL.rules.filter(r=>r.section===s.number),groups=[...new Set(own.map(r=>r.group))];
  return h('section',null,h('h3',null,numberOf(s.number)+' · '+s.name),Ruled({caption:'Rules in '+(s.number==='A'?'the appendix':'section '+s.number),className:'ru-list',head:['Rule','Last changed','Used on'],rows:groups.flatMap(g=>[{group:g},...own.filter(r=>r.group===g).map(r=>({cells:[{head:true,node:[h('a',{class:'ulink',href:ruleHref(r.at)},r.id+' · '+r.title),r.retired?[' ',Mark('earlier','Retired')]:null]},r.changed?snapshotDateLabel(r.changed):h('span',{class:'muted'},'Date not recorded'),placeOf(r)]}))])}));})));
/** Rules holding every word typed, with the line that matched. */
export function searchOfficial(query){
 const terms=query.toLowerCase().split(/\s+/).filter(Boolean);if(!terms.length)return [];
 const has=t=>terms.every(w=>t.toLowerCase().includes(w));
 return OFFICIAL.rules.flatMap(rule=>{const title=has(rule.id+' '+rule.title),line=(rule.lines??[]).map(l=>l.text??l.cells.join(' · ')).find(has)??null;return title||line?[{rule,line,title}]:[];}).sort((a,b)=>Number(b.title)-Number(a.title));
}
