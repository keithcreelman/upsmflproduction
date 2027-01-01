// The franchise preview: a short look at one team beside the page, from any franchise name in League. The full page and the trade builder are one step on.
import {h} from '../../lib/dom.js';
import {openDialog} from '../dialog/dialog.js';
import {FranchiseCell} from '../cell/cell.js';
import {Identity} from '../identity/identity.js';
import {sectionHref} from '../kit/kit.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {LEAGUE_HISTORY} from '../../data/league_history.js';
import {PAST_SEASONS} from '../../data/past_seasons.js';
import {withOwnerNames} from '../../data/owner_names.js';
import {record} from '../../format/index.js';
import {HeadToHead} from '../game_day/matchup.js';
import {seasonRows,pathOf,currentWeek,firstRoundHolder,isFinal,weekState,fname} from './season_model.js';
import {careers,franchiseOwners,rivalries,yearsText,pairedSeasons} from './history_model.js';
import {people,hasNames} from './people.js';
import {Mark,pairs} from './parts.js';
/** Past seasons for every page: with owners' names while a league member is signed in and this site's server gave them. */
export const pastSeasons=()=>LEAGUE_HISTORY??withOwnerNames(PAST_SEASONS);
/** The person who has this franchise now, or null when the ownership record has none: {career, person, since, earlier}. since: the first season of their present run with this
 *  franchise. earlier: their UPS seasons before that, with another team or before a break. */
export function ownerNow(history,id){
 const career=careers(history).find(c=>c.owner.now===id);if(!career)return null;
 const run=franchiseOwners(history).find(f=>f.id===id)?.runs.at(-1);
 const since=run?.owner===career.owner.id&&run.to===history.through?run.from:history.season;return {career,person:people(history).get(career.owner.id),since,earlier:career.rows.map(r=>r.season).filter(y=>y<since)};
}
/** "since 2011 · in UPS since 2010": the franchise first, and the league only when that is another year. An owner who left and came back wasn't here in between, so the earlier years are named. */
export const ownerSince=({since,earlier:e})=>'since '+since+(!e.length?'':e.length===since-e[0]?' · in UPS since '+e[0]:' · also in UPS '+yearsText(e));
export const share=n=>n==null?'Not available':n===1?'1.000':n.toFixed(3).slice(1);
/** Where a team's playoff game stands this week, in words. */
export function thisWeek(snapshot,id){
 const week=currentWeek(snapshot),path=pathOf(snapshot,id),g=path?.games.find(g=>g.week===week);if(!path)return null;
 if(!g)return {week,text:path.seed<=2&&week===snapshot.throughWeek+1?'Round 1 bye':'No game'};
 const me=g.slots.find(s=>s.franchiseId===id),them=g.slots.find(s=>s!==me),who=them.pending??fname(them.franchiseId);
 if(me.points==null||them.points==null)return {week,text:'plays '+who};
 const score=me.points.toFixed(1)+' to '+them.points.toFixed(1),state=weekState(snapshot,week)==='on'&&!isFinal(snapshot,week)?' · in progress':'';
 return {week,text:(state?me.points===them.points?'level with ':me.points>them.points?'leads ':'trails ':me.result==='W'?'beat ':me.result==='L'?'lost to ':'tied ')+who+' '+score+state};
}
export function TaleOfTheTape(snapshot,id,other,opener){
 openDialog({title:'Tale of the Tape: '+fname(id)+' and '+fname(other),size:'large',returnFocus:opener,body:HeadToHead(snapshot,id,other),actions:[{label:'Close'}]});
}
const headToHead=(history,mine,theirs)=>mine&&theirs?rivalries(history,mine.career.owner.id).find(r=>r.owner.id===theirs.career.owner.id)??null:null;
export function openFranchisePreview(snapshot,id,me,opener){
 const r=seasonRows(snapshot).find(x=>x.franchiseId===id),history=pastSeasons(),owner=ownerNow(history,id),mine=ownerNow(history,me),now=thisWeek(snapshot,id),holder=firstRoundHolder(snapshot,id),met=id===me?null:headToHead(history,mine,owner);
 const page=sectionHref('league','Franchises')+'/'+id,api={};
 const to=(text,href,cls='')=>h('a',{class:'ubtn'+cls,href,on:{click:()=>api.dialog.close('go')}},text);
 api.dialog=openDialog({title:fname(id),returnFocus:opener,actions:[{label:'Close'}],body:h('div',{class:'fv'},
  h('div',{class:'fv-head'},Identity({franchise:franchiseById(id),slot:'homeSpotlight'}),h('p',null,[r.detail?'Division '+r.detail.division:null,r.seed?'seed '+r.seed:null].filter(Boolean).join(' · '),owner?h('span',null,(hasNames(history)?'Owner '+owner.person.name:'Same owner')+' '+ownerSince(owner)):null)),
  pairs([[[snapshot.season+' record ',Mark('official')],record(r.wins,r.losses,r.ties)+(r.detail?' · division '+record(r.detail.divisionWins,r.detail.divisionLosses,r.detail.divisionTies):'')],['All-Play',record(r.allPlayWins,r.allPlayLosses,r.allPlayTies)+' · '+share(r.allPlayPct)],
   ['Points scored',r.pointsFor.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})],now?['Week '+now.week,now.text]:null,
   owner?['Owner’s titles',owner.career.titles.length?owner.career.titles.length+' · '+yearsText(owner.career.titles):'None']:null,
   met?['Head-to-head against you',[record(...met.regular),h('small',null,' regular season, '+yearsText(pairedSeasons(history))+' only')]]:null,
   [(snapshot.season+1)+' first-round pick',holder==null?'Holder not recorded':holder===id?'Own pick':h('span',{class:'lg-with'},'Held by ',FranchiseCell({franchise:franchiseById(holder)}))]]),
  h('div',{class:'fv-go'},to('Full franchise page',page,' pri'),to('Roster, read-only',page+'/roster'),id===me?null:h('button',{type:'button',class:'ubtn',on:{click:()=>{api.dialog.close('tape');TaleOfTheTape(snapshot,me,id,opener);}}},'Tale of the Tape'),id===me?null:to('Propose a trade in Market',sectionHref('market','Trade war room'))),
  h('p',{class:'muted cap'},'Trades are made in Market’s Trade War Room, not here.'))});
 return api.dialog;
}
/** A franchise name that opens the preview. */
export const FranchiseName=(snapshot,id,me)=>h('button',{type:'button',class:'fr-open',on:{click:e=>openFranchisePreview(snapshot,id,me,e.currentTarget)}},FranchiseCell({franchise:franchiseById(id)}));
