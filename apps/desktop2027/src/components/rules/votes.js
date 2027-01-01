// Rule votes for every owner: the open ones with a ballot, and the finished ones with their counts. A vote is reviewed, then confirmed once, and in this
// version the last step sends nothing. While a vote is open nobody sees a count or a name here.
import {h} from '../../lib/dom.js';
import {StatePanel} from '../state/state.js';
import {StackTable} from '../draft/bits.js';
import {finalStep} from '../../live_rooms/room_kit.js';
import {session} from '../kit/act.js';
import {etClock} from '../../live/when.js';
import {leagueNow} from '../../live/league_clock.js';
import {mine} from '../../core/whose.js';
import {state} from '../../core/app_state.js';
import {snapshotDateLabel} from '../../format/index.js';
import {readVotes,whyNotVote,CHOICES} from '../../data/rule_votes.js';
import {RULEBOOK} from '../../data/rulebook.js';
import {franchiseById} from '../../data/sim_franchises.js';
let ask=null;const picked=new Map();   // an answer picked but not sent, kept under the person who picked it
/** f() -> Promise of the league server's answer {status, body}. null: this copy can't ask. */
export const useVotes=f=>{ask=f;};
/** One ballot. practice: a finished proposal, to try the screen on. */
export function Ballot(vote,{practice=false}={}){
 const s=session(),error=h('p',{role:'alert',class:'ut-vote-error'}),name='vote-'+vote.id;const mark=mine(vote.id);let choice=picked.get(mark)??null;
 const lines=()=>[vote.title,'Your vote: '+CHOICES.find(c=>c[0]===choice)[1],practice?'This one is over. It’s here to practice on.':'For: '+franchiseById(s.fid).name+'. Each team has one vote.',practice?null:'You can change it until '+etClock(vote.closes)+'.','Nobody sees how you voted before the vote closes.'].filter(Boolean);
 return h('div',{class:'ut-ballot'},h('fieldset',{class:'ufieldset'},h('legend',null,'Your vote'),CHOICES.map(([v,t])=>{const input=h('input',{type:'radio',name,id:name+'-'+v,value:v,'data-no-record':'',on:{change:()=>{choice=v;picked.set(mark,v);error.textContent='';}}});input.checked=v===choice;return h('label',{class:'uradio',for:name+'-'+v},input,h('span',null,t));})),error,
  h('button',{type:'button',class:'ubtn pri','data-fk':name+'-go',on:{click:e=>{const now=session(),why=whyNotVote(vote,choice,{now:leagueNow(),team:now.signedIn?now.fid:'',viewing:state.franchiseId,practice});if(why){error.textContent=why;return;}finalStep({title:practice?'Practice vote':'Send your vote?',confirm:'Send my vote',opener:e.currentTarget,lines:lines()});}}},'Review my vote'));
}
const One=v=>h('section',{class:'ut-vote'},h('h4',null,v.title),h('p',{class:'muted cap'},v.closes===null?'No closing time is set.':leagueNow()>=v.closes?'Voting closed '+etClock(v.closes)+'. The result isn’t in yet.':'Closes '+etClock(v.closes)),v.short?h('p',null,v.short):null,v.text?h('details',null,h('summary',null,'Read the whole proposal'),h('p',{class:'ut-vote-text'},v.text)):null,v.closes!==null&&leagueNow()<v.closes?Ballot(v):null);
const count=c=>c?c.yes+' yes, '+c.no+' no, '+c.abstain+' abstained':'Count not recorded';
export function VoteLists(votes){
 const open=votes.filter(v=>v.open),done=votes.filter(v=>!v.open);
 return h('div',null,open.length?[h('p',{class:'muted'},'Counts stay hidden until a vote closes.'),open.map(One)]:h('p',null,'No vote is open.'),
  done.length?h('details',null,h('summary',null,'Finished votes ('+done.length+')'),StackTable({caption:'Finished votes',tableClass:'ut-table',rows:done,columns:[{key:'title',label:'Vote',id0:true},{key:'closed',label:'Closed',render:r=>r.closed===null?'Not recorded':etClock(r.closed)},{key:'result',label:'Result'},{key:'counts',label:'Count',render:r=>count(r.counts)}]})):null);
}
function Practice(){
 const c=RULEBOOK.changes.find(x=>x.vote&&x.text.length)??RULEBOOK.changes.find(x=>x.vote);
 return c?h('details',{class:'ut-practice-vote'},h('summary',null,'Try the vote screen'),h('p',{class:'muted'},'This vote ended '+snapshotDateLabel(c.date)+'. Nothing you pick here counts or is kept.'),h('h4',null,c.title),Ballot({id:'practice',title:c.title,open:false,closes:null},{practice:true})):null;
}
/** The votes part of Proposals and changes. */
export function Votes(){
 const box=h('div',{class:'ut-votes dr-page'});
 if(!ask)box.append(StatePanel({kind:'unavailable',title:'Votes aren’t connected here',body:'This page can’t see whether a vote is open. Rule votes are held in the league’s Discord. Finished votes are listed below.'}),Practice()??'');
 else{box.append(StatePanel({kind:'loading',title:'Loading votes…'}));
  ask().then(r=>{if(r?.status!==200)throw Error('no answer');box.replaceChildren(VoteLists(readVotes(r.body)));}).catch(()=>box.replaceChildren(StatePanel({kind:'error',title:'Couldn’t load votes',body:'A vote may be open. Check the league’s Discord.'})));}
 return box;
}
