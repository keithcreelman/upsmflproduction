// Standings from the recorded season. Seed, record rank and All-Play rank are three separate orders and are never merged.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { FranchiseCell } from '../cell/cell.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { record, EN_DASH } from '../../format/index.js';
import { TIERS } from '../../core/tier.js';
import { seasonRows, rankLabel, fname } from '../league/season_model.js';
import { Brackets } from '../league/brackets.js';
import { standingsLine, resultsLine } from './as_of.js';
const points=n=>n==null?'Not available':n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});
const share=n=>n==null?'Not available':n===1?'1.000':n.toFixed(3).slice(1);
const said=(...text)=>h('p',{class:'muted reading'},...text);
export const STANDINGS_VIEWS=Object.freeze(['Overall','Divisions','All-Play','Weekly','Playoff picture']);
export const SIDES=Object.freeze(['UPS Championship','Hawktuah Bowl']);
// Seeds come with the snapshot (scripts/lib/seeds_snapshot.mjs). Without them the rows keep franchise-ID order and claim no ranking.
export function standingsRows(snapshot){
  const seeds=snapshot.seeds;
  if(!seeds)return snapshot.rows;
  const byId=new Map(snapshot.rows.map(r=>[r.franchiseId,r]));
  return seeds.rows.map(s=>({...byId.get(s.franchiseId),...s}));
}
const PLACES={bye:'Division winner · bye',divisionWinner:'Division winner',wildCard:'Wild card'};
/** How the franchise entered the brackets. Null when the seeding detail is not in the build. */
export const placeLabel=r=>!r.detail?null:PLACES[r.detail.place]??(r.order<=8?'Round 1 bye':'Round 1');
const move=n=>!n?EN_DASH:h('span',{class:n>0?'lg-up':'lg-down'},(n>0?'▲':'▼')+Math.abs(n),h('span',{class:'sr-only'},n>0?' up':' down'));
const COLUMNS={
  order:{key:'order',label:'Playoff seed',sortable:true,render:r=>h('b',null,r.seed)},
  recordRank:rows=>({key:'recordRank',label:'Record rank',num:true,sortable:true,render:r=>rankLabel(rows,'recordRank',r)}),
  allPlayRank:rows=>({key:'allPlayRank',label:'All-Play rank',num:true,sortable:true,render:r=>rankLabel(rows,'allPlayRank',r)}),
  team:{key:'franchiseId',label:'Franchise',id0:true,sortable:true,sortValue:r=>fname(r.franchiseId),render:r=>FranchiseCell({franchise:franchiseById(r.franchiseId)})},
  division:{key:'division',label:'Division',sortable:true,sortValue:r=>r.detail?.division,render:r=>r.detail?'Division '+r.detail.division:null},
  record:{key:'recordPct',label:'Record',num:true,sortable:true,render:r=>record(r.wins,r.losses,r.ties)},
  divisionRecord:{key:'divisionRecord',label:'Div. record',num:true,render:r=>r.detail?record(r.detail.divisionWins,r.detail.divisionLosses,r.detail.divisionTies):null},
  allPlay:{key:'allPlayWins',label:'All-Play',num:true,sortable:true,render:r=>record(r.allPlayWins,r.allPlayLosses,r.allPlayTies)},
  allPlayPct:{key:'allPlayPct',label:'All-Play %',num:true,sortable:true,render:r=>h('b',null,share(r.allPlayPct))},
  pointsFor:{key:'pointsFor',label:'Points scored',num:true,sortable:true,render:r=>points(r.pointsFor)},
  perWeek:{key:'perWeek',label:'Pts / week',num:true,sortable:true,render:r=>points(r.perWeek)},
  pointsAgainst:{key:'pointsAgainst',label:'Avg opponent',num:true,sortable:true,render:r=>points(r.pointsAgainst)},
  totalAgainst:{key:'totalAgainst',label:'Points against',num:true,sortable:true,render:r=>points(r.totalAgainst)},
  margin:{key:'margin',label:'Avg margin',num:true,sortable:true,render:r=>(r.margin>0?'+':r.margin<0?'−':'')+Math.abs(r.margin).toFixed(1)},
  move:{key:'move',label:'Move',num:true,sortable:true,render:r=>move(r.move)},
  status:{key:'status',label:'Status',render:r=>h('span',{class:'state'+(r.detail?.place==='bye'?' lg-bye':'')},placeLabel(r))}};
const STEP={overall:'overall record',points_for:'points scored',head_to_head:'their games against each other',bye_requires_division_title:'a bye needs a division title',division_winner_in_field:'division winners keep a place in the top six'};
/** The seeding steps in plain words, with this season's teams in them. */
export function WhyThisOrder(rows,season){
  const place=p=>rows.filter(r=>r.detail.place===p),list=xs=>xs.map(r=>fname(r.franchiseId)+' '+share(r.allPlayPct)).join(', '),beyond=rows.filter(r=>r.detail.belowBecause&&r.detail.belowBecause!=='all_play');
  return h('section',null,h('h3',null,'Why this order'),h('ol',{class:'lg-steps'},
    h('li',null,h('b',null,'Seeds 1 and 2, with the byes: '),'the two division winners with the best All-Play % ('+list(place('bye'))+').'),
    h('li',null,h('b',null,'Wild cards: '),'the two best All-Play % marks among teams that did not win a division ('+list(place('wildCard'))+').'),
    h('li',null,h('b',null,'Seeds 3 to 6: '),'All-Play %, then points scored, then head-to-head. A division title gives no extra credit here.'),
    h('li',null,h('b',null,'H1 to H6: '),'the other six teams by All-Play %, then overall record.')),
    beyond.length?h('ul',{class:'lg-steps'},beyond.map(r=>h('li',null,h('b',null,fname(r.franchiseId)+' ('+r.seed+'): '),'placed by '+STEP[r.detail.belowBecause]+'.'))):said('In '+season+', All-Play % settled every place. No tiebreaker was needed.'));
}
function DivisionWinners(rows){
  return h('section',null,h('h3',null,'Division winners'),h('ul',{class:'lg-lines'},rows.filter(r=>r.detail.divisionRank===1).sort((a,b)=>a.detail.division<b.detail.division?-1:1).map(r=>h('li',null,h('span',{class:'muted'},'Division '+r.detail.division),h('span',null,FranchiseCell({franchise:franchiseById(r.franchiseId)}),' ',h('span',{class:'num'},record(r.wins,r.losses,r.ties)))))));
}
const Calculated=(through)=>h('section',null,h('h3',null,'How these are calculated'),h('ul',{class:'lg-steps'},
  h('li',null,h('b',null,'Record rank and All-Play rank: '),'each ranks all twelve teams on its own. Level teams share a rank, marked T.'),
  h('li',null,h('b',null,'All-Play: '),'each week’s score against every other team’s score that week.'),
  h('li',null,h('b',null,'Points scored: '),'one score a week for '+through+' weeks. Teams play two or three opponents most weeks, so records have more games than weeks.'),
  h('li',null,h('b',null,'Avg opponent: '),'the average score of every opponent faced, one for each matchup.'),
  through>1?h('li',null,h('b',null,'Move: '),'change in All-Play rank from Week '+(through-1)+' to Week '+through+'.'):null));
function weekly(rows,through,mineKey){
  const weeks=Array.from({length:through},(_,i)=>({key:'w'+i,label:'W'+(i+1),num:true,sortable:true,sortValue:r=>r.weekly[i],render:r=>r.weekly[i]==null?EN_DASH:r.highWeeks[i]?h('b',{class:'lg-high'},r.weekly[i].toFixed(1),h('span',{class:'sr-only'},' high score of the week')):r.weekly[i].toFixed(1)}));
  return [DataTable({caption:'Weekly scores',tableClass:'lg-weekly',rows,mineKey,columns:[COLUMNS.team,...weeks,{key:'highs',label:'Highs',num:true,sortable:true,sortValue:r=>r.highWeeks.filter(Boolean).length,render:r=>String(r.highWeeks.filter(Boolean).length)},COLUMNS.pointsFor]}),said('Bold marks the week’s high score. Highs counts them.')];
}
/** view is one of STANDINGS_VIEWS. more shows the two optional columns; onMore toggles them. */
export function VerifiedStandings(snapshot,viewingId,{view='Overall',more=false,onMore}={}){
  const rows=seasonRows(snapshot),ranked=Boolean(snapshot.seeds),detail=ranked&&rows.every(r=>r.detail),through=snapshot.throughWeek,mineKey=r=>r.franchiseId===viewingId,C=COLUMNS;
  const extra=more?[C.totalAgainst,C.margin]:[];
  const content=[];
  if(view==='Playoff picture')content.push(Brackets(snapshot,viewingId));
  else if(view==='Weekly')content.push(...weekly(rows,through,mineKey));
  else if(view==='Divisions'){
    if(!detail)content.push(said('Divisions aren’t available here yet.'));
    else content.push(h('div',{class:'lg-divisions'},['A','B','C','D'].map(d=>h('section',null,h('h3',null,'Division '+d),DataTable({caption:'Division '+d+' standings',tableClass:'lg-division',mineKey,rows:rows.filter(r=>r.detail.division===d).sort((a,b)=>a.detail.divisionRank-b.detail.divisionRank),
      columns:[C.team,C.record,C.divisionRecord,C.allPlayPct,C.pointsFor,C.order]})))),said('Division order follows the league’s MFL standings settings: record first, then division record.'));
  }else if(view==='All-Play')content.push(DataTable({caption:'All-Play standings',mineKey,rows:rows.slice().sort((a,b)=>a.allPlayRank-b.allPlayRank),
    columns:[C.allPlayRank(rows),C.team,C.allPlay,C.allPlayPct,C.move,C.recordRank(rows),C.record,C.perWeek,...(ranked?[C.order]:[])]}),h('div',{class:'lg-explain'},Calculated(through)));
  else{
    const box=h('input',{id:'lg-morecols',type:'checkbox',checked:more,on:{change:e=>onMore?.(e.target.checked)}});
    content.push(h('div',{class:'lg-tablebar'},h('span',{class:'muted cap'},ranked?'Sorted by playoff seed. Record rank and All-Play rank are separate orders, shown side by side.':'Teams are in franchise order. This is not a playoff ranking.'),onMore?h('label',{for:'lg-morecols',class:'cap'},box,' Points against and average margin'):null),
      DataTable({caption:'Overall standings',tableClass:'lg-overall',rows,mineKey,
        grouping:ranked?{groups:SIDES,key:r=>r.order<=6?SIDES[0]:SIDES[1],collapsed:new Set()}:undefined,
        columns:[...(ranked?[C.order]:[]),C.recordRank(rows),C.allPlayRank(rows),C.team,...(detail?[C.division]:[]),C.record,...(detail?[C.divisionRecord]:[]),C.allPlay,C.allPlayPct,C.pointsFor,C.perWeek,C.pointsAgainst,...extra,C.move,...(detail?[C.status]:[])]}),
      h('div',{class:'lg-explain'},detail?WhyThisOrder(rows,snapshot.season):null,Calculated(through),detail?DivisionWinners(rows):null));
  }
  return h('section',{class:'lg-real','aria-labelledby':'verified-standings-title',dataset:{tier:TIERS.verified.id}},
    h('h3',{id:'verified-standings-title',class:'sr-only'},'Standings · '+view),
    snapshot.observedAtUtc?said(snapshot.season+' regular season · through Week '+through+' · observed from MFL '+snapshot.observedAtUtc+' · source update time unknown. Not continuously refreshed.'):null,content,
    snapshot.observedAtUtc?null:h('p',{class:'muted cap'},(view==='Playoff picture'?resultsLine(snapshot):standingsLine(snapshot))+(view==='Overall'&&snapshot.seeds?.pairingWeeksChecked?' · seeds match MFL’s playoff pairings':'')));
}
