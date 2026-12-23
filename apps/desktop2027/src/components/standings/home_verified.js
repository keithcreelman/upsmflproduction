import {h} from '../../lib/dom.js';
import {Card} from '../card/card.js';
import {FranchiseCell} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {StatePanel} from '../state/state.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {record,STATE} from '../../format/index.js';
import {TIERS} from '../../core/tier.js';

const count=v=>v==null?STATE.NOT_AVAILABLE:String(v);
const points=v=>v==null?STATE.NOT_AVAILABLE:v.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:2});
const link=(text,route)=>h('a',{class:'ulink',href:'#/'+route},text);
const team=(id,slot)=>FranchiseCell({franchise:franchiseById(id),slot});
const resultLabel=value=>({W:'Win',L:'Loss',T:'Tie'})[value]??STATE.NOT_AVAILABLE;
const badge=()=>h('p',{class:'muted cap'},TIERS.verified.label);
const kv=entries=>h('dl',{class:'ukv'},entries.flatMap(([label,v])=>[h('dt',null,label),h('dd',null,v)]));
const money=v=>Money({value:v});
export const LocalAlertsUnavailable=()=>StatePanel({kind:'unavailable',title:'Live alerts not checked',body:'This snapshot has no live injury, lineup, bid, deadline or required-action checks. An unknown alert count is not zero.'});

export function recordedHomeModel(snapshot,id){
 const rows=snapshot.rows,week=snapshot.throughWeek;
 const standing=rows.find(r=>r.franchiseId===id)??null;
 const roster=snapshot.rosters?.rows?.filter(p=>p.franchiseId===id)??null;
 const contracts=snapshot.contracts?.rows?.filter(p=>p.franchiseId===id)??null;
 const cap=snapshot.contracts?.summaries?.find(r=>r.franchiseId===id)??null;
 const picks=snapshot.draft?.inventory?.filter(p=>p.holderFranchiseId===id)??null;
 const games=snapshot.matchups.filter(g=>g.week===week);
 const mine=games.filter(g=>g.franchiseA===id||g.franchiseB===id).map(g=>{
  const a=g.franchiseA===id;return {opponentId:a?g.franchiseB:g.franchiseA,ownPoints:a?g.pointsA:g.pointsB,opponentPoints:a?g.pointsB:g.pointsA,result:a?g.resultA:g.resultB};
 });
 const lineup=snapshot.playerScores?.lineups?.find(r=>r.franchiseId===id&&r.week===week)??null;
 const market=snapshot.market?.rows??null;
 const upcoming=snapshot.postseason?.upcoming??[],finals=snapshot.postseason?.completed??[];
 const paired=(g,own=g.franchiseA===id)=>({week:g.week,opponentId:own?g.franchiseB:g.franchiseA,ownPoints:(own?g.pointsA:g.pointsB)??null,opponentPoints:(own?g.pointsB:g.pointsA)??null,result:(own?g.resultA:g.resultB)??null});
 const has=g=>g.franchiseA===id||g.franchiseB===id,lastFinal=finals.length?Math.max(...finals.map(g=>g.week)):null;
 return {standing,week,mine,
   seed:snapshot.seeds?.rows.find(r=>r.franchiseId===id)?.seed??null,
   currentWeek:upcoming[0]?.week??null,next:upcoming.filter(has).map(g=>paired(g)),
   postseason:finals.filter(has).map(g=>paired(g)),
   recentWeek:lastFinal??week,recentGames:lastFinal===null?null:finals.filter(g=>g.week===lastFinal&&!has(g)),otherGames:games.filter(g=>g.franchiseA!==id&&g.franchiseB!==id),
   roster:roster?{active:roster.filter(p=>p.rosterStatus==='ROSTER').length,ir:roster.filter(p=>p.rosterStatus==='INJURED_RESERVE').length,taxi:roster.filter(p=>p.rosterStatus==='TAXI_SQUAD').length,total:roster.length}:null,
   expiring:contracts===null||contracts.some(p=>!Number.isInteger(p.endSeason))?null:contracts.filter(p=>p.endSeason===snapshot.season).length,
   grossSalary:cap?.gross?.[0]??null,reportedSalary:cap?.reportedSalary??null,capRoom:cap?.operativeRoom??null,
   starters:lineup?lineup.players.filter(p=>p.status==='starter').length:null,
   picks:picks===null?null:{total:picks.length,year:snapshot.draft.inventory[0]?.year??null,olderDiffers:picks.filter(p=>p.olderRecordDiffers).length},
   moves:snapshot.transactions?.rows.filter(r=>r.kind!=='commissioner').length??null,
   freeAgents:market===null?null:market.length,locked:market===null?null:market.filter(p=>p.locked).length};
}
// The week MFL has open: who you play, with no score because none is recorded, then your latest postseason result or the week off.
function postseasonSpotlight(model,franchise){
 const last=model.postseason.at(-1);
 return Card({id:'spotlight',title:'My matchup · Week '+model.currentWeek,right:link('Open Scores & Schedule','league'),collapse:{locked:true},children:[
  h('div',{dataset:{tier:TIERS.verified.id},class:'h-recorded'},badge(),
   h('div',{class:'hmatch-board'},
    h('div',{class:'hmatch-own'},FranchiseCell({franchise,slot:'homeSpotlight'}),h('strong',null,model.seed?'Seed '+model.seed:STATE.NOT_AVAILABLE),h('span',{class:'muted cap'},'Not played yet')),
    h('div',{class:'hmatch-opponents'},model.next.map(g=>h('div',{class:'hmatch-opponent'},
     h('div',{class:'hmatch-opponent-name'},team(g.opponentId,'matchupBand'),h('small',{class:'muted'},'Week '+g.week+' opponent')))))),
   h('p',null,last?'Week '+last.week+': '+resultLabel(last.result)+', '+points(last.ownPoints)+' to '+points(last.opponentPoints)+' against '+franchiseById(last.opponentId).name:'No matchup recorded for your franchise in Week '+model.recentWeek+'.'),
   h('p',{class:'muted cap'},'Pairing as MFL listed it. No live scores or projections are connected.'))]});
}
export function RecordedHomeSpotlight(model,franchise){
 if(model.next?.length)return postseasonSpotlight(model,franchise);
 const own=model.mine[0]?.ownPoints??null;
 return Card({id:'spotlight',title:'My matchups · Week '+model.week,right:link('Open Game Day','game-day'),collapse:{locked:true},children:[
  h('div',{dataset:{tier:TIERS.verified.id},class:'h-recorded'},badge(),
   h('div',{class:'hmatch-board'},
    h('div',{class:'hmatch-own'},FranchiseCell({franchise,slot:'homeSpotlight'}),h('strong',{class:'hmatch-own-score num'},points(own)),h('span',{class:'muted cap'},'Recorded final score')),
    h('div',{class:'hmatch-opponents'},model.mine.map(g=>h('div',{class:'hmatch-opponent'},
     h('div',{class:'hmatch-opponent-name'},team(g.opponentId,'matchupBand'),h('small',{class:'muted'},resultLabel(g.result))),
     h('div',{class:'hmatch-opponent-score'},h('strong',{class:'num'},points(g.opponentPoints)),h('small',{class:'muted'},'Recorded final score')))))),
   h('p',{class:'muted cap'},'Last completed regular-season week in the snapshot. No live scores, playoff outcomes or projections.'))]});
}
export function RecordedHomeSnapshot(m,season){
 return [h('div',{dataset:{tier:TIERS.verified.id},class:'h-recorded'},badge(),
   kv([...(m.seed?[['Seed',m.seed]]:[]),['Regular-season record',m.standing?record(m.standing.wins,m.standing.losses,m.standing.ties):STATE.NOT_AVAILABLE],
    ['Season points scored',points(m.standing?.pointsFor)],['Recorded gross salary',money(m.grossSalary)],['Reported MFL salary',money(m.reportedSalary)],
    ['Operative cap room',Money({value:m.capRoom,unknown:'notVerified'})],
    ['Contracts ending after '+season,count(m.expiring)],['Active roster',count(m.roster?.active)],['IR',count(m.roster?.ir)],['Taxi',count(m.roster?.taxi)],
    ['Recorded starters · Week '+m.week,count(m.starters)]]),
   h('p',{class:'muted cap'},'Gross salary and reported salary are distinct recorded figures; relief and adjustments are not reconciled. Current lineup eligibility and tag candidates are not verified.'),
   link('Open Front Office','front-office'),
   h('section',{class:'hsub'},h('h3',null,'Draft assets'),
    kv([['Recorded picks · Rounds 1–5',count(m.picks?.total)],['Different from earlier report',count(m.picks?.olderDiffers)]]),
    h('p',{class:'muted cap'},'Recorded inventory only. Official slots and Round 6 remain unverified.'),link('Open Rookie Draft','rookie-draft')),
   h('section',{class:'hsub'},h('h3',null,'Market'),
    kv([['Listed free agents',count(m.freeAgents)],['Recorded locked',m.freeAgents&&m.locked===m.freeAgents?'All of them, when recorded':count(m.locked)]]),
    h('p',{class:'muted cap'},'Live waiver window, bid status and eligibility are not checked.'),link('Open Market','market')))];
}
export function RecordedHomePulse(m){
 return [h('div',{dataset:{tier:TIERS.verified.id},class:'h-recorded'},badge(),
  h('p',{class:'muted cap'},'Other completed Week '+m.recentWeek+' matchups'),
  h('ul',{class:'ulist'},(m.recentGames??m.otherGames).map(g=>h('li',null,h('span',null,team(g.franchiseA),' ',h('b',{class:'num'},points(g.pointsA)),h('small',null,team(g.franchiseB),' ',h('b',{class:'num'},points(g.pointsB)))),h('span',{class:'muted cap'},resultLabel(g.resultA)+' / '+resultLabel(g.resultB))))),
  h('p',{class:'muted cap'},m.moves?m.moves.toLocaleString('en-US')+' recorded moves this season are in League, under Transactions.':'League activity and transaction feed not connected.'),link('Open League','league'))];
}
