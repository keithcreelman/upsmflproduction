// Approved parts of the workspace whose work isn't connected (commissioner boards f13 to f17): each says what it will do, what it never does, and that it is off.
// Nothing here sends, records or tells anyone anything, and no other owner's private things are named, counted or hinted at.
import {h} from '../../lib/dom.js';
import {StackTable} from '../draft/bits.js';
import {Label} from '../label/label.js';
import {NotConnected,outside} from '../rules/help_more.js';
import {LEAGUE_LINKS} from '../../data/league_links.js';
import {leadOf} from '../home/front_issue.js';
import {latestIssue} from '../standings/center_verified.js';
import {nameOf} from './model.js';
import {Form,H,lines,mark,teamOptions} from './parts.js';
const facts=list=>h('dl',{class:'ukv'},list.flatMap(([k,v])=>[h('dt',null,k),h('dd',null,v)]));
/** UV1-Q2 and Q3: anything protected needs its own review, a record and word to the owner first. None of the three exists, so this can't open anything. */
export function ExceptionalAccess(){
 return [h('p',null,'Protected things are withheld from every tool here. If one is ever needed to settle a problem, it takes all three of these first.'),
  StackTable({caption:'What exceptional access needs first',tableClass:'ut-table',rows:[['Permission','Who may allow it hasn’t been decided. You can’t allow it for yourself here'],['A record','Who, when, for which team, what was seen and why, where the owner can read it'],['Word to the owner','The owner is told when it happens, not later']].map(([need,what])=>({need,what})),columns:[{key:'need',label:'Needed',id0:true},{key:'what',label:'What it means'},{key:'state',label:'Here',render:()=>mark('off','Not built')}]}),
  h('details',{class:'cm-more'},h('summary',null,'Ask for exceptional access'),h('p',null,'Switched off. You can see the steps; the last one opens nothing.'),Form({id:'exception',label:'Review the request',fields:[{key:'team',label:'Team',options:teamOptions()},{key:'problem',label:'The problem it would settle',max:200},{key:'tried',label:'Why nothing less will do',max:200}],
   check:v=>!v.team?'Choose a team.':!v.problem?'Say what the problem is.':!v.tried?'Say why nothing less will do.':null,review:v=>({title:'Ask for exceptional access',confirm:'Ask for it',lines:['Team: '+nameOf(v.team),'Problem: '+v.problem,'Nothing less will do because: '+v.tried,'It needs permission, a record and word to the owner. None of them is built, so nothing can be opened.']})}))];
}
/** f13: a change MFL never answered. Only what settles it is shown; the bid itself never is. */
export function Unconfirmed(){
 return [H('Unconfirmed transactions','cm-unconfirmed','MFL didn’t answer, so nobody knows yet'),NotConnected('This site can’t read these yet. That doesn’t mean there are none.'),
  h('details',{class:'cm-more'},h('summary',null,'What you’ll see for each one'),facts([['The team and the run','Shown'],['What MFL said','Shown'],['What the owner sees','Not confirmed'],['Tried again?','No. Never on its own'],['Player, amount and bid order',Label({family:'data',value:'withheld'})],['Player dropped if it wins',Label({family:'data',value:'withheld'})],['The team’s other waiting bids, and how many',Label({family:'data',value:'withheld'})]])),
  h('details',{class:'cm-more'},h('summary',null,'How one is settled'),lines(['Check MFL again: it answers Matches, Doesn’t match or Still no answer. The bid isn’t shown and nothing changes.','Record MFL’s published result: a claim that won becomes public in League › Transactions. One that didn’t isn’t published.','Mark Not changed: MFL shows no change.']),h('p',{class:'muted cap'},'There is no approval step. You record what MFL did.'))];
}
/** f12: the review queue holds technical problems. The commissioner doesn't approve trades. */
export const TradeExceptions=()=>[H('Trade exceptions','cm-trades','technical problems only'),h('p',null,'You don’t approve trades. Owners agree to them, and a trade comes here only when it couldn’t be entered as agreed.'),NotConnected('This site can’t read the queue yet.'),h('p',null,'The queue is on ',outside(LEAGUE_LINKS.site),'. A three-team trade is fixed below, under Make a change yourself.')];
/** CM-29: one channel, once, by the tool that already does it. There is nothing to press here. */
export function Weekly(s){
 const issue=s.center?latestIssue(s.center):null;
 return [H('Weekly UPS Center announcement','cm-weekly','one issue, one post'),facts([['Newest issue here',issue?leadOf(issue).kicker+': '+leadOf(issue).headline:'Not available'],['Channel','#ups-wire, and no other'],['How often','Once for each issue. A second post is refused'],['Already posted?','Not available'],['From this page','Can’t be posted']]),
  h('p',{class:'muted cap'},'It’s posted outside this site, after a preview. Rehearsals and tests never post.')];
}
const KINDS=['Extension','Auction contract','Auction bidding','Restructure','Tag and untag','Mid-year deal','Trade roast'];
export const DiscordRouting=()=>[H('Discord routing','cm-discord','where contract and auction messages post'),StackTable({caption:'Discord routing',tableClass:'ut-table',rows:KINDS.map(kind=>({kind})),columns:[{key:'kind',label:'Message',id0:true},{key:'to',label:'Posts to',render:()=>'The league channel or the test channel'},{key:'now',label:'Now',render:()=>mark('unknown','Not available')}]}),h('p',{class:'muted cap'},'Change these on ',outside(LEAGUE_LINKS.site),'. This site doesn’t send to Discord.')];
export const Switches=()=>[H('Safety switches','cm-switches','a review and a reason for each change'),StackTable({caption:'Safety switches',tableClass:'ut-table',rows:['Rule Proposals','OTB','Auction','Trades','Drops'].map(area=>({area})),columns:[{key:'area',label:'Area',id0:true},{key:'now',label:'Now',render:()=>mark('unknown','Not available')}]}),h('p',{class:'muted cap'},'The switches themselves are under League server when it answers. Until then they stay on the current site.')];
export const Usage=()=>[H('Usage','cm-usage','totals only, for the commissioner, never published'),facts([['Page views a day','Not measured yet'],['Unique visitors a day','Not measured yet']]),H('UPS AI'),h('p',null,'A separate project with its own approvals and its own release. It isn’t active here, and nothing on this site depends on it.')];
/** f14: what follows a ruling, and requests for one. */
export const Rulings=()=>[H('Rulings and penalties','cm-rulings','owners see one only after it’s posted'),h('details',{class:'cm-more'},h('summary',null,'Post a ruling or penalty'),Form({id:'ruling',label:'Review the ruling',fields:[{key:'team',label:'Team',options:teamOptions()},{key:'ruling',label:'Ruling, as the league will read it',rows:3,max:1000},{key:'rule',label:'The rule it rests on',max:200},{key:'why',label:'Reason',max:200}],check:v=>!v.team?'Choose a team.':!v.ruling?'Write the ruling.':!v.rule?'Name the rule.':!v.why?'Give a reason.':null,
  review:v=>({title:'Post this ruling?',confirm:'Post the ruling',lines:[nameOf(v.team),h('span',{class:'cm-body'},v.ruling),'Rule: '+v.rule,'Reason: '+v.why,'A money penalty is a separate step under Transactions and repairs.']})}))];
export const Reviews=()=>[H('Review requests','cm-reviews'),NotConnected('Owners can’t send one from this site yet. They reach you the way they do today.'),H('Late lineup review'),h('p',null,mark('off','Off'),' It isn’t a rule. It waits for a league vote.')];
/** f16: the nine parts of the Auctions workspace, and where each one is. [part, where it stands] */
export const AUCTION_PARTS=Object.freeze([['Configuration','On the current site'],['Live monitoring','Here, on the saved 2026 auctions'],['Nomination compliance','Here, under Rules and compliance'],['Financial compliance','Here, under Rules and compliance: limits'],['Transactions','Here, once the league server answers'],['Enforcement','Here. Sending is off'],['Recovery','By hand today'],['Closeout','By hand today'],['Audit log','Here, under Audit history']]);
