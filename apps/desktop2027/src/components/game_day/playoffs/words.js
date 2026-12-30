// The words and small pieces every part of the Playoffs tab shares. A team is shown by its name for the season on screen; today's artwork is used only
// for a team that is still the same owner's under the same name.
import {ownOr} from '../../kit/own.js';
import {h} from '../../../lib/dom.js';
import {Identity} from '../../identity/identity.js';
import {franchiseById} from '../../../data/sim_franchises.js';
import {fname} from '../../league/season_model.js';
import {moneyExact,dateLabel,EN_DASH} from '../../../format/index.js';
import {SIDES,RANK} from '../../../data/playoffs_rules.js';
import {pickLabel,resultStanding,slotOf,against} from './model.js';
import {halfUpText} from '../../../data/half_up.js';
export const NOT_SAVED='Not in the saved records';
export const f1=n=>n==null?EN_DASH:halfUpText(n);
export const money=n=>Number.isInteger(n)?moneyExact(n):'$'+n.toFixed(2);
export const ord=n=>n+({1:'st',2:'nd',3:'rd'}[n]??'th');
export const nameOf=(view,id)=>id==null?'Not available':view.current?fname(id):view.teams[id]?.name??'Not available';
/** The team as its approved artwork, or its plain mark. Decoration: the name always stands beside it. */
export function Mark(view,id,slot='accountMark'){
 const name=nameOf(view,id),today=view.current?franchiseById(id):franchiseById(view.teams[id]?.today),same=today&&today.name===name?today:null;
 return h('span',{class:'po-mark','aria-hidden':'true'},Identity({franchise:same??{id:null,name},slot}));
}
export const isYou=(view,id)=>id!=null&&id===view.me;
/** Said after a name on a highlighted row; the highlight says it on screen. */
export const Yours=view=>h('span',{class:'sr-only'},ownOr(view.me,' (you)',' (this team)'));
export const You=view=>h('b',null,ownOr(view.me,'You','This team'));
export const Team=(view,id)=>h('span',{class:'po-team'},Mark(view,id),h('span',null,nameOf(view,id),isYou(view,id)?Yours(view):null));
const joined=(list,one)=>list.length===1?one(list[0]):list.length===2?one(list[0])+' or '+one(list[1]):list.at(-1)-list[0]===list.length-1?one(list[0])+' to '+one(list.at(-1)):list.slice(0,-1).map(one).join(', ')+' or '+one(list.at(-1));
export const placesText=(places,round=1)=>places?joined(places,n=>pickLabel(n,round)):'Not known yet';
const RESULT={championship:{1:'UPS champion',2:'Runner-up'},hawktuah:{1:'Hawktuah Bowl winner',2:'Hawktuah Bowl runner-up'}};
export const rankName=(key,n)=>RESULT[key][n]??ord(n)+(key==='hawktuah'?' in the Hawktuah Bowl':'');
export const ranksText=(key,places)=>{const r=places.map(p=>RANK[p]).sort((a,b)=>a-b);return r.length===1?rankName(key,r[0]):joined(r,ord)+(key==='hawktuah'?' in the Hawktuah Bowl':'');};
export const gameName=g=>g.id==='final'?SIDES[g.side].final:{g1:'Round 1',g2:'Round 1',g3:'Semifinal',g4:'Semifinal',placement:'5th-place game',third:'3rd-place game'}[g.id]??'Bracket game';
/** A game still to be played whose teams come from results that can still change. Round 1 comes from the seeds. */
export const matchupOpen=(view,g)=>['set','noScores'].includes(g.status)&&g.week>view.weeks[0]&&!['g1','g2'].includes(g.id)&&(s=>s.closes&&s.state!=='official')(resultStanding(view.snapshot,g.week-1));
/** Where a game stands, in words. */
export function statusText(view,g){
 if(g.status==='final')return g.official==='official'?'Official':'Unofficial';
 if(g.status==='wait')return 'Set after Week '+(g.week-1);
 return {proj:'If it ended today',live:'Live',noScores:g.week===view.week?'In progress':'Scores not available',set:'Not started'}[g.status]+(matchupOpen(view,g)?' · matchup not official':'');
}
export const Status=(view,g)=>h('span',{class:'po-status po-is-'+(g.status==='final'?g.official:g.status)},statusText(view,g));
/** One line when every finished week is official; otherwise a line a week. */
export function standingLines(view,weeks){
 const all=weeks.map(w=>resultStanding(view.snapshot,w));
 return weeks.length>1&&all.every(r=>r.state==='official')?'Weeks '+weeks[0]+' to '+weeks.at(-1)+' are official. Scoring corrections closed '+dateLabel(all.at(-1).closes*1000)+'.':weeks.map(w=>standingLine(view,w)).join(' ');
}
/** What is known about how firm a week's scores are. Never says official unless the copy was read after corrections closed. */
export function standingLine(view,week){
 const r=resultStanding(view.snapshot,week),read=r.readAt===null?'':'scores read '+dateLabel(r.readAt*1000),closes=dateLabel(r.closes*1000);
 if(r.state==='official')return 'Week '+week+' is official: '+(read?read+', after':'')+' scoring corrections closed '+closes+'.';
 return 'Week '+week+' is unofficial: '+(view.now<r.closes?(read?read+', and ':'')+'scoring corrections close the morning of '+closes+'.':(read?read+', ':'')+'before scoring corrections closed '+closes+'.');
}
export const scoreText=(g,id)=>f1(slotOf(g,id).points)+EN_DASH+f1(against(g,id).points);
export const Section=({id,title,side,children,more=''})=>h('section',{class:('po-sec '+more).trim(),id,'aria-labelledby':id+'-h'},h('div',{class:'po-sec-h'},h('h3',{id:id+'-h'},title),side?h('p',{class:'po-aside'},side):null),children);
export const Note=text=>h('p',{class:'po-note'},text);
