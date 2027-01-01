// UPS Center as it is published now. The build holds a copy of every issue out on the day it was made; the connected site also asks, through its own server, for the
// league's published list and for any issue newer than that copy, so an issue shows here the same day with no new build. Drafts never get past that server.
// When the list can't be read, the last one that could stays, with its time. An issue's words name owners, so nobody signed in means no words.
import {CENTER_ARTICLES} from './center_articles.js';
import {readPublished,checkIssue,pictureOf,ART_MOST} from './center_words.js';
import {SIM_FRANCHISES} from './sim_franchises.js';
import {whose} from '../core/whose.js';
import {etDay} from '../live/when.js';
import {leagueNow} from '../live/league_clock.js';
const AGAIN_MS=10*60000,KEEP=3,ID=/^[a-z0-9][a-z0-9-]{2,60}$/;
let read=new Map(),joined=null,art=null;
/** Every issue whose words can be shown to the person here now: { issues: [...] }, or null. */
export function centerArticles(){
 if(whose()==='')return null;                      // this copy has a sign-in and nobody is signed in
 if(!read.size)return CENTER_ARTICLES;
 return joined??={issues:[...read.values().map(r=>r.article),...(CENTER_ARTICLES?.issues??[]).filter(a=>!read.has(a.id))]};
}
/** The picture on UPS Center's own front page, once read. Signed-in members only: it shows owners' names. */
export const centerPicture=()=>whose()===''?null:art;
/** One issue's own picture, { src, alt }, when it has one and it has been read here. Signed-in members only, like its words. */
export const articlePicture=id=>whose()===''?null:read.get(id)?.picture??null;
const safePicture=p=>p&&typeof p.alt==='string'&&typeof p.src==='string'&&p.src.length<=ART_MOST&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.src)?{src:p.src,alt:p.alt}:null;
/** Which team a logo in an issue belongs to, by today's team name. */
export const crestOf=alt=>{const name=/^(.+?) logo$/i.exec(String(alt).trim())?.[1].toLowerCase();return SIM_FRANCHISES.find(f=>f.name.toLowerCase()===name)?.id??null;};
const DATE=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
/** One row of the published list as the pages use it, or null. Unknown kinds are kept as a feature of their own. */
function rowOf(a){
 const at=DATE(a?.publishedAt),up=DATE(a?.updatedAt);if(!ID.test(a?.id??'')||at===null)return null;
 const weekly=/^(\d{4})-wk(\d\d)-ups-center$/.exec(a.id),team=/^\d{4}-team-(00(?:0[1-9]|1[0-2]))$/.exec(a.id),publishedOn=etDay(at),updatedOn=up!==null&&up>at?etDay(up):publishedOn;
 return {id:a.id,kind:weekly?'weekly':team?'team':/^\d{4}-season-forecast$/.test(a.id)?'forecast':'feature',week:weekly?Number(weekly[2]):Number.isInteger(a.week)&&a.week>0?a.week:null,playoffPreviewWeek:null,franchiseId:team?team[1]:null,
  publishedOn,updatedOn:updatedOn===publishedOn?null:updatedOn,readMinutes:Number.isInteger(a.readMinutes)&&a.readMinutes>0?a.readMinutes:null,sections:[],sectionsWithheld:Number.isInteger(a.sections)?a.sections:0,season:Number(a.season)||Number(a.id.slice(0,4)),at,stamp:String(a.contentHash??a.updatedAt??'')};
}
const ORDER={weekly:0,forecast:1,team:2,feature:3};
const byKind=(a,b)=>ORDER[a.kind]-ORDER[b.kind]||(a.kind==='weekly'?b.season-a.season||b.week-a.week:a.kind==='team'?a.id.localeCompare(b.id):b.at-a.at);
/** The list laid over the build's own: a row the build already has, unchanged since, keeps the build's reviewed details. */
export function listOver(center,list,readAt){
 const rows=list.map(rowOf).filter(Boolean);if(!rows.some(r=>r.kind==='weekly'))return null;
 const had=new Map((center?.issues??[]).map(i=>[i.id,i])),same=(i,r)=>i&&i.publishedOn===r.publishedOn&&(i.updatedOn??null)===r.updatedOn;
 return {snapshotDate:etDay(readAt),issues:rows.sort(byKind).map(r=>{const {season,...row}=r,i=had.get(r.id);return same(i,r)?{...i,at:r.at,stamp:r.stamp}:row;})};
}
/**
 * ask: { list(), issue(id), picture() } → the server's answers, or null when this copy can't ask. keep: { get(), set(v) }, this owner's own place in the browser.
 * built: the build's own list. onNew() after something changed.
 */
export function createLiveCenter({ask=null,keep=null,built=null,onNew=()=>{},now=leagueNow}){
 let list=null,readAt=null,asked=-Infinity,failed=false,running=null,again=false,shown=null;const tried=new Map();
 const known=new Map((built?.issues??[]).map(i=>[i.id,i])),center=()=>shown??built;
 const put=(rows,at)=>{const next=listOver(built,rows,at);if(!next)return false;list=rows;readAt=at;shown=next;return true;};
 const held=(id,stamp,article,picture=null)=>{read.set(id,{stamp,article,picture:safePicture(picture)});joined=null;};
 const wants=()=>center().issues.filter(i=>i.stamp!==undefined&&(known.get(i.id)?known.get(i.id).updatedOn!==i.updatedOn||known.get(i.id).publishedOn!==i.publishedOn:true)&&read.get(i.id)?.stamp!==i.stamp&&tried.get(i.id)!==i.stamp).sort((a,b)=>b.at-a.at);
 function save(){if(!keep||!whose()||!list)return;const at=id=>center().issues.find(i=>i.id===id)?.at,newest=[...read].filter(([id])=>at(id)!==undefined).sort(([a],[b])=>at(b)-at(a)).slice(0,KEEP);keep.set({readAt,list,read:newest.map(([id,r])=>[id,r.stamp,r.article,r.picture])});}
 function restore(){
  if(!keep||!whose())return;let k=null;try{k=keep.get();}catch{/* nothing usable */}
  if(!k||!Array.isArray(k.list)||!Number.isFinite(k.readAt))return;
  const had=read.size;let fresh=false;if(readAt===null||k.readAt>readAt)fresh=put(k.list,k.readAt);
  for(const r of Array.isArray(k.read)?k.read:[])try{checkIssue(r[2]);if(r[2].id===r[0]&&!read.has(r[0]))held(r[0],r[1],r[2],r[3]);}catch{/* read again below */}
  if(fresh||read.size>had)onNew();
 }
 async function run(force){
  if(force||now()-asked>=AGAIN_MS){
   asked=now();let got=null;try{got=await ask.list();}catch{/* the last list stays */}
   const was=failed,before=JSON.stringify(list);failed=!(got?.ok===true&&Array.isArray(got.issues)&&put(got.issues,now()));
   if(failed!==was||JSON.stringify(list)!==before)onNew();
  }
  if(whose()&&list){
   if(!art)try{const p=await ask.picture();if(p?.ok===true&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.picture))art=p.picture;}catch{/* the page has its own heading */}
   for(const i of wants()){
    if(!whose())break;
    try{
     const got=await ask.issue(i.id);if(got===null)break;             // no answer: tried again next time
     if(got.ok!==true||got.entry?.id!==i.id){tried.set(i.id,i.stamp);continue;}
     try{held(i.id,i.stamp,readPublished(got.html,got.entry,{crest:crestOf}),pictureOf(got.html,crestOf));}catch{tried.set(i.id,i.stamp);}
     onNew();
    }catch{break;}
   }
   save();
  }
 }
 return {
  /** The snapshot with UPS Center as it stands. feed: 'live', 'kept' (the last list read, because the newest try failed) or 'built' (this copy's own, for the same reason). */
  on(snapshot){if(!snapshot||!ask)return snapshot;const c=center();if(!c)return snapshot;return {...snapshot,center:{...c,feed:failed?(readAt===null?'built':'kept'):readAt===null?null:'live',readAt}};},
  /** Asks again when the last answer is old enough, or somebody has just signed in. */
  ask({force=false}={}){
   if(!ask||!built)return Promise.resolve();
   if(running){again=again||force;return running;}
   restore();running=run(force).catch(()=>{}).finally(()=>{running=null;if(again){again=false;this.ask();}});return running;
  },
 };
}
/** For tests: as if the page had just opened. */
export const forgetCenter=()=>{read=new Map();joined=null;art=null;};
