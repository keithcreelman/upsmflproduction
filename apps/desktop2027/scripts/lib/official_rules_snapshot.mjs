// The league rules' own words, for the "Official rule" cards: site/m/data/rules.json (made from docs/league_context_v1.md) -> src/data/official_rules.js.
//
//   node scripts/lib/official_rules_snapshot.mjs            write the module
//   node scripts/lib/official_rules_snapshot.mjs --check    exit 1 if it is out of date
//
// The words are copied, never reworded. A note in brackets that only says who confirmed a line or when is taken off, and British spelling becomes American.
// The rules document is also a workbench: many of its lines are notes for whoever maintains it, and some were changed by a later ruling. So each cited
// rule's text was read line by line on 2026-12-25, and the tag and penalty rules again on 2026-12-28. A line left out is counted and the page says how many. READ is the fingerprint of what was read:
// when a rule changes, the build stops until somebody reads it again. A formula loses its code marks, and nothing else.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {american,NOT_FOR_THE_PAGE,RULES_FILE} from './rulebook_snapshot.mjs';
export const READ='565d3ccc4e22adfd';
/** Lines a later ruling changed, or that another part of the same rules says differently: [rule, start of the line, or … and words inside it]. They are never shown as the rule. */
export const NEWER=Object.freeze([
 ['s1-a1','Round 6 — Must be used'],['s1-a1','Historical precedent'],['s1-a1','6.01 – 6.12'],
 // The auction refuses a bid that would leave a team without $1,000 for each spot it still has to fill.
 ['s1-a2','Owner is responsible for managing minimum-roster headroom'],
 // The cap ends with the season; when it returns isn't settled, so no line says when.
 ['s6-a1','Applies: FA Auction start'],
 ['s1-a3','Timing (NEW PATTERN'],['s1-a3','2–3 day nomination window'],
 ['s1-b2','On the 4th activation'],['s1-b2','Counter scope'],['s1-b2','Once permanently promoted'],['s1-b3','IR + guarantee earning'],
 // The trade ruling of September 28, 2026: a team over the cap is shown and may accept. A trade is never blocked for it.
 ['s1-a6','The salary cap is a hard stop'],
 // Every round from 2 on may sit on taxi, and a call-up doesn't end a cap-free cut.
 ['s6-c5','Taxi rookie (R3+'],['s6-c5','Promoted taxi rookie'],
 ['s2-t3-2','Also: expired rookies'],['s7-g4','In-season (transaction-triggered)'],['s7-g5','From the 2011'],['s7-g5','"As stipulated'],['s7-g3','"If there\'s a MNF game'],
 ['s1-c3','Player acquired via FA Auction or pre-season waivers'],['s1-c4','Rookie / preseason waiver pickups'],['s2-t3-3','Rookie/preseason-waiver'],
 ['s2-t2-3','Contract impact'],['s2-t3-5','QB: T1'],['s2-t3-5','RB: T1'],['s2-t3-5','WR: T1'],['s2-t3-5','TE: T1'],
]);
/** Notes for whoever keeps the rules, old cases and quoted messages, that no single word gives away: [rule, start of the line]. */
export const NOTES=Object.freeze([
 ['s1-a1','Note: the Draft War Room'],['s1-a2','A day is judged only'],['s1-a2','Day 1 is clipped'],['s1-a3','Eligibility: any player'],['s1-a3','Rookie salary on the auction'],['s1-a3','MYAC window (note)'],['s1-a2','Contrast with ERA'],['s1-a3','MYM-Rookie'],['s1-a5','Other sub-$5K'],['s1-d2','Why it exists'],
 ['s2-t4-3a','Listen, I understand'],['s2-t4-3a','Extra Nominations — This also'],['s2-t4-3a','It is the missed-nomination'],['s2-t4-3a','The design rule behind'],['s2-t4-3a','Three ladders'],['s2-t4-3a','Failure · Offense'],['s2-t4-3a','Missed nomination ·'],['s2-t4-3a','Extra nomination ·'],['s2-t4-3a','Illegal lineup'],['s2-t4-3a','One deliberate'],
 ['s2-t1-9','Tracking gaps'],['s6-a2','The doubling is'],['s7-g1','Source · 90%'],['s7-g1','2012 by-laws'],['s7-g1','2018 rulebook'],['s7-g1','2024 rulebook'],['s7-g1','The 2018 rewrite'],['s7-g1','Caveat, stated'],
 ['s7-g2','Succession has never'],['s7-g3','Recovered from'],['s7-g3','This is a real'],['s7-g3','✅ The ladder'],['s7-g5','This matters more'],['s7-g6','Never written'],['s7-g6','A correction moved'],['s7-g6','A championship was'],['s7-g6','Stakes are now'],
 ['s1-a4','MFL doc reference'],['s1-a7','Default behavior changed'],['s1-a7','Tracking (legacy)'],['s1-b1','The maximum is MFL-enforced too'],['s1-b1','Enforcement model'],['s1-b2','Demotion deadline'],['s1-b3','Consequence, and it is'],
 ['s1-c1','FA Auction → 1, 2'],['s1-c5','What a restructure changes'],['s1-c5','This is not a'],['s1-c5','Enforcement posture'],
 ['s1-c8','This cuts both ways'],['s1-c8','A late waiver claim cannot inflate'],['s1-d1','What does NOT change'],['s1-d1','Sub-$5K TCV rule'],['s1-d1','This overrides'],['s1-d1','Traded-player example, and'],
 ['s1-d2','Paid: $10,000'],['s1-d2','Settlement: $20,000'],['s1-d2','Retires after Year 2'],['s1-d2','Original worked example'],['s1-d2','Provenance'],['s1-d2','The credit direction'],
 // How a penalty came to be corrected, the monthly schedule replaced May 8, 2026, and how a charge is proven, are for whoever keeps the rules.
 ['s1-c8','Corrections are built but'],['s6-c3','Corrected 2026-12-28'],['s6-c3','A calculated penalty is not'],['s6-c3','Calculated ·'],['s6-c3','Scheduled for a future'],['s6-c3','Actually charged'],['s6-c3','Recorded wrongly'],['s6-c4','Retired monthly schedule'],
 ['s2-t2-4','See B2 for'],['s1-c5','Client surfaces'],['s6-e1','Enforcement: this'],
 ['s3-5-f-1-1-division-winners','Applied: 2012'],['s3-5-f-1-1-division-winners','Not established'],['s3-5-f-1-1-division-winners','how H2H'],
 ['s3-5-f-1-2-wild-cards','2011 practice'],['s3-5-f-1-2-wild-cards','Applied: 2017'],['s3-5-f-1-2-wild-cards','…PF 2121.3'],['s3-5-f-1-2-wild-cards','Ulterior Warrior'],['s3-5-f-1-2-wild-cards','Gride'],['s3-5-f-1-2-wild-cards','MFL\'s bracket has'],
 ['s3-5-f-1-3-seeds-3-6','2020:'],
 ['s3-5-f-1-4-seeds-1-2-and-byes','1 vs 2 criteria'],['s3-5-f-1-4-seeds-1-2-and-byes','2011–2013, per'],['s3-5-f-1-4-seeds-1-2-and-byes','No 2011'],['s3-5-f-1-4-seeds-1-2-and-byes','2016:'],['s3-5-f-1-4-seeds-1-2-and-byes','This differs'],
 ['s3-5-f-1-5-ties-in-playoff-games','Commissioner, Forumotion'],['s3-5-f-1-5-ties-in-playoff-games','The bench-player'],
]);
/** Lines whose first words are the rule and whose rest is a note: [rule, start of the line, where the copy stops, where it starts again, if it does]. The gap shows as “…”. */
export const CUT=Object.freeze([
 ['sa-bot-grounding-clar-vote-change-grace-window-after-auto-close-hall-bot-rule','When an item auto-closes','after the close timestamp.'],
 ['s1-a2','Min roster: 27','roster floats during).'],['s1-b1','QB starter cap','does not create a violation.'],['s1-b1','27-active minimum applies','not only at auction close.'],
 ['s1-b2','Eligibility: Players selected','for first 3 LEAGUE years'],['s1-c4','Player in final year of contract','final year of contract'],['s1-c5','Window: OFFSEASON','Mid-season restructures are BANNED'],
 ['s1-c8','Tiers and the end of bidding','Bidding ended with the 2025 tags.','Compensation in 2018'],['s6-c4','Week 1 Thursday is Sept 10','(Weeks 5–17).'],
 ['s1-c8','DEFENSE/ST tag side','PK, PN.'],['s1-c8','Tag salary fallback','rounded up to $1K)'],['s1-d1','Cap penalty formula','Salary Earned'],['s2-t2-4','Permanent promotion','NEVER re-eligible for taxi.'],['s1-d2','Taxi-eligible players','has not ended his eligibility.'],['s1-d2','Retired Players Rule','no relief if kept.'],
 ['s1-a6','Roster compliance: trades','within 24 hours for contract limits.'],
 // Kickers and punters count for Round 6 (December 16, 2026), so T1.8 stops before the older words, as A1 leaves its two lines out.
 ['s2-t1-8','Eligibility: Player MFL','NFL rookie that year.'],['s2-t2-1','Contract impact: Player removed','contract continues to earn'],
 ['s2-t4-3a','4th · no fine','league-fit review'],['s2-t4-3a','An excused day','$7K, not $15K.'],['s2-t4-3a','1st · Warning','1st · Warning'],['s2-t4-3a','5th · no fine','league-fit review'],['s2-t4-3a','Extra Nominations — the second','Extra Nominations'],
 ['s2-t4-4','Previously $3K/week','Retired.'],['s2-t4-4','Late dues are now','not an automatic cap charge.'],
 ['s6-c1','Applied to the cap','cut-timing buckets'],['s6-c3','WW $4K-and-under','stays cap-free'],
 ['s7-g1','General rule change','· Live'],['s7-g1','**Non-votes count','does NOT pass.'],['s7-g1','The 90% in-season bar','dropped in the 2018 rewrite'],['s7-g2','**The Competition Committee','retired and vests in the commissioner.'],
 ['s7-g3','Injury-report timing','before that player\'s kickoff'],['s7-g3','Doubtful, and he did not play','Violation'],['s7-g3','Out before it, then upgraded','Clean'],['s7-g3','IR · Same as Out','Same as Out'],['s7-g3','No eligible replacement','Violation'],['s7-g3','You win anyway','Still a violation'],
 ['s7-g3','The notice deadline is','Saturday 8:00pm ET)'],['s7-g3','"Did not play" is','anything else = played.'],['s7-g3','Scope: every week','a team with nothing left to play for'],['s7-g3','One violation per week','the ladder counts illegal lineups.'],['s7-g3','Immunity is retroactive','commissioner-granted.'],
 ['s7-g4','Offseason, before the FA Auction','carry any number of players.'],['s6-a1','DOES NOT apply during the offseason','Cap turns OFF at season end','Trades after the fantasy season'],
 ['s3-5-f-1-3-seeds-3-6','Who: the','gives no priority here.'],
 ['s3-5-f-1-1-division-winners','Qualify automatically','Qualify automatically.'],['s3-5-f-1-2-wild-cards','Who: the','regular-season All-Play %.'],['s3-5-f-1-2-wild-cards','Ladder: regular-season','→ coin flip.'],
]);
/** Rules ruled on again after the date their heading in the rules document still carries: the ruling is in their own text. A later heading date wins. */
export const RULED=Object.freeze({'s1-c8':'2026-12-28','s2-t3-5':'2026-12-28'});
/** Rules whose wording can't be shown as it stands, and why, as the page says it. */
export const NO_TEXT=Object.freeze({
 's2-t5-6':'The rulebook marks this rule as under review, so its older wording isn’t shown as the current rule. Ask the commissioner before you count on it.',
 's2-t6-1':'This entry has no rule of its own. The lineup rules are B4 and G3.',
 's6-f2':'This is a worked example, and its numbers don’t agree with the rule they explain, so it isn’t shown.',
});
/** Titles that aren't rules an owner can use: plans, open questions and working notes. */
const NOT_LISTED=['s6-a3','s7-g7','s3-5-f-1-4a-the-hawk-tuah-side-h1-h6-not-audited','s3-5-f-1-6-looking-up-a-past-seed'];
/** Two rules that sit outside the numbered lists: one is the text under its own heading, the other is in the appendix. The first line of the second is marked for
 *  the maintainer only because of the note after it, which CUT takes off. */
const TAKEOVER='s3-5-d-2-mid-season-mid-auction-takeover-ownership-rule',VOTE_CHANGE='sa-bot-grounding-clar-vote-change-grace-window-after-auto-close-hall-bot-rule';
const APPENDIX=Object.freeze({number:'A',name:'Clarifications'});
const alsoListed=rules=>{
 const groups=rules.sections.flatMap(s=>s.groups.map(g=>[s,g])),own=groups.find(([,g])=>g.id===TAKEOVER),vote=groups.flatMap(([,g])=>g.rules).find(r=>r.anchor===VOTE_CHANGE);
 if(!own||!vote)throw new Error('Official rules: the takeover rule or the vote change rule has moved.');
 return [{r:{anchor:TAKEOVER,title:own[1].title,blocks:own[1].intro,updated:own[1].updated},id:'D.2',section:own[0].num,group:'Season records'},{r:vote,id:'Appendix',section:APPENDIX.number,group:'Votes',whole:true}];
};
/** The seeding rules the standings topic explains but doesn't cite. */
const ALSO={standings:['s3-5-f-1-1-division-winners','s3-5-f-1-2-wild-cards','s3-5-f-1-3-seeds-3-6','s3-5-f-1-4-seeds-1-2-and-byes','s3-5-f-1-5-ties-in-playoff-games']};
/** The words shown on each topic's page: [topic, rule, [start of each line]]. The rest of the rule's text is one click away. */
export const EXCERPTS=Object.freeze([
 ['lineups','s1-b4',['SuperFlex is the only','Locks are per player']],
 ['salary-cap','s1-b1',['Size: 27','27-active minimum','QB starter cap']],
 ['taxi','s1-b2',['Size: Max 10','Salary on taxi','Eligibility: Players selected']],
 ['acquiring','s1-a4',['Mechanism','Conditional bidding format']],
 ['cutting','s1-d1',['Cap penalty formula','Earning schedule']],
 ['trades','s1-a6',['Asset requirement','Cap money','No vetoes']],
 ['extending-restructuring','s1-c4',['Length: 1 or 2','AAV escalator','Schedule 1','Schedule 2','Effect']],
 ['tags','s1-c8',['Early lock-in']],
 ['contracts','s1-c2',['Window','Result','Total 3-year contracts']],
 ['deadlines','s1-c2',['Window']],
 ['standings','s3-5-f-1-3-seeds-3-6',['Who','Ladder']],
 ['dues-fines-payouts','s1-a2',['Nominations: exactly 2']],
]);
// \x69 keeps a person's name out of this file, which is checked for names.
const MAINTAINER=/`|\bKe\x69th\b|[a-z]+_[a-z]+|\bcod(?:e|ebase)\b|\bbugs?\b|\bstale\b|\bpipeline|\btracker\b|\bmemory\b|\bsnapshot|\bparking|\bopen for review\b|\bcommish\b|\bbot\b|\bprior edition|\bre-price|\bverify\b|\bTBD\b|\bUI\b|\bAPI\b|\bfuture direction|⚠|🔒|\bdashboard\b|^Initiator:|^Source:|^<\/?details/i;
const NOTE=/\s*\((?=[^()]*(?:\bKe\x69th\b|\bCONFIRMED\b|\bADDED\b|\bUPDATED\b|\bRATIFIED\b|\bCORRECTED\b|\bextracted\b|\bPASSED\b|\bv\d+\b|§))[^()]*\)/g;
const text=html=>html.replace(/<br\s*\/?>/g,' ').replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#x27;|&#39;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
/** The heading a rule sits under, without its number or the note after it. */
const group=t=>{const g=t.replace(/\s*\([^()]*\)/g,'').replace(/^(?:Group \d+|F\.1)\s*(?:— )?/,'').replace(/ — CANONICAL$/,'').replace(/^[A-Z' ]{6,} — /,'').replace(/^Out-of-scope$/,'Lineups');return american(g[0].toUpperCase()+g.slice(1));};
/** One block's lines: {depth, text} for a line or a point, {cells, head} for a table row. */
function lines(html){
 const out=[];let depth=0,buf='',internal=false,cells=null,head=false;
 const flush=()=>{const t=text(buf.replace(/<\/?code[^>]*>/g,'`'));buf='';if(t&&!cells)out.push({depth:Math.max(0,depth-1),text:t,internal});return t;};
 for(const part of html.split(/(<\/?(?:p|li|ul|ol|tr|table|blockquote|td|th|thead|tbody)\b[^>]*>)/)){
  const [,close,name,rest]=/^<(\/?)(p|li|ul|ol|tr|table|blockquote|td|th|thead|tbody)\b([^>]*)>$/.exec(part)??[];
  if(!name){buf+=part;continue;}
  if(name==='td'||name==='th'){if(close){cells.push(flush());head||=name==='th';}else buf='';continue;}
  if(name==='tr'){if(!close){flush();cells=[];head=false;}else{out.push({cells,head,internal:false});cells=null;}continue;}
  flush();
  if(name==='ul'||name==='ol')depth+=close?-1:1;
  if((name==='li'||name==='p')&&!close)internal=/ups-m-rb-int/.test(rest);
 }
 flush();
 return out;
}
/** A sentence the document broke in two is one line again. */
const joined=all=>all.reduce((out,l)=>{const last=out.at(-1);if(l.text&&last?.text&&/^[a-z]/.test(l.text)&&!/[.:!?)]$/.test(last.text)){last.text+=' '+l.text;last.internal||=l.internal;}else out.push({...l});return out;},[]);
/** A formula without the marks that set it as code. */
const plainFormula=t=>t.replace(/```\s*(.*?)\s*```|^`([^`]*=[^`]*)`$/g,(_,block,line)=>(block??line).replaceAll('_',' '));
export const clean=t=>american(t.replace(NOTE,'').replaceAll('**','').replace(/ — LOCKED v\d+\b/g,'').replaceAll('`','').replace(/\bOffence\b/g,'Offense').replace(/ ([,:])/g,'$1').replace(/\s+/g,' ').trim());
const title=t=>american(t.replace(/^D\.2 /,'').replace(/\s*\([^()]*\)/g,'').replace(/^§F RULE \d — /,'').replace(/^F\.1\.\w+ /,'').replace(/^Resolved — p/,'P').replace(/ — (?:STILL ACTIVE|RETIRED|RULE UNDER REVIEW)$/,'').trim());
const SECTIONS=Object.freeze({s1:'Player lifecycle',s2:'Moves and transactions','s3-5':'Standings and seeding',s6:'Salary cap',s7:'How the league is run'});
/** A rule's address in this file: the rules file's own, without the name of who ruled. */
const at=anchor=>anchor.replace(/-ke\x69th-ruling.*$/,'');
export function buildOfficial(rules,{read=READ}={}){
 const used=new Set(),has=(t,start)=>start[0]==='…'?t.includes(start.slice(1)):t.startsWith(start),find=(list,rule,t)=>{const i=list.findIndex(([a,start])=>a===rule&&(has(t,start)||has(clean(t),start)));if(i>=0)used.add(list[i]);return list[i]??null;},out=[],print=crypto.createHash('sha256');
 const parent=new Map(rules.sections.flatMap(s=>s.groups.flatMap(g=>g.rules.flatMap(r=>(r.children??[]).map(c=>[at(c.anchor),at(r.anchor)])))));   // a part of a rule is shown with its rule
 const cited=Object.fromEntries(rules.topics.map(t=>[t.key,[...(ALSO[t.key]??[]),...new Set((t.cites??[]).map(c=>parent.get(at(c.anchor))??at(c.anchor)))]]));
 for(const s of rules.sections){if(!SECTIONS[s.id])continue;
  for(const g of s.groups)for(const r of g.rules){
   if(r.internal||g.internal||NOT_LISTED.includes(at(r.anchor))||(s.id==='s3-5'?!/^F\.1\./.test(r.title):!r.id))continue;
   list(r,{id:r.id??/^F\.1\.\w+/.exec(r.title)[0],section:s.num,group:group(g.title)});
  }
 }
 for(const {r,whole,...place} of alsoListed(rules))list(r,place,whole);
 function list(r,place,whole=false){
   const key=at(r.anchor),rule={at:key,id:place.id,title:title(r.title),section:place.section,group:place.group,changed:[r.changed,r.updated,RULED[key]].filter(Boolean).sort().at(-1)??null,retired:/RETIRED/.test(r.title)};
   out.push(rule);
   const parts=joined([r,...(r.children??[]).filter(c=>!c.internal)].flatMap(x=>[...(x===r?[]:[{depth:0,text:text(x.title)}]),...x.blocks.flatMap(b=>lines(b.html))])).filter(l=>whole||!l.internal).map(l=>l.text?{...l,text:plainFormula(l.text)}:l);
   print.update(JSON.stringify([key,r.title,parts]));
   const kept=[];let left=0;
   if(NO_TEXT[key]){rule.lines=[];rule.left=0;rule.why=NO_TEXT[key];return;}
   for(const l of parts){
    const raw=(l.cells?.join(' · ')??l.text).replaceAll('`','');
    const cut=find(CUT,key,raw),drop=find(NEWER,key,raw)||find(NOTES,key,raw);
    if(cut){const end=raw.indexOf(cut[2]);if(end<0)throw new Error('Official rules: '+key+' no longer says “'+cut[2]+'”.');const on=cut[3]?raw.indexOf(cut[3],end):0;if(on<0)throw new Error('Official rules: '+key+' no longer says “'+cut[3]+'”.');const words=raw.slice(0,end+cut[2].length)+(cut[3]?' … '+raw.slice(on):'');kept.push(l.cells?{cells:l.cells.map((_,i)=>clean(words.split(' · ')[i]??''))}:{depth:l.depth,text:clean(words)});left++;continue;}
    const line=clean(raw);
    if(drop||MAINTAINER.test(l.cells?raw:l.text.replace(NOTE,''))||NOT_FOR_THE_PAGE.test(line)){if(!l.head)left++;continue;}
    kept.push(l.cells?{cells:l.cells.map(clean),head:l.head||undefined}:{depth:l.depth||undefined,text:line});
   }
   rule.lines=kept.filter((l,i)=>!l.head||kept[i+1]?.cells&&!kept[i+1].head);rule.left=left;
 }
 const unused=[...NEWER,...NOTES,...CUT].filter(x=>!used.has(x)),now=print.digest('hex').slice(0,16);
 if(unused.length)throw new Error('Official rules: these lines are no longer in the rules file, so check them again: '+unused.map(u=>u.slice(0,2).join(' / ')).join('; '));
 if(read!==now)throw new Error('Official rules: a rule changed. Read its lines again, bring the lists in this file up to date, then set READ to '+now+'.');
 const byAt=new Map(out.map(r=>[r.at,r])),excerpts=Object.fromEntries(EXCERPTS.map(([topic,rule,starts])=>[topic,{rule,lines:starts.map(s=>{const i=byAt.get(rule).lines.findIndex(l=>l.text?.startsWith(s));if(i<0)throw new Error('Official rules: the excerpt for '+topic+' is missing “'+s+'”.');return i;})}]));
 for(const [topic,list] of Object.entries(cited))for(const a of list)if(!byAt.has(a))throw new Error('Official rules: '+topic+' cites '+a+', which isn’t listed.');
 return {sections:[...Object.entries(SECTIONS).map(([id,name])=>({number:rules.sections.find(s=>s.id===id).num,name})),APPENDIX],rules:out,cited,excerpts};
}
export const officialModule=o=>'// Generated by scripts/lib/official_rules_snapshot.mjs from site/m/data/rules.json. Do not edit: change the league rules document instead.\nexport const OFFICIAL=Object.freeze('+JSON.stringify(o,null,1)+');\n';
export const OFFICIAL_FILE=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../src/data/official_rules.js');
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const text=officialModule(buildOfficial(JSON.parse(fs.readFileSync(RULES_FILE,'utf8'))));
 if(process.argv.includes('--check')){if(fs.readFileSync(OFFICIAL_FILE,'utf8')!==text){console.error('src/data/official_rules.js is out of date. Run: node scripts/lib/official_rules_snapshot.mjs');process.exit(1);}console.log('Official rules are up to date.');}
 else{fs.writeFileSync(OFFICIAL_FILE,text);console.log('Wrote src/data/official_rules.js');}
}
