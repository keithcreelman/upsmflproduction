// The off-season decision guide: every date in order, what is decided there, what it does, what it waits for, and whether anything is asked of the owner.
// Dates and their sources come from offseason() (cap_team.js). Pure data. A date nobody has set blocks its row; it is never guessed.
import {offseason,EACH_KIND,RULES} from './cap_team.js';
import {kindOpen} from './cap_season.js';
import {unsettled} from './tag_tracker.js';
export const GUIDE_STATES=Object.freeze({done:'Completed',passed:'Passed',next:'Upcoming',auto:'Automatic',blocked:'Blocked',late:'Overdue'});
export const BASIS_WORDS=Object.freeze({set:'Official',rule:'Calculated',unset:'Not set'});
const list=names=>names.length<2?names.join(''):names.slice(0,-1).join(', ')+' and '+names.at(-1);
const some=(names,most=4)=>names.length>most?list([...names.slice(0,most),names.length-most+' more']):list(names);
/** chosen: {offense: row, defense: row} from the owner's own tag choices, or {} . -> [{key, state, title, detail, waits, note, day, time, basis, days, go}] */
export function decisionGuide(snapshot,team,chosen={}){
 const {season:next,ahead,open}=team.off,dates=Object.fromEntries(offseason(snapshot,team).map(r=>[r.key,r])),has=(key,test=()=>true)=>team.rows.filter(r=>r.actions.some(a=>a.key===key)&&test(r)),names=rows=>rows.map(r=>r.name);
 const rookie=r=>/^Rookie/.test(r.contract.contractStatus),tags=ahead?has('tag',r=>r.tag?.side&&!unsettled(r)):[],leaving=ahead?has('extend',r=>r.finalYear&&rookie(r)):[];
 const extend=has(ahead?'extendLater':'extend',r=>!rookie(r)),option=has('option',r=>r.end===next),restructure=has('restructure'),picks=dates.rookieDraft?.detail??'',side=s=>chosen[s]?chosen[s].name+' chosen, not locked':'none chosen';
 const shown=ahead?'MFL shows it after it opens its '+next+' season.':null,turned=(kind,words)=>kindOpen(team.off,kind)===true?null:'The commissioner turning on '+words,rows=[];
 // kind: 'choice' (optional), 'auto' (the league does it), 'must' (something is required by then)
 const add=(key,kind,title,detail,more={})=>{
  const at=dates[more.on??key];if(!at)return;
  const passed=at.days!==null&&at.days<0,state=key==='opens'?(open?'done':'next'):kind==='auto'?(passed?'done':'auto'):at.day===null?'blocked':!passed?'next':kind==='must'&&more.failed?'late':kind==='must'?'done':'passed';
  rows.push({key,state,title,detail,waits:passed?null:more.waits??null,note:passed?null:more.note??null,day:at.day,time:at.time??more.time??null,basis:at.day?at.basis:'unset',days:at.days,go:more.go??null});
 };
 add('opens','choice','The '+next+' offseason opens',EACH_KIND);
 add('rollForward','auto','MFL opens the '+next+' season','The rules put it between March 1 and March 15.');
 add('tag','choice','Tag choice (optional)'+(ahead?'. Offense: '+side('offense')+'. Defense and kickers: '+side('defense'):''),!ahead?'One for offense and one for defense, kickers and punters.':(tags.length?tags.length+' of your players can be tagged. ':'None of your players can be tagged. ')+'A tagged player can’t be extended or given a mid-year deal, and goes to the next auction.',{on:'tagDeadline',time:'23:59',waits:turned('tag','tags'),note:shown,go:'tags'});
 add('rookieExtension','choice','Rookie-contract extensions (optional)',leaving.length?'Open until then for '+some(names(leaving))+'.':'None of your rookie contracts is running out.',{on:'tagDeadline',time:'23:59',note:shown,go:'extend'});
 add('rookieDraft','choice','Rookie Draft',picks+' Each pick’s salary is set by its slot.',{go:'draft'});
 add('expiredRookieAuction','auto','Rookies who weren’t extended go to the Expired Rookie Auction',leaving.length?'For you that would be '+some(names(leaving))+'. Whether a rookie contract that is running out can be tagged isn’t settled.':'None of your players is affected.',{waits:'The tag and rookie extension deadline'});
 add('cutDeadline','choice','Last cuts before the auction','After this the roster you take into the auction is set.',{go:'roster'});
 add('freeAgentAuction','auto','The Free Agent Auction opens, and the cap limit applies again','A cut before it starts is charged to '+next+'; from the start, to '+(next+1)+'.',{waits:'Last cuts',go:'auction'});
 const active=team.counts.active,bad=!ahead&&(active<RULES.rosterMin||active>RULES.rosterMax);
 add('contractDeadline','must','Extensions, auction contract lengths, rookie options and restructures close; '+RULES.rosterMin+' to '+RULES.rosterMax+' active players from here',
  [extend.length?'Extend: '+some(names(extend))+'.':null,option.length?'Rookie option: '+some(names(option))+'.':null,restructure.length?restructure.length+' of your contracts could be restructured.':null].filter(Boolean).join(' ')||'None of your players has one of these open.',{waits:'The auction, for the length of a contract won there',go:'actions',failed:bad});
 return rows;
}
