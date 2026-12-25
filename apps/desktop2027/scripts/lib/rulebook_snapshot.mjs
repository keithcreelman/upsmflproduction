// Turns the league's generated rules file (site/m/data/rules.json, made from docs/league_context_v1.md) into src/data/rulebook.js.
//
//   node scripts/lib/rulebook_snapshot.mjs            write src/data/rulebook.js
//   node scripts/lib/rulebook_snapshot.mjs --check    exit 1 if the committed file is out of date
//
// Rule text is copied word for word; only British spellings become American ones. A line that can't be shown as it stands is left out and counted, so the page
// can say so. The one exception is REWORDED: a few lines say what a later ruling says, or take their date from the league calendar. Those are counted too.
// LEAVE_OUT names each one and why; a line that is listed but no longer in the rules file stops the build, so the list
// can't go stale without someone noticing.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const LEAVE_OUT=Object.freeze([
 // newer: a later ruling, or the official rule itself, says something else. draft: working notes about the rules document. date: the league calendar has the date.
 ['acquiring','today','The Expired Rookie Auction is smaller','wording'],
 ['acquiring','gotchas','Round 6 must be an IDP','newer'],
 ['acquiring','gotchas','Waiver bid groups are not','newer'],
 ['contracts','examples','Rounds 3-5 = $2K. Round 6 (IDP only)','newer'],
 ['contracts','table','MYM','newer'],
 ['contracts','era_notes','The full contract-type list was written','draft'],
 ['cutting','era_notes','The loaded-contract settlement dates to 2013','draft'],
 ['deadlines','timeline','Six rounds, 12 picks, live in Discord','newer'],
 ['deadlines','table','Round 6 must be an IDP','newer'],
 // A trade that leaves a team over the cap is shown and may be accepted (September 28, 2026).
 ['trades','today','The salary cap is a hard stop','newer'],
 // A call-up is used by a scoring week, not an activation. The league does refuse a late or fourth restructure, and a restructure sheds no guaranteed money.
 ['cutting','gotchas','A taxi player stays cap-free to cut through 3','newer'],
 ['extending-restructuring','gotchas','Nothing in the software blocks an out-of-window','newer'],
 ['extending-restructuring','today','A restructure shuffles money around','newer'],
 ['deadlines','timeline','Up to 3 contracts per season','newer'],
 ['deadlines','numbers','Trade deadline','date'],
 ['deadlines','timeline','MFL stops accepting trades at','date'],
 ['deadlines','table','Trade deadline','date'],
]);
/** Lines that say something other than the rules file: [topic, block, start of the line, the words there, the words shown, why]. Only plain-language guidance is here, never a rule's own words.
 *  ruling: a later ruling, or the official rule itself, says it differently. date: {name} is a date of the league calendar (src/components/standings/calendar_verified.js), so a day is never kept here. */
export const REWORDED=Object.freeze([
 // Trades: September 25 and 28, 2026. A trade over the cap isn't refused: the team accepts the exact amount while the cap applies.
 ['trades','today','Trades go through immediately','Both teams need to be compliant straight away, or inside 24 hours.','Contract limits: both teams must fit right away or within 24 hours. Roster count: the page warns you, but it doesn\'t stop the trade. Salary cap: during the season, a team over the cap accepts its exact overage. After the season the cap is off.','ruling'],
 ['salary-cap','today','The $300K ceiling is enforced by MFL','is simply rejected.','is simply rejected. A trade is different: a team over the cap accepts its exact overage.','ruling'],
 // The cap ends with the season (April 28, 2026). Whether the limits return when the auction starts or when it ends isn't settled (December 24, 2026), so the page says that.
 ['salary-cap','today','It\'s also only switched on','It\'s also only switched on from FA Auction start to the end of the season.','It also switches off when the season ends.','ruling'],
 ['salary-cap','today','It\'s also only switched on',' You just have to be legal the second the auction opens.',' The league hasn\'t settled whether the limits return when the Free Agent Auction starts or when it ends. Plan to be legal when it starts.','ruling'],
 ['salary-cap','today','Before the FA Auction there are no limits',' Compliance starts when the auction opens.','','ruling'],
 ['salary-cap','gotchas','The ceiling is genuinely off',' Being $1 over at auction start is not.','','ruling'],
 ['deadlines','timeline','The cap ceiling switches off','switches off until next year\'s auction.','switches off.','ruling'],
 // Section F.1.1: MFL's sort is set to the league's own steps, so the steps are what an owner needs.
 ['standings','gotchas','Different tiebreakers exist','Who wins a division is settled by MFL\'s own standings sort.','Who wins a division is settled by record, then division record, head-to-head, points for and All-Play, then power rank and a coin flip.','ruling'],
 ['deadlines','numbers','Rookie Draft','Sun May 24','{rookieDraft}','date'],['deadlines','numbers','Contract deadline','Sun Sept 6','{contractDeadline}','date'],
 ['deadlines','table','Tag submissions','Thu May 21','{tagDeadline}','date'],['deadlines','table','Rookie extension','Thu May 21','{tagDeadline}','date'],['deadlines','table','Trading an expired rookie','Thu May 21','{tagDeadline}','date'],
 ['deadlines','table','$260K cap floor','by Sept 6','by {contractDeadline}','date'],
 ...['Multi-year auction contract','Standard extensions','Restructures','Taxi demotions','Roster max drops'].map(x=>['deadlines','table',x,'Sun Sept 6','{contractDeadline}','date']),
 ['deadlines','table','First-round rookie option','Sun Sept 6 of his final year','Contract deadline of his final year','date'],
 ['deadlines','table','Preseason MYM','Thu Sept 24, Week 3 kickoff','Week 3 kickoff · {mymDeadline}','date'],
 ['deadlines','timeline','Restructure window','through Sept 6','through {contractDeadline}','date'],['deadlines','timeline','NFL Draft','Thu April 23','April','date'],
 ['deadlines','timeline','Tag + rookie extension deadline','Thu May 21','{tagDeadline}','date'],['deadlines','timeline','Expired Rookie Auction opens','~Sat May 23','{expiredRookieAuction}','date'],['deadlines','timeline','Rookie Draft','Sun May 24','{rookieDraft}','date'],
 ['deadlines','timeline','FA Auction starts','Last weekend of July','{freeAgentAuction}','date'],['deadlines','timeline','Contract deadline','Sun Sept 6','{contractDeadline}','date'],
 // Week 1's Thursday is in the rules' own table of NFL seasons (docs/league_context_v1.md).
 ['deadlines','timeline','NFL Week 1','Thu Sept 10','Thu, Sep 9, 2027','date'],['deadlines','timeline','Preseason MYM deadline','Thu Sept 24','{mymDeadline}','date'],
 ['deadlines','timeline','Playoffs','bracket, Dec 17 to Dec 31.','bracket.','date'],
]);
/** Decisions a later ruling changed: [start of the title, what the page says in its place]. */
export const CHANGED_LATER=Object.freeze([['Trades: the salary cap is a hard stop','Trades and the salary cap: changed by a later ruling, September 28, 2026']]);
/** The year a topic's dates belong to, worked out from their weekdays ("Sun Sept 6"), or null when it gives none. The rules file writes no year. */
export function datesYear(topic,near){
 const found=[...JSON.stringify(topic).matchAll(/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* (\d{1,2})\b/g)];
 if(!found.length)return null;
 const fits=[near-1,near,near+1].filter(y=>found.every(([,day,month,d])=>new Date(month+' '+d+', '+y+' 12:00 UTC').toUTCString().startsWith(day)));
 if(fits.length!==1)throw new Error('Rulebook: the dates in '+topic.title+' don’t all fall in one year.');
 return fits[0];
}
/** Words that mean a line was written for whoever maintains the rules, or uses a term this league doesn't. */
export const NOT_FOR_THE_PAGE=/\bcanon|\blots?\b|\bD1\b|\bworker\b|\bendpoint\b|#\d{2,}|\.(?:js|md|py)\b|§|discord\.com|DISCORD_/i;
/** The one change made to rule text: American spelling. The words stay the same. */
const SPELLING=[[/\b(c)ancell(ed|ing)\b/gi,'$1ancel$2'],[/\b(d)efenc(e)\b/gi,'$1efens$2']];
export const american=text=>SPELLING.reduce((t,[from,to])=>t.replace(from,to),text);
const spelled=v=>typeof v==='string'?american(v):Array.isArray(v)?v.map(spelled):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,spelled(x)])):v;
const BLOCKS=['today','numbers','table','timeline','examples','gotchas','era_notes'];

const plain=html=>html.replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#x27;|&#39;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
/** Proposal text as headings, paragraphs and points. Line breaks inside a sentence are joined; the words don't change. */
export function proposalText(html){
 const out=[];
 for(const line of html.replace(/<\/?blockquote[^>]*>/g,'').split(/<br\s*\/?>/)){
  const text=plain(line);
  if(!text)continue;
  const last=out.at(-1);
  if(/^\s*<b>[^<]*<\/b>\s*$/.test(line))out.push(['h',text]);
  else if(/^- /.test(text))out.push(['li',text.slice(2)]);
  else if(last?.[0]==='p')last[1]+=' '+text;
  else out.push(['p',text]);
 }
 return out;
}
const cleanTitle=t=>t.replace(/\s*\([^()]*\)/g,'').replace(/^§F RULE 2 — /,'').replace(/ — STILL ACTIVE$/,'').trim();
/** What the league decided. The title says so for most changes; a vote count is only shown when the record has one. */
function outcome(entry){
 const m=/\s*\((PASSED|REJECTED|COMMISSIONER RULING)\)$/.exec(entry.title),word=m?.[1]??(entry.tally?entry.result:null);
 if(!word)return null;
 return {title:m?entry.title.slice(0,m.index):entry.title,result:word==='PASSED'?'Passed':word==='REJECTED'?'Rejected':'Commissioner ruling',vote:entry.tally?entry.tally.split('-').slice(0,2).join('–'):null};
}
export function buildRulebook(rules){
 const used=new Set(),said=new Set();
 const leave=(topic,block,text)=>{
  const at=LEAVE_OUT.findIndex(([t,b,start])=>t===topic&&b===block&&text.startsWith(start));
  if(at>=0)used.add(at);
  return at<0?null:LEAVE_OUT[at][3];
 };
 const topics=rules.topics.map(t=>{
  let out=0;
  const drop=(block,text)=>{const why=leave(t.key,block,text);if(why&&why!=='date'&&why!=='draft')out++;return Boolean(why);};
  let reworded=0;
  /** One line, row or event with its listed words changed. starts: what an entry may name it by. */
  const word=(block,item,...starts)=>{
   const mine=REWORDED.filter(([a,b,start])=>a===t.key&&b===block&&starts.some(s=>s?.startsWith(start)));let ruled=false;
   for(const w of mine){
    let hit=false;const swap=v=>typeof v==='string'?(v.includes(w[3])?(hit=true,v.replace(w[3],()=>w[4])):v):Array.isArray(v)?v.map(swap):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,swap(x)])):v;
    item=swap(item);if(hit){said.add(w);ruled||=w[5]==='ruling';}
   }
   if(ruled)reworded++;
   return item;
  };
  const lines=block=>(t[block]??[]).filter(x=>!drop(block,x)).map(x=>word(block,x,x));
  const topic={id:t.key,title:t.title,group:t.group,summary:t.one_liner,order:t.layout.filter(b=>BLOCKS.includes(b)&&(b==='table'?t.table:t[b]?.length)),
   today:lines('today'),numbers:(t.numbers??[]).filter(n=>!drop('numbers',n.label)).map(n=>word('numbers',[n.label,n.value],n.label)),
   table:t.table?{caption:t.table.caption,head:t.table.head,rows:t.table.rows.filter(r=>!drop('table',r[0])).map(r=>word('table',r,r[0]))}:null,
   timeline:(t.timeline??[]).map(e=>{const gone=drop('timeline',e.detail),date=leave(t.key,'timeline',e.detail)==='date';return word('timeline',{when:date?null:e.when,what:e.what,detail:gone?null:e.detail},e.what,e.detail);}),
   examples:(t.examples??[]).map(e=>({title:e.title,lines:e.lines.filter(x=>!drop('examples',x))})),
   gotchas:lines('gotchas'),history:lines('era_notes')};
  const seen=new Set();
  topic.rules=(t.cites??[]).map(c=>cleanTitle(c.title)).filter(x=>!seen.has(x)&&seen.add(x));
  topic.leftOut=out;topic.reworded=reworded;topic.datesYear=datesYear(topic,Number(rules.canon_date.slice(0,4)));topic.calendarDates=t.live_trade_lock===true;
  return topic;
 });
 const unused=LEAVE_OUT.filter((_,i)=>!used.has(i));
 if(unused.length)throw new Error('Rulebook: these left-out lines are no longer in the rules file, so check them again: '+unused.map(u=>u.slice(0,3).join(' / ')).join('; '));
 const unsaid=REWORDED.filter(w=>!said.has(w));
 if(unsaid.length)throw new Error('Rulebook: these reworded lines are no longer in the rules file, so check them again: '+unsaid.map(u=>u.slice(0,4).join(' / ')).join('; '));
 const later=CHANGED_LATER.map(([start])=>rules.changelog.find(c=>c.title.startsWith(start)));
 if(later.includes(undefined))throw new Error('Rulebook: a decision marked as changed later is no longer in the rules file, so check it again.');
 const changes=rules.changelog.map(c=>{const o=outcome(c),at=later.indexOf(c);if(at>=0)return {date:c.date,title:CHANGED_LATER[at][1],result:o.result,vote:o.vote,affects:[],text:[]};return o&&{date:c.date,...o,affects:c.affected.filter(a=>/^[A-FT]\d/.test(a)).map(a=>cleanTitle(a.replace(/^[A-Z][\d.a-z]*\.\s*/,''))),text:c.proposal.flatMap(p=>proposalText(p.html))};}).filter(Boolean);
 const book=spelled({version:rules.version,textDate:rules.canon_date.slice(0,10),groups:rules.groups.map(g=>({id:g.key,title:g.title,blurb:g.blurb})),topics,questions:rules.quick.map(q=>({q:q.q,topic:q.topic})),changes});
 const bad=[];
 const walk=(v,at)=>{if(typeof v==='string'){if(NOT_FOR_THE_PAGE.test(v))bad.push(at+': '+v.slice(0,90));}else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))walk(x,at+'/'+k);};
 walk(book,'');
 if(bad.length)throw new Error('Rulebook: text that needs a look before it can be shown:\n'+bad.join('\n'));
 for(const t of topics)if(!book.groups.some(g=>g.id===t.group))throw new Error('Rulebook: unknown group '+t.group);
 return book;
}
export const rulebookModule=book=>'// Generated by scripts/lib/rulebook_snapshot.mjs from site/m/data/rules.json. Do not edit: change the league rules document instead.\nexport const RULEBOOK=Object.freeze('+JSON.stringify(book,null,1)+');\n';
const here=path.dirname(fileURLToPath(import.meta.url));
export const RULES_FILE=path.resolve(here,'../../../../site/m/data/rules.json'),MODULE_FILE=path.resolve(here,'../../src/data/rulebook.js');
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const text=rulebookModule(buildRulebook(JSON.parse(fs.readFileSync(RULES_FILE,'utf8'))));
 if(process.argv.includes('--check')){if(fs.readFileSync(MODULE_FILE,'utf8')!==text){console.error('src/data/rulebook.js is out of date. Run: node scripts/lib/rulebook_snapshot.mjs');process.exit(1);}console.log('Rulebook is up to date.');}
 else{fs.writeFileSync(MODULE_FILE,text);console.log('Wrote src/data/rulebook.js');}
}
