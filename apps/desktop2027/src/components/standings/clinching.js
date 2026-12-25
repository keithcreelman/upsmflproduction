// Who has clinched a playoff spot, a division or a first-round bye, and who is out, worked out from the games still to play.
// While games are left, a team is "in" or "out" only when that holds in every way the season could still end (clinch_core.js). It can only be late, never
// wrong: a tie that could still happen counts as undecided. Once the last week is final the league's own tie steps decide (docs/league_context_v1.md, F.1),
// and where those steps stop, this says the place is tied and guesses nothing.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseName} from '../league/preview.js';
import {Mark,go} from '../league/parts.js';
import {allGames,fname,hasSchedule,isFinal,lastFinalWeek,lastRegular,pointsOf,seasonRows} from '../league/season_model.js';
import {divisions} from '../game_day/week_model.js';
import {plural} from '../../format/index.js';
import {analyze} from './clinch_core.js';
const BYES=2,WILD_CARDS=2,zero=()=>({w:0,l:0,t:0}),half=r=>2*r.w+r.t,add=(r,d)=>{r[d>0?'w':d<0?'l':'t']++;};
/** Every team's record, division record, All-Play and points after some weeks. */
function table({teams,scores,pairings},through){
 const of=new Map(teams.map(t=>[t.id,{id:t.id,division:t.division,record:zero(),own:zero(),allPlay:zero(),points:0,vs:new Map()}])),list=[...of.values()];
 for(let w=1;w<=through;w++){
  for(const a of list){const mine=scores.get(a.id)[w-1];a.points+=Math.round(mine*100);for(const b of list)if(a!==b)add(a.allPlay,mine-scores.get(b.id)[w-1]);}
  for(const [week,x,y] of pairings??[])if(week===w)for(const [a,b] of [[of.get(x),of.get(y)],[of.get(y),of.get(x)]]){
   const d=scores.get(a.id)[w-1]-scores.get(b.id)[w-1];add(a.record,d);if(a.division!=null&&a.division===b.division)add(a.own,d);if(!a.vs.has(b.id))a.vs.set(b.id,zero());add(a.vs.get(b.id),d);}
 }
 return list;
}
const share=r=>{const n=r.w+r.l+r.t;return n?half(r)/(2*n):.5;},level=(x,y)=>Math.abs(x-y)<1e-9;
/** The teams tied for the best place in a group once every step has been tried. A step returns a number for each team, or null when it can't be used. */
function best(group,steps){
 let left=group;
 for(const step of steps){if(left.length<2)break;const v=left.map(t=>step(t,left));if(v.includes(null))return left;const top=Math.max(...v);left=left.filter((_,i)=>level(v[i],top));}
 return left;
}
// The league has never said how head-to-head counts for three or more level teams, so it settles two only.
const headToHead=(t,group)=>group.length>2?null:share(t.vs.get(group.find(x=>x!==t).id)??zero());
const DIVISION=[t=>share(t.record),t=>share(t.own),headToHead,t=>t.points,t=>share(t.allPlay)],WILD=[t=>share(t.allPlay),t=>t.points,headToHead],BYE=[t=>share(t.allPlay),t=>t.points];
/** Who takes the first n places of a pool: {sure, tied}. tied: the teams level for the last of them, when no step parts them. */
function firstOf(pool,n,steps){
 let rest=[...pool];const sure=[];
 while(sure.length<n&&rest.length){const top=best(rest,steps);if(sure.length+top.length>n)return {sure,tied:top};sure.push(...top);rest=rest.filter(t=>!top.includes(t));}
 return {sure,tied:[]};
}
/** The finished regular season, by the league's own steps. */
function settled(list){
 const named=[...new Set(list.map(t=>t.division))].map(d=>best(list.filter(t=>t.division===d),DIVISION)),out=new Map(list.map(t=>[t.id,{spot:new Set(),division:new Set(),bye:new Set(),with:new Set()}]));
 const choices=named.reduce((all,c)=>all.flatMap(a=>c.map(t=>[...a,t])),[[]]);
 for(const winners of choices){
  const byes=firstOf(winners,BYES,BYE),wild=firstOf(list.filter(t=>!winners.includes(t)),WILD_CARDS,WILD);
  for(const t of list){
   const o=out.get(t.id),won=winners.includes(t),say=(set,{sure,tied},can=true)=>{set.add(!can?'out':sure.includes(t)?'in':tied.includes(t)?'tied':'out');if(can&&tied.includes(t))for(const x of tied)if(x!==t)o.with.add(x.id);};
   o.division.add(won?'in':'out');say(o.bye,byes,won);if(won)o.spot.add('in');else say(o.spot,wild);
  }
 }
 for(const c of named)if(c.length>1)for(const t of c)for(const x of c)if(x!==t)out.get(t.id).with.add(x.id);
 const one=set=>set.size===1?[...set][0]:'tied';
 return new Map([...out].map(([id,o])=>[id,{spot:one(o.spot),division:one(o.division),bye:one(o.bye),with:[...o.with]}]));
}
/** {teams:[{id,division}], scores: Map id -> [points by week], pairings:[[week,a,b]] for the whole regular season or null, last} after some of its weeks.
 *  -> Map id -> {spot, division, bye, with}. Each of the three is 'in', 'out', 'open' (games can still change it) or 'tied' (over, and no step settles it). */
export function clinching(season,through){
 const {teams,pairings,last}=season,list=table(season,through),placed=teams.every(t=>t.division!=null);
 if(through>=last)return placed&&pairings?settled(list):null;
 if(!placed)return null;
 const games=pairings&&Object.fromEntries(teams.map(t=>[t.id,pairings.filter(([,a,b])=>a===t.id||b===t.id).length]));
 const found=analyze({teams:list.map(t=>({fid:t.id,division:t.division,h2h:t.record,ap:t.allPlay})),h2hGames:games,apGamesLeft:(last-through)*(teams.length-1),byes:BYES,wildCards:WILD_CARDS});
 if(found.status!=='ok'||found.disagreements.length)return null;
 const said=(yes,no)=>yes?'in':no?'out':'open';
 return new Map(teams.map(t=>{const f=found.byFid[t.id];return [t.id,{spot:said(f.x,f.e),division:said(f.y,f.divOut),bye:said(f.z,f.byeOut),with:[]}];}));
}
/** The same, week by week: {through, last, now: Map, weeks: Map id -> {spot, division, bye}: the first week each was settled}. */
export function clinchingByWeek(season,through){
 const kinds=['spot','division','bye'],weeks=new Map(season.teams.map(t=>[t.id,{}]));let now=null;
 for(let w=1;w<=through;w++){now=clinching(season,w);if(!now)return null;for(const [id,s] of now)for(const k of kinds)if(s[k]==='in'||s[k]==='out')weeks.get(id)[k]??=w;}
 return {through,last:season.last,now,weeks};
}
/** This season as clinching() reads it. null when the divisions, a score or the games still to play aren't known here. league: the live league read, if there is one. */
export function seasonFor(snapshot,league=null){
 const last=lastRegular(snapshot),through=Math.min(lastFinalWeek(snapshot),last),parts=divisions(snapshot,league),ids=snapshot.rows.map(r=>r.franchiseId);if(!parts||!last||!snapshot.postseason&&!hasSchedule(snapshot))return null;   // without a schedule nobody can say how many games are left
 const games=allGames(snapshot).filter(g=>g.week<=last),scores=new Map(ids.map(id=>[id,[]]));
 for(let w=1;w<=last;w++){
  const on=games.filter(g=>g.week===w);if(ids.some(id=>!on.some(g=>g.franchiseA===id||g.franchiseB===id)))return null;   // a week without everyone's games is not a whole schedule
  if(w<=through&&isFinal(snapshot,w))for(const id of ids){const v=pointsOf(on.find(g=>g.franchiseA===id||g.franchiseB===id),id);if(!Number.isFinite(v))return null;scores.get(id).push(v);}
 }
 return {through,season:{teams:ids.map(id=>({id,division:parts.find(p=>p.ids.includes(id)).name})),scores,pairings:games.map(g=>[g.week,g.franchiseA,g.franchiseB]),last}};
}
const WORDS={spot:{in:'Clinched',out:'Eliminated'},division:{in:'Won',out:'Out'},bye:{in:'Clinched',out:'Out'}};
function Cell(s,week,kind){
 if(s[kind]==='open')return h('span',{class:'muted'},'Still open');
 if(s[kind]==='tied')return h('span',null,h('b',null,'Tied'),h('small',{class:'gd-block muted'},'Not settled by the rules'));
 return h('span',{class:s[kind]==='in'?'lg-in':null},s[kind]==='in'?h('b',null,WORDS[kind].in):WORDS[kind].out,h('small',{class:'gd-block muted'},'after Week\u00a0'+week));
}
/** Clinched and eliminated, with the week each was settled. */
export function Clinching(snapshot,viewingId,{league=null}={}){
 const head=h('h3',null,'Clinched and eliminated ',Mark('calculated')),from=seasonFor(snapshot,league),box=(...body)=>h('section',{class:'hp lg-clinch',id:'clinching'},head,...body);
 if(!from)return box(h('p',{class:'muted'},'Not available here. It needs the divisions and every game still to play.'));
 if(!from.through)return box(h('p',{class:'muted'},'This starts when Week 1 is final.'));
 const found=clinchingByWeek(from.season,from.through);if(!found)return box(h('p',{class:'muted'},'Not available here: the two ways of working it out don’t agree, so neither is shown.'));
 const left=found.last-found.through,over=!left,rank=seasonRows(snapshot),order=over&&snapshot.seeds?rank:[...rank].sort((a,b)=>b.allPlayPct-a.allPlayPct),tied=[...found.now].filter(([,s])=>s.with.length);
 const column=(key,label)=>({key,label,render:r=>Cell(found.now.get(r.franchiseId),found.weeks.get(r.franchiseId)[key],key)});
 return box(h('p',{class:'muted'},over?'The regular season is over. This is when each place was settled, going by the games that were left at the time.':'Through Week '+found.through+', with '+plural(left,'week')+' of the regular season left.'),
  DataTable({caption:'Clinched and eliminated',tableClass:'dt-text lg-clinched',rows:order,mineKey:r=>r.franchiseId===viewingId,columns:[{key:'franchiseId',label:'Franchise',id0:true,render:r=>FranchiseName(snapshot,r.franchiseId,viewingId)},column('spot','Playoff spot'),column('division','Division'),column('bye','First-round bye')]}),
  tied.length?h('ul',{class:'lg-steps'},tied.map(([id,s])=>h('li',null,h('b',null,fname(id)),' is level with '+s.with.map(fname).join(' and ')+' on every step this page can check. The place is the commissioner’s to settle.'))):null,
  h('p',{class:'muted cap'},'“Clinched” and “Eliminated” appear only when no result still to come could change them. A tie that could still happen counts as open, so a place can be safe a little before this says so. ',go('How seeding works','rules-help/standings')));
}
