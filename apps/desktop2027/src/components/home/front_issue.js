// UPS Center on Home, as the approved front page (boards f02, f05, f08): the masthead, the lead story, the way in, and what else is in the issue.
// Only published facts: a day and never a made-up hour. An issue's own headline, summary and section notes name owners, so they show to signed-in members only
// (owner names approved 2026-12-29). Signed out, Home shows the issue's number and the section titles reviewed as naming nobody.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {weekdayDateLabel} from '../../format/index.js';
import {issueTitle,headlineOf,latestIssue,FULL_TEXT_NOTE} from '../standings/center_verified.js';
import {articleFor,hasArticle,issueHref} from '../standings/center_reader.js';
import {FeedAge,Picture} from '../standings/center_front.js';
import {articlePicture} from '../../data/center_now.js';
import {teamsPictured} from '../../data/center_words.js';
import {Identity} from '../identity/identity.js';
import {franchiseById} from '../../data/sim_franchises.js';
const link=(text,route)=>h('a',{class:'ulink',href:'#/'+route},text,' ',icon('arrow-right'));
const two=n=>String(n).padStart(2,'0');
/** {kicker, headline}: a playoff preview leads with its own title, any other weekly issue with its first story. */
export function leadOf(i){
 const a=articleFor(i),kicker=a?.kicker??(i.week?'After Week '+i.week:'UPS Center');
 if(a?.headline)return {kicker,headline:a.headline,story:null};
 return i.playoffPreviewWeek||!i.sections.length?{kicker,headline:issueTitle(i),story:null}:{kicker:/lead story|edition/i.test(kicker)?kicker:kicker+' · the lead story',headline:i.sections[0],story:i.sections[0]};
}
/** More teams than this is a table of the league, not a story about somebody. */
export const TEAMS_MOST=6;
/** What the story itself shows: its own picture, or the logos of the few teams it is about. null when it has neither: the generic picture never takes that place. */
export function StoryArt(issue,article){
 const own=articlePicture(issue.id),teams=own?[]:teamsPictured(article);
 return own?h('img',{class:'hstory-pic',src:own.src,alt:own.alt}):teams.length&&teams.length<=TEAMS_MOST?h('div',{class:'hstory-teams','data-n':teams.length},teams.map(id=>Identity({franchise:franchiseById(id),slot:'homeSpotlight'}))):null;
}
/** The publication's name with its own picture, small: the brand is said once and the space goes to the story. */
export function Masthead(center,{right=null,first=false}={}){
 const season=latestIssue(center)?.id.slice(0,4);
 return h('div',{class:'hmast'},Picture('hmast-pic'),h('h2',{id:'home-center-h'},'UPS Center',first?[' ',h('span',{class:'hchip is-info'},'Prioritized by you')]:null),h('span',{class:'muted'},'The UPS weekly publication'+(season?' · '+season+' season':'')),h('span',{class:'hmast-r'},link('Archive','ups-center/archive'),right));
}
/** signedOut: the words stay, and reading it asks for a sign-in. right: controls beside the masthead. */
export function FrontIssue(center,{signedOut=false,onSignIn=null,right=null,bare=false}={}){
 const i=latestIssue(center),{kicker,headline,story}=leadOf(i),a=signedOut?null:articleFor(i),notes=new Map(a?a.sections.map(s=>[s.title,s.note]):[]),titles=a?a.sections.map(s=>s.title):i.sections;
 const read=signedOut&&onSignIn?h('button',{type:'button',class:'ubtn pri',on:{click:e=>onSignIn(e.currentTarget)}},'Sign in to read the issue'):hasArticle(i)?h('a',{class:'ubtn pri',href:issueHref(i)},'Read the issue'):h('span',{class:'muted'},FULL_TEXT_NOTE);
 const dates='Published '+weekdayDateLabel(i.publishedOn)+(i.updatedOn?' · Updated '+weekdayDateLabel(i.updatedOn):'')+(i.readMinutes?' · '+i.readMinutes+' min read':'');
 return [bare?null:Masthead(center,{right}),FeedAge(center),h('div',{class:'hfront'},
  h('article',{class:'hlead'},h('p',{class:'hkicker'},kicker),h('h3',{class:'fline'},headline),a?.dek?h('p',{class:'reading'},a.dek):null,h('p',{class:'muted cap hmeta'},dates,' ',h('span',{class:'htag'},'Editorial')),h('div',{class:'hreader-links'},read,link('Earlier issues','ups-center/archive')),a?StoryArt(i,a):null),
  h('div',{class:'hissue'},h('h3',null,'In this issue'),h('ol',{class:'hcontents is-numbered'},titles.map((t,n)=>h('li',null,h('span',{class:'num hno','aria-hidden':'true'},two(n+1)),h('span',null,h('b',{class:t===story?'is-lead':null},t),notes.get(t)?h('small',{class:'muted'},notes.get(t)):null)))),
   !a&&i.sectionsWithheld?h('p',{class:'muted cap'},i.sectionsWithheld+(i.sections.length?' more in the issue':' sections')):null))];
}
