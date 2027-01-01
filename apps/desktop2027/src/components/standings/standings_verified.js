// Standings from the recorded season. Seed, record rank and All-Play rank are three separate orders and are never merged.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { FranchiseCell } from '../cell/cell.js';
import { FranchiseName } from '../league/preview.js';
import { Mark, go, CORRECTIONS } from '../league/parts.js';
import { Weekly, Trends } from './weekly_trends.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { record, EN_DASH } from '../../format/index.js';
import { TIERS } from '../../core/tier.js';
import { seasonRows, rankLabel, fname, allGames, pointsOf } from '../league/season_model.js';
import { centerArticles } from '../../data/center_now.js';
import { articleFor, hasArticle } from './center_reader.js';
import { changedSince } from './center_corrections.js';
import { Brackets, PlayoffPicture } from '../league/brackets.js';
import { standingsLine, resultsLine } from './as_of.js';
import { halfUpText } from '../../data/half_up.js';
const points=n=>n==null?'Not available':n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});
const share=n=>n==null?'Not available':n===1?'1.000':n.toFixed(3).slice(1);
const said=(...text)=>h('p',{class:'muted reading'},...text);
export const STANDINGS_VIEWS=Object.freeze(['Overall','Divisions','All-Play','Weekly','Trends','Playoff picture','Brackets']);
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
  order:{key:'order',label:'Playoff seed',sub:'Official · MFL bracket',sortable:true,render:r=>h('b',{class:'lg-seed'+(r.order<=6?' is-in':'')},r.seed)},
  recordRank:rows=>({key:'recordRank',label:'Record rank',sub:'Calculated',num:true,sortable:true,render:r=>rankLabel(rows,'recordRank',r)}),
  allPlayRank:rows=>({key:'allPlayRank',label:'All-Play rank',sub:'Calculated',num:true,sortable:true,render:r=>rankLabel(rows,'allPlayRank',r)}),
  team:(snapshot,me)=>({key:'franchiseId',label:'Franchise',id0:true,sortable:true,sortValue:r=>fname(r.franchiseId),render:r=>FranchiseName(snapshot,r.franchiseId,me)}),
  division:{key:'division',label:'Division',sortable:true,sortValue:r=>r.detail?.division,render:r=>r.detail?'Division '+r.detail.division:null},
  record:{key:'recordPct',label:'Record',num:true,sortable:true,render:r=>record(r.wins,r.losses,r.ties)},
  divisionRecord:{key:'divisionRecord',label:'Div. record',num:true,render:r=>r.detail?record(r.detail.divisionWins,r.detail.divisionLosses,r.detail.divisionTies):null},
  allPlay:{key:'allPlayWins',label:'All-Play',num:true,sortable:true,render:r=>record(r.allPlayWins,r.allPlayLosses,r.allPlayTies)},
  allPlayPct:{key:'allPlayPct',label:'All-Play %',num:true,sortable:true,render:r=>h('b',null,share(r.allPlayPct))},
  pointsFor:{key:'pointsFor',label:'Points scored',num:true,sortable:true,render:r=>r.changed?[points(r.pointsFor),h('sup',{class:'lg-changed','aria-hidden':'true'},'◆'),h('span',{class:'sr-only'},' MFL’s score changed after an issue printed it')]:points(r.pointsFor)},
  perWeek:{key:'perWeek',label:'Pts / week',num:true,sortable:true,render:r=>points(r.perWeek)},
  pointsAgainst:{key:'pointsAgainst',label:'Avg opponent',sub:'per matchup',num:true,sortable:true,render:r=>points(r.pointsAgainst)},
  totalAgainst:{key:'totalAgainst',label:'Points against',sub:'every matchup',num:true,sortable:true,render:r=>points(r.totalAgainst)},
  margin:{key:'margin',label:'Avg margin',sub:'per matchup',num:true,sortable:true,render:r=>(r.margin>0?'+':r.margin<0?'−':'')+halfUpText(Math.abs(r.margin))},
  move:{key:'move',label:'Move',num:true,sortable:true,render:r=>move(r.move)},
  status:{key:'status',label:'Status',render:r=>h('span',{class:'state'+(r.detail?.place==='bye'?' lg-bye':'')},placeLabel(r))}};
/** Regular-season scores MFL has changed since a published UPS Center issue printed them. Empty when the issues' text isn't in this copy: nothing else here keeps an earlier score. */
export function scoreChanges(snapshot,articles=centerArticles()){
  const issues=(snapshot.center?.issues??[]).filter(i=>i.kind==='weekly'&&hasArticle(i,articles)),found=new Map();
  for(const i of issues)for(const s of articleFor(i,articles).sections)for(const c of changedSince(s.body,snapshot))if(c.week<=snapshot.throughWeek)found.set(c.franchiseId+'-'+c.week,c);
  return [...found.values()].sort((a,b)=>a.week-b.week);
}
/** True when every game those teams played that week has the same winner with the scores as first printed. */
export function resultsHeld(snapshot,changes){
  const before=(g,id)=>changes.find(c=>c.week===g.week&&c.franchiseId===id)?.was??pointsOf(g,id);
  return allGames(snapshot).filter(g=>changes.some(c=>c.week===g.week&&[g.franchiseA,g.franchiseB].includes(c.franchiseId))).every(g=>Math.sign(before(g,g.franchiseA)-before(g,g.franchiseB))===Math.sign(pointsOf(g,g.franchiseA)-pointsOf(g,g.franchiseB)));
}
const signed=n=>(n>0?'+':'−')+halfUpText(Math.abs(n));
const ScoreNote=(snapshot,changes)=>h('p',{class:'rd-late'},h('b',null,'MFL’s score changed after an issue printed it'),' · ',[...new Set(changes.map(c=>c.week))].map(w=>'Week '+w+' scores for '+changes.filter(c=>c.week===w).map(c=>fname(c.franchiseId)+' ('+signed(c.now-c.was)+')').join(', ')).join('; ')+' changed after UPS Center first published them.'+(resultsHeld(snapshot,changes)?' No game’s result changed.':'')+' ',h('a',{class:'ulink',href:CORRECTIONS},'See every score change'),'.');
const STEP={points_for:'points scored',head_to_head:'their games against each other',bye_requires_division_title:'a bye needs a division title',division_winner_in_field:'division winners keep a place in the top six'};
/** The seeding steps in plain words, with this season's teams in them. The steps are the league's own (docs/league_context_v1.md, section F.1); where they stop, this stops. */
export function WhyThisOrder(rows,season){
  const place=p=>rows.filter(r=>r.detail.place===p),list=xs=>xs.map(r=>fname(r.franchiseId)+' '+share(r.allPlayPct)).join(', '),beyond=rows.filter(r=>r.detail.belowBecause&&r.detail.belowBecause!=='all_play'),low=rows.filter(r=>r.order>2&&r.order<=6&&r.detail.divisionRank===1).at(-1);
  return h('section',{class:'hp'},h('h3',null,'Why this order ',h('small',null,go('How seeding works','rules-help/standings'))),h('ol',{class:'lg-steps'},
    h('li',null,h('b',null,'Seeds 1 and 2, with the byes: '),'the two division winners with the best All-Play % ('+list(place('bye'))+'), then points scored.'),
    h('li',null,h('b',null,'Wild cards: '),'the best All-Play % among teams that did not win a division ('+list(place('wildCard'))+'). Then points scored, head-to-head, power rank, coin flip.'),
    h('li',null,h('b',null,'Seeds 3 to 6: '),'by All-Play %, then points scored. Winning a division gives no priority here'+(low?', so '+fname(low.franchiseId)+' ('+share(low.allPlayPct)+') is seed '+low.seed:'')+'.'),
    h('li',null,h('b',null,'Division winners: '),'record, division record, head-to-head, points scored, All-Play, power rank, coin flip.'),
    h('li',null,h('b',null,'H1 to H6: '),'the other six teams by All-Play %, then points scored.')),
    beyond.length?h('ul',{class:'lg-steps'},beyond.map(r=>h('li',null,h('b',null,fname(r.franchiseId)+' ('+r.seed+'): '),'placed by '+STEP[r.detail.belowBecause]+'.'))):said('In '+season+', All-Play % settled every place. No tiebreaker was needed.'),
    said('All-Play and points scored are regular-season figures. If a tie reaches a step the rules don’t settle, the seed shows ',h('b',null,'Unresolved · commissioner ruling'),'. Nothing is guessed.'));
}
function DivisionWinners(rows,over){
  return h('section',{class:'hp'},h('h3',null,'Division winners ',Mark('official')),h('ul',{class:'lg-lines'},rows.filter(r=>r.detail.divisionRank===1).sort((a,b)=>a.detail.division<b.detail.division?-1:1).map(r=>h('li',null,h('span',{class:'muted'},'Division '+r.detail.division),h('span',{class:'lg-with'},FranchiseCell({franchise:franchiseById(r.franchiseId)}),' ',h('span',{class:'num'},record(r.wins,r.losses,r.ties)))))),
    over?said(h('b',null,'Magic numbers: '),'all twelve places are set by MFL’s bracket. ',go('When each place was clinched','league/standings/playoff-picture')):null);
}
const Calculated=(rows,through,season)=>{const games=[...new Set(rows.map(r=>r.games))],span='Week'+(through===1?' 1':'s 1 to '+through);return h('section',{class:'hp'},h('h3',null,'How these are calculated'),h('ul',{class:'lg-steps'},
  h('li',null,h('b',null,'Points scored '),Mark('official'),': MFL’s own total'+(through?' for '+span+', one score a week.':'. It starts when Week 1 is final.')),
  h('li',null,h('b',null,'Pts / week: '),'points scored divided by '+(through?through+(through===1?' week.':' weeks.'):'the weeks that are final.')),
  h('li',null,h('b',null,'Avg opponent: '),'every scheduled opponent’s score, counted once per matchup, divided by the number of matchups.'+(games.length===1&&games[0]?' In '+season+' each team had '+games[0]+(games[0]===1?' matchup so far.':' matchups, two or three opponents most weeks.'):'')),
  h('li',null,h('b',null,'Record rank and All-Play rank: '),'each ranks all twelve teams on its own. Level teams share a rank, marked T.'),
  h('li',null,h('b',null,'All-Play: '),'each week’s score against every other team’s score that week.'),
  h('li',null,'Total points against and average margin are optional columns.')),
  said('Points scored counts one score a week; points against counts up to three opponents a week, so the two totals are never compared directly. MFL’s standings carry no points-against total; UPS works it out from MFL’s weekly results.'));};
const Labels=through=>h('p',{class:'lg-legend'},Mark('official'),h('span',null,'playoff seed and records from MFL'),Mark('calculated'),h('span',null,'record rank, All-Play rank, points per week, average opponent'+(through>1?'; Move is the change in All-Play rank from Week '+(through-1)+' to Week '+through:'')),Mark('simulated'),h('span',null,'no current forecast'),go('What these labels mean','rules-help/glossary'));
/** The control for the two optional columns. It stays open while it is being used. */
export function ColumnChoice({more,open,onMore,onOpen}){
  const box=h('input',{id:'lg-morecols',type:'checkbox',checked:more,on:{change:e=>onMore(e.target.checked)}});
  return h('details',{class:'lg-columns',open,on:{toggle:e=>onOpen(e.currentTarget.open),keydown:e=>{if(e.key==='Escape'&&e.currentTarget.open){e.currentTarget.open=false;e.currentTarget.querySelector('summary').focus();}}}},h('summary',{class:'ubtn sm'},'Columns ',h('small',null,more?'2 more shown':'2 optional')),h('div',null,h('label',{for:'lg-morecols'},box,' Points against and average margin')));
}
/** view is one of STANDINGS_VIEWS. more shows the two optional columns; mode is what Weekly shows; forecasts are the season's saved ones, or null. */
/** A phone shows the seed, the team and its points side by side, with the other columns after them. The table is drawn again if the window crosses that width. */
const PHONE_UNDER=600;
function onEitherWidth(draw){
  const query=typeof matchMedia==='function'?matchMedia('(width < '+PHONE_UNDER+'px)'):null,host=h('div',null,draw(Boolean(query?.matches)));
  const again=()=>host.isConnected?host.replaceChildren(draw(query.matches)):query.removeEventListener('change',again);
  query?.addEventListener('change',again);return host;
}
export function VerifiedStandings(snapshot,viewingId,{view='Overall',more=false,mode,forecasts=null}={}){
  const changes=scoreChanges(snapshot),rows=seasonRows(snapshot).map(r=>({...r,changed:changes.some(c=>c.franchiseId===r.franchiseId)})),ranked=Boolean(snapshot.seeds),detail=ranked&&rows.every(r=>r.detail),through=snapshot.throughWeek,mineKey=r=>r.franchiseId===viewingId,C=COLUMNS,team=C.team(snapshot,viewingId);
  const extra=more?[C.totalAgainst,C.margin]:[],games=['Playoff picture','Brackets'].includes(view);
  const content=[];
  if(view==='Playoff picture')content.push(PlayoffPicture(snapshot,viewingId,forecasts));
  else if(view==='Brackets')content.push(Brackets(snapshot,viewingId));
  else if(view==='Weekly')content.push(...Weekly(snapshot,rows,viewingId,mode));
  else if(view==='Trends')content.push(...Trends(snapshot,rows,viewingId));
  else if(view==='Divisions'){
    if(!detail)content.push(said('Divisions aren’t available here yet.'));
    else content.push(h('div',{class:'lg-divisions'},['A','B','C','D'].map(d=>h('section',null,h('h3',null,'Division '+d),DataTable({caption:'Division '+d+' standings',tableClass:'lg-division',mineKey,rows:rows.filter(r=>r.detail.division===d).sort((a,b)=>a.detail.divisionRank-b.detail.divisionRank),
      columns:[team,C.record,C.divisionRecord,C.allPlayPct,C.pointsFor,C.order]})))),said('Division order follows the league’s MFL standings settings: record first, then division record.'));
  }else if(view==='All-Play')content.push(DataTable({caption:'All-Play standings',mineKey,rows:rows.slice().sort((a,b)=>a.allPlayRank-b.allPlayRank),
    columns:[C.allPlayRank(rows),team,C.allPlay,C.allPlayPct,C.move,C.recordRank(rows),C.record,C.perWeek,...(ranked?[C.order]:[])]}),h('div',{class:'lg-explain'},Calculated(rows,through,snapshot.season)));
  else content.push(ranked?h('p',{class:'lg-orders'},'Three separate orders'):said('Teams are in franchise order. This is not a playoff ranking.'),
      onEitherWidth(narrow=>DataTable({caption:'Overall standings',tableClass:'lg-overall',rows,mineKey,
        grouping:ranked?{groups:SIDES,key:r=>r.order<=6?SIDES[0]:SIDES[1],collapsed:new Set(),note:g=>h('span',{class:'lg-groupnote'},g===SIDES[0]?'seeds 1–6 from MFL’s bracket':'H1–H6 from MFL’s bracket',' ',Mark('official'),g===SIDES[0]?null:' plays for picks 1.01–1.06')}:undefined,
        columns:narrow?[...(ranked?[C.order]:[]),team,C.pointsFor,C.record,C.allPlayPct,C.recordRank(rows),C.allPlayRank(rows),C.allPlay,...(detail?[C.division,C.divisionRecord]:[]),C.perWeek,C.pointsAgainst,...extra,C.move,...(detail?[C.status]:[])]:
          [...(ranked?[C.order]:[]),C.recordRank(rows),C.allPlayRank(rows),team,...(detail?[C.division]:[]),C.record,...(detail?[C.divisionRecord]:[]),C.allPlay,C.allPlayPct,C.pointsFor,C.perWeek,C.pointsAgainst,...extra,C.move,...(detail?[C.status]:[])]})),
      ranked?Labels(through):null,ranked?h('p',{class:'muted cap'},'Sorted by official playoff seed. Record rank and All-Play rank are separate orders, shown side by side; the seed comes only from MFL’s bracket.'):null,
      changes.length?ScoreNote(snapshot,changes):null,
      h('div',{class:'lg-explain'},detail?WhyThisOrder(rows,snapshot.season):null,Calculated(rows,through,snapshot.season),detail?DivisionWinners(rows,Boolean(snapshot.postseason)):null));
  return h('section',{class:'lg-real','aria-labelledby':'verified-standings-title',dataset:{tier:TIERS.verified.id}},
    h('h3',{id:'verified-standings-title',class:'sr-only'},'Standings · '+view),
    snapshot.observedAtUtc?said(snapshot.season+' regular season · through Week '+through+' · observed from MFL '+snapshot.observedAtUtc+' · source update time unknown. Not continuously refreshed.'):null,content,
    games?null:h('p',{class:'muted cap'},'All-Play and points on this page are regular season only.'),
    snapshot.observedAtUtc?null:h('p',{class:'muted cap'},(games?resultsLine(snapshot):standingsLine(snapshot))+(view==='Overall'&&snapshot.seeds?.pairingWeeksChecked?' · seeds match MFL’s playoff pairings':'')));
}
