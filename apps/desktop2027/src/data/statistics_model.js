// What the Statistics section works out from its saved copy (statistics_book.js): past seasons as an index like this season's, NFL box scores for a set of
// weeks, points given up to each position, the schedule, pace, draft positions and league records. Pure data, no page code and no reads.
// Unknown stays null, never 0. Ranks are competition ranks (1, 2, 2, 4) on exact values, 1 = the most. Statistics and their minimums are the player page's own
// (player_stats.js), so a figure can't differ between the two.
import {STATISTICS_TEXT} from './statistics_book.js';
import {statRows} from './player_stats.js';
import {aGame,coverOf,gameSums,scoresOf,sortSums,sortWeeks} from './games.js';
import {boxOnFile,chancesNow,chancesPast,isShare,isTeamTotal,shareSums,sumNames} from './shares.js';
import {figures,rankAll,placeWeeks} from './player_index.js';
import {POSITIONS} from '../format/index.js';
let parsed=null;
/** The saved copy, read the first time it is asked for. Null when this build has none. */
export const statisticsBook=()=>STATISTICS_TEXT===null?null:parsed??=JSON.parse(STATISTICS_TEXT);
const seasonOf=(book,season)=>book?.seasons[season]??null;
/** Newest first. */
export const bookSeasons=book=>Object.keys(book?.seasons??{}).map(Number).sort((a,b)=>b-a);
const sum=list=>list.reduce((a,b)=>a+b,0),tenth=v=>Math.round(v*10)/10;
/** {rank, of} for each value, in order. A null value gets null. */
export function ranks(values){
 const known=values.filter(v=>v!==null);
 return values.map(v=>v===null?null:{rank:1+known.filter(x=>x>v+1e-9).length,of:known.length});
}

// ---------- past seasons ----------
const pastBuilt=new WeakMap();
/** A finished season in the shape of the season's player index, so the same tables read both. Who has a player NOW comes from `current`; nothing here says who had him then. */
export function pastIndex(book,season,current){
 const s=seasonOf(book,season);if(!s||season===book.season)return null;
 if(!pastBuilt.has(current))pastBuilt.set(current,new Map());
 const kept=pastBuilt.get(current);if(kept.has(season))return kept.get(season);
 const ppgMinimum=Math.ceil(s.regular/2),nobody=Object.freeze(Array(s.end).fill(null));
 const players=s.players.map(([number,group,team,points])=>{
  const id=String(number),now=current.byId.get(id),weeks=Object.freeze([...points,...Array(s.end-points.length).fill(null)]);
  return {id,name:book.names[id]??now?.name??null,pos:book.groups[group],rawPos:book.groups[group],team,bye:null,noTeam:team===null,franchiseId:now?.franchiseId??null,known:Boolean(now),
   rosterStatus:null,locked:false,lineups:nobody,later:[],weeks,counted:weeks,allWeeks:weeks,...figures(weeks.slice(0,s.regular)),fullSeason:true,contract:null,injury:null,moves:[],pointsRank:null,ppgRank:null,finishes:null};
 });
 rankAll(players,1,s.regular,ppgMinimum);placeWeeks(players,s.end);
 for(const p of players)Object.freeze(p);
 const index=Object.freeze({season,past:true,through:s.end,regularThrough:s.regular,ppgMinimum,basis:'everyone',everyoneThrough:null,everyoneReads:null,missing:null,projections:null,players:Object.freeze(players),byId:new Map(players.map(p=>[p.id,p]))});
 kept.set(season,index);return index;
}

// ---------- each player's own latest games ----------
export const RECENT_GAMES=4;
/** The same players with every figure worked out from each one's latest scored weeks, whenever they were. Ranks compare those, and a PPG rank needs half of them. */
export function recentIndex(index,games=RECENT_GAMES){
 const ppgMinimum=Math.ceil(games/2),players=index.players.map(p=>{
  const at=p.allWeeks.map((v,i)=>v===null?0:i+1).filter(Boolean).slice(-games),weeks=at.map(w=>p.allWeeks[w-1]);
  return {...p,weeks,counted:weeks,recentWeeks:at,finishes:p.finishes.filter(f=>at.includes(f.week)),...figures(weeks),pointsRank:null,ppgRank:null};});
 for(const pos of POSITIONS){const group=players.filter(p=>p.pos===pos);
  ranks(group.map(p=>p.points)).forEach((r,i)=>{group[i].pointsRank=r;});ranks(group.map(p=>p.games>=ppgMinimum?p.ppg:null)).forEach((r,i)=>{group[i].ppgRank=r;});}
 for(const p of players)Object.freeze(p);
 return Object.freeze({...index,from:1,to:index.through,games,ppgMinimum,players:Object.freeze(players),byId:new Map(players.map(p=>[p.id,p]))});
}

// ---------- NFL box scores ----------
/** The saved copy leaves the zeros at the end of a line off, so a place past the end is a recorded zero, not an unknown. */
const at=(line,i)=>i<line.length?line[i]:0;
/** His own sums, in the player page's names. A team's total isn't his: shares.js has those. */
const named=(fields,line)=>Object.fromEntries(fields.map((k,i)=>[k,at(line,i)]).filter(([k])=>!isTeamTotal(k)));
const entry=(lines,games,zero,missing,unscored,team,totals,counted,chances=null,cover=null)=>{const parts=shareSums(chances),with_=t=>t&&{...t,...parts},all=with_(totals);return {lines,games,zero,missing,unscored,team,totals:all,counted:counted===totals?all:with_(counted),chances,cover};};
/**
 * Every player's NFL box score sums over some weeks: {through, weeks, byId: Map(id → entry), missing: Map(id → scored weeks that can't be matched to statistics)}, or null when they aren't here.
 * An entry: totals, everything he has a box score for; lines, how many weeks that is; games, his weeks with an MFL score that a figure a game divides by, and counted, the sums over those (games.js: read
 * them only through aGame()). zero: games with no NFL statistic. missing: scored weeks whose statistics aren't here. unscored: box scores in weeks MFL has no score for.
 * cover: {used, of} when the statistics of some of his games are missing, else null (games.js).
 * chances: his part of his NFL team's, {targets: {his, team, share}, ...}, or null when it isn't known (shares.js); each percent also stands in totals and counted as share_targets and so on.
 * A player who played and has no NFL statistic at all is here with zeros. One whose statistics can't be found isn't: he is in `missing`. One in neither had no game.
 * index: the players and their MFL scores, for the season asked about. only: id → the weeks to keep for him, for a period that differs from player to player.
 * This season has every week. A past season has its whole UPS regular season and nothing smaller, so any other weeks are null rather than a near guess, and games and counted are null when its two counts can't both be right.
 */
export function boxTotals(book,index,from,to,{only=null,positionOf=id=>index.byId.get(id)?.pos}={}){
 const season=index.season,s=seasonOf(book,season);if(!s)return null;
 const byId=new Map(),missing=new Map();
 if(season!==book.season){
  if(from!==1||to!==s.regular||only)return null;
  for(const [number,group,team,,line] of s.players){
   const id=String(number),fields=book.fields[book.groups[group]],scores=scoresOf(index.byId.get(id)).slice(0,s.regular),lines=line?line[0]:0,sorted=sortSums(scores,lines);
   if(!sorted){const n=scores.filter(v=>typeof v==='number').length;if(n)missing.set(id,n);if(!line)continue;}
   const totals=named(fields,line?line.slice(1):[]);byId.set(id,entry(lines,sorted?.games??null,sorted?.zero??null,0,0,team,totals,sorted?totals:null,chancesPast(book,season,id,book.groups[group],fields,line?line.slice(1):null),sorted?null:coverOf(lines,scores.filter(v=>typeof v==='number').length,true)));
  }
  return {through:s.regular,weeks:s.regular,byId,missing};
 }
 const last=Math.min(to,s.through);if(from>last)return null;
 const lined=new Map(s.players.map(([number,weeks])=>[String(number),weeks])),span=Array.from({length:last-from+1},(_,i)=>from+i);
 for(const id of new Set([...lined.keys(),...index.byId.keys()])){
  const fields=book.fields[positionOf(id)],all=lined.get(id)??[],kept=only?only.get(id)??new Set():null;if(!fields)continue;
  const weeks=kept?span.filter(w=>kept.has(w)):span,inside=new Set(weeks),mine=all.filter(w=>inside.has(w[0])),at_=sortWeeks(scoresOf(index.byId.get(id)),new Set(mine.map(w=>w[0])),weeks,all.length>0,w=>boxOnFile(book,id,w));
  if(at_.missing.length)missing.set(id,at_.missing.length);
  const games=at_.played.length+at_.zero.length;if(!mine.length&&!games)continue;
  const add=list=>{const sums=named(fields,[]);for(const w of list)fields.forEach((k,i)=>{if(k in sums)sums[k]=tenth(sums[k]+at(w,i+2));});return sums;},totals=add(mine);
  const chances=chancesNow(book,id,positionOf(id),new Map(mine.map(w=>[w[0],{team:w[1],sums:named(fields,w.slice(2))}])),[...at_.played,...at_.zero]);
  byId.set(id,entry(mine.length,games,at_.zero.length,at_.missing.length,at_.unscored.length,mine.at(-1)?.[1]??all.findLast(w=>w[0]<from)?.[1]??all[0]?.[1]??null,totals,at_.unscored.length?add(mine.filter(w=>at_.played.includes(w[0]))):totals,chances,coverOf(games,games+at_.missing.length)));
 }
 return {through:last,weeks:only?RECENT_GAMES:last-from+1,byId,missing};
}
/** The same shape from an answer that has only each player's season sums and how many box scores they hold: [{mfl_id, games, s}]. Its team totals leave out the games he had none in, so there are no shares. */
export function boxesFromSums(players,index,to){
 const byId=new Map();
 for(const p of players){const id=String(p.mfl_id),lines=p.games??null,totals=Object.fromEntries(Object.entries(p.s??{}).filter(([k])=>!isTeamTotal(k))),sorted=lines===null?null:sortSums(scoresOf(index.byId.get(id)).slice(0,to),lines);byId.set(id,entry(lines,sorted?.games??null,sorted?.zero??null,0,0,null,totals,sorted?totals:null));}
 return {through:to,weeks:to,byId,missing:new Map()};
}
/** The team each player was on, by week, from the weeks he has a line in: Map(id -> [[week, team]]), or null when this copy hasn't got the season. */
export function teamWeeks(book,season){const s=seasonOf(book,season);return !s||season!==book.season?null:new Map(s.players.map(([number,weeks])=>[String(number),weeks.map(w=>[w[0],w[1]])]));}
const perGame=box=>Object.fromEntries(Object.keys(box.totals).map(k=>[k,isShare(k)?box.totals[k]:aGame(box,t=>t[k])]));
/** The statistics a set of positions has, in order: [{group, label, key}]. A statistic nobody has a figure for is left out. */
export function statColumns(positions,book){
 const out=new Map();
 for(const pos of positions){const has=new Set(statRows(pos,Object.fromEntries(sumNames(book.fields[pos]??[]).map(k=>[k,1])),null,1).filter(r=>r.value!==null).map(r=>r.group+'|'+r.label));
  for(const {group,label} of statRows(pos,null,null,1))if(has.has(group+'|'+label))out.set(group+'|'+label,{group,label});}
 return [...out.values()].map(c=>({...c,key:'s:'+c.group+':'+c.label}));
}
/**
 * Reads one player's statistics: value(id, column), rank(id, column), and how many chances a rate comes from.
 * each: 'total' or 'game'. A rate is ranked with its position's least number of chances (minimums.js). A per-game figure is ranked among players with a game in at least half the weeks.
 * least: another minimum for the per-game ranks, when an owner chose one. weeks: how many the figures cover, for each player's own latest games. part: the share of a rate's usual least an owner chose.
 */
export function statReader({box,each='total',positionOf,least=null,weeks=box.weeks,part=1}){
 const pools=new Map(),lines=new Map(),half=least??Math.ceil(weeks/2);
 const figuresOf=b=>each==='game'?perGame(b):b.totals;
 // a total is compared with everybody who has one; a figure a game with everybody who played half the weeks
 const enough=b=>each==='game'?b.games>=half:b.lines!==0;
 const pool=pos=>{if(!pools.has(pos))pools.set(pos,[...box.byId].filter(([id,b])=>positionOf(id)===pos&&enough(b)).map(([,b])=>figuresOf(b)));return pools.get(pos);};
 const all=new Map(),everyone=pos=>{if(!all.has(pos))all.set(pos,[...box.byId].filter(([id,b])=>positionOf(id)===pos&&b.lines!==0).map(([,b])=>gameSums(b)).filter(Boolean));return all.get(pos);};
 const line=(id,ranked)=>{
  const key=id+(ranked?'r':'');
  if(!lines.has(key)){const b=box.byId.get(id),pos=positionOf(id);
   const rows=b?statRows(pos,figuresOf(b),ranked&&enough(b)?pool(pos):null,each==='game'?1:weeks,part):[];
   // a rate is the same either way, so its minimum is too: his chances over all the weeks, not a game
   const rates=b&&each==='game'?statRows(pos,gameSums(b),ranked?everyone(pos):null,weeks,part):null;
   lines.set(key,new Map(rows.map((r,i)=>['s:'+r.group+':'+r.label,rates?.[i].sample?rates[i]:r])));}
  return lines.get(key);
 };
 return {value:(id,key)=>line(id,false).get(key)?.value??null,rank:(id,key)=>line(id,true).get(key)?.rank??null,
  /** {had, least, field} for a rate with a minimum, else null. */ sample:(id,key)=>line(id,false).get(key)?.sample??null,
  enough:(id,key)=>{const r=line(id,false).get(key),s=r?.sample,b=box.byId.get(id);return (r?.value??null)===null?false:s?s.had!==null&&s.had>=s.least:each!=='game'||Boolean(b)&&b.games>=half;}};
}
/** How often he was used, from the box score: carries and targets, throws and carries, kicks tried, punts. Defenders are left out: theirs would need snap counts. */
export function opportunities(pos,totals){
 const of=(...keys)=>keys.every(k=>typeof totals?.[k]==='number')?sum(keys.map(k=>totals[k])):null;
 return {QB:()=>of('pass_att','rush_att'),RB:()=>of('rush_att','targets'),WR:()=>of('rush_att','targets'),TE:()=>of('rush_att','targets'),PK:()=>of('fg_att','xp_att'),PN:()=>of('punts')}[pos]?.()??null;
}

// ---------- points given up ----------
export const AGAINST_PERIODS=Object.freeze([['regular','Regular season'],['last4','Last 4 weeks'],['playoffs','Playoffs'],['all','All weeks']]);
/** The weeks a choice covers, or null when none of them have been played. */
export function againstWeeks(book,season,kind){
 const s=seasonOf(book,season);if(!s)return null;
 const last=Math.min(s.regular,s.through);
 if(kind==='regular')return {from:1,to:last};
 if(kind==='playoffs')return s.through>s.regular?{from:s.regular+1,to:s.through}:null;
 if(kind==='all')return s.through>s.regular?{from:1,to:s.through}:null;
 return season===book.season&&s.through>=4?{from:s.through-3,to:s.through}:null;
}
/** What each NFL team gave up: [{team, games, by: {QB: {total, perGame, rank}}}]. For DL, LB and DB it is the offense the defenders faced. */
export function pointsAgainst(book,season,kind='regular'){
 const s=seasonOf(book,season),weeks=againstWeeks(book,season,kind);if(!weeks)return null;
 const parts=season===book.season?x=>x.slice(weeks.from-1,weeks.to):x=>kind==='regular'?[x[0]]:kind==='playoffs'?[x[1]]:x;
 const rows=Object.entries(s.allowed).map(([team,x])=>{const got=parts(x),games=sum(got.map(w=>w[0]));
  return {team,games,by:Object.fromEntries(book.groups.map((pos,i)=>{const total=tenth(sum(got.map(w=>w[i+1])));return [pos,{total,perGame:games?total/games:null,rank:null}];}))};});
 for(const pos of book.groups)ranks(rows.map(r=>r.by[pos].perGame)).forEach((r,i)=>{rows[i].by[pos].rank=r;});
 return rows;
}

/** This season's finished games of one NFL team: what it gave up to a position each week, and the players who scored it: [{week, opponent, home, total, players: [{p, points}]}]. */
export function againstGames(book,index,team,pos){
 const s=seasonOf(book,book.season),column=book.groups.indexOf(pos)+1,lines=new Map(s.players.map(([id,weeks])=>[String(id),weeks])),group=index.players.filter(p=>p.pos===pos);
 return s.games.filter(([week,away,home])=>week<=s.through&&(away===team||home===team)).map(([week,away,home])=>{
  const opponent=away===team?home:away,players=group.filter(p=>typeof p.weeks[week-1]==='number'&&lines.get(p.id)?.some(w=>w[0]===week&&w[1]===opponent)).map(p=>({p,points:p.weeks[week-1]})).sort((a,b)=>b.points-a.points||a.p.id.localeCompare(b.p.id));
  return {week,opponent,home:home===team,total:s.allowed[team][week-1][column],players};});
}

// ---------- schedule ----------
/**
 * Each NFL team's games this season, for one position. A game still to play carries what the opponent has given up a game this regular season and its rank.
 * A finished game carries what the opponent gave up to the position that day, never a season rank: the game is part of that rank.
 *   {left: [week], played: [week], rows: [{team, games: {week: {opponent, home, done, points, allows}}, ahead: {average, games, rank}}]}
 */
export function scheduleFor(book,pos,afterWeek){
 const s=seasonOf(book,book.season),against=new Map(pointsAgainst(book,book.season,'regular').map(r=>[r.team,r.by[pos]])),at=book.groups.indexOf(pos)+1,rows=new Map();
 for(const [week,away,home,...score] of s.games)for(const [team,opponent] of [[away,home],[home,away]]){
  if(!rows.has(team))rows.set(team,{team,games:{},ahead:null});
  const done=score.length===2&&week<=s.through,ahead=!done&&week>afterWeek;
  rows.get(team).games[week]=Object.freeze({opponent,home:team===home,done,points:done?s.allowed[opponent][week-1][at]:null,allows:ahead?against.get(opponent):null});
 }
 const list=[...rows.values()].sort((a,b)=>a.team.localeCompare(b.team)),every=Array.from({length:s.end},(_,i)=>i+1);
 for(const r of list){const next=Object.values(r.games).filter(g=>g.allows);r.ahead={games:next.length,average:next.length?sum(next.map(g=>g.allows.perGame))/next.length:null,rank:null};}
 ranks(list.map(r=>r.ahead.average)).forEach((r,i)=>{list[i].ahead.rank=r;});
 return {left:every.filter(w=>w>afterWeek),played:every.filter(w=>w<=afterWeek),through:Math.min(s.regular,s.through),rows:list};
}

// ---------- pace ----------
/** Runs and passes a game: [{team, games, run: {plays, passShare}, faced: {plays, passShare}, opponents}], each with ranks. opponents: what the teams on its schedule run a game. */
export function paceRows(book,season,kind='regular'){
 const s=seasonOf(book,season),now=season===book.season,weeks=againstWeeks(book,season,kind);if(!s||!weeks||!now&&kind!=='regular')return null;
 const line=(games,plays,passes)=>({games,plays:games?plays/games:null,passShare:plays?100*passes/plays:null}),run=new Map(),faced=new Map(),foes=new Map();
 if(now){
  const add=(map,team,n,p)=>{const v=map.get(team)??[0,0,0];map.set(team,[v[0]+1,v[1]+n,v[2]+p]);};
  for(const [week,offense,defense,plays,passes] of s.pace)if(week>=weeks.from&&week<=weeks.to){add(run,offense,plays,passes);add(faced,defense,plays,passes);foes.set(offense,[...(foes.get(offense)??[]),defense]);}
 }else{
  s.pace.forEach(([team,...v],i)=>(i%2?faced:run).set(team,v));
  for(const [team,list] of Object.entries(s.foes))foes.set(team,list.filter(Boolean));
 }
 const rows=[...run.keys()].sort().map(team=>({team,run:line(...run.get(team)),faced:line(...(faced.get(team)??[0,0,0]))}));
 const per=new Map(rows.map(r=>[r.team,r.run.plays]));
 for(const r of rows){const list=(foes.get(r.team)??[]).map(t=>per.get(t)).filter(v=>v!=null);r.opponents=list.length?sum(list)/list.length:null;}
 const place=(key,value)=>ranks(rows.map(value)).forEach((r,i)=>{rows[i][key]=r;});
 place('runRank',r=>r.run.plays);place('facedRank',r=>r.faced.plays);place('opponentsRank',r=>r.opponents);
 return rows;
}

// ---------- draft positions ----------
/** Where MFL drafters took each player that season and where he finished: [{p, id, name, pos, overall, average, earliest, latest, drafts, place, finish, gap}]. */
export function draftRows(book,season,index){
 const a=book?.adp?.[season];if(!a||!index)return null;
 const count={},rows=a.rows.slice().sort((x,y)=>x[1]-y[1]).map(([number,average,drafts,earliest,latest],i)=>{
  const id=String(number),p=index.byId.get(id)??null,pos=p?.pos??null,place=pos?count[pos]=pos in count?count[pos]+1:1:null,finish=p?.pointsRank??null;
  return {p,id,name:p?.name??book.names[id]??null,pos,team:p?.team??null,franchiseId:p?.franchiseId??null,overall:i+1,average,drafts,earliest,latest,place,finish,gap:place&&finish?place-finish.rank:null};
 });
 return {drafts:a.drafts,period:a.period,rows};
}

// ---------- league records ----------
export const RECORD_ROWS=15;
const byPoints=(a,b)=>b.points-a.points||a.season-b.season||(a.week&&b.week?a.week-b.week:0)||a.id.localeCompare(b.id);
const holder=(book,season,franchiseId)=>{const t=book.teams?.[season]?.[franchiseId];return t?{franchiseId,team:t[0],now:t[1]?book.teams[book.season][t[1]][0]:null}:null;};
/** The best single weeks since the first season kept, this season included: [{season, week, id, name, pos, points, held: {franchiseId, team, now, started}|null}]. */
export function weekRecords(book,index,{positions=POSITIONS,playoffs=false}={}){
 const old=book.records.weeks.filter(([g,regular])=>positions.includes(book.groups[g])&&Boolean(regular)!==playoffs).map(([g,,points,season,week,id,held])=>({season,week,id:String(id),name:book.names[id]??null,pos:book.groups[g],points,held:held?{...holder(book,season,held[0]),started:held[1]===1}:null}));
 const now=index.players.filter(p=>positions.includes(p.pos)).flatMap(p=>p.finishes.filter(f=>f.points!==null&&(f.week>index.regularThrough)===playoffs).map(f=>{const l=p.lineups[f.week-1];
  return {season:index.season,week:f.week,id:p.id,name:p.name,pos:p.pos,points:f.points,held:l?.franchiseId?{...holder(book,index.season,l.franchiseId),started:l.started}:null};}));
 return cut([...old,...now]);
}
/** The best regular seasons: [{season, id, name, pos, points, games, held: [{franchiseId, team, now, weeks, starts}]}]. */
export function seasonRecords(book,index,{positions=POSITIONS}={}){
 const old=book.records.seasons.filter(([g])=>positions.includes(book.groups[g])).map(([g,points,season,games,id,held])=>({season,id:String(id),name:book.names[id]??null,pos:book.groups[g],points,games,held:held.map(([f,weeks,starts])=>({...holder(book,season,f),weeks,starts}))}));
 const now=index.players.filter(p=>positions.includes(p.pos)).map(p=>{const got=p.weeks.slice(0,index.regularThrough),f=figures(got),held=new Map();
  p.lineups.slice(0,index.regularThrough).forEach(l=>{if(!l?.franchiseId)return;const v=held.get(l.franchiseId)??{weeks:0,starts:0};held.set(l.franchiseId,{weeks:v.weeks+1,starts:v.starts+(l.started?1:0)});});
  return {season:index.season,id:p.id,name:p.name,pos:p.pos,points:f.points,games:f.games,held:[...held].map(([id,v])=>({...holder(book,index.season,id),...v})).sort((a,b)=>b.weeks-a.weeks)};}).filter(r=>r.points!==null);
 return cut([...old,...now]);
}
/** The first fifteen, and everyone tied with the last of them. */
function cut(rows){const list=rows.sort(byPoints),last=list[RECORD_ROWS-1]?.points??-Infinity;return list.filter(r=>r.points>=last);}

// ---------- scoring rules between seasons ----------
/** Pairs of seasons whose UPS scoring rules were compared, rule by rule, in MFL's rules export, and matched. [season, season, day]. Any other pair says it wasn't compared. */
const SAME_RULES=[[2025,2026,'2026-12-16']];
export const sameRules=(a,b)=>SAME_RULES.find(([x,y])=>x===Math.min(a,b)&&y===Math.max(a,b))?.[2]??null;

// ---------- pay and scoring ----------
/** The money measures a chart can show, one at a time. They are never mixed and never stand in for each other. [key, name on the axis, what it is]. */
export const MONEY_MEASURES=Object.freeze([
 ['salary','contract salary','The salary in the contract this season, as recorded in MFL.'],
 ['counted','salary counted on the cap','What counts against the cap this season: injured reserve counts at half, and the taxi squad counts $0.'],
 ['average','average annual value','The figure on record since the contract was signed or extended, which prices extensions. A restructure never changes it, so it can differ from the salary. A contract extended early has two; this is the one for this season.'],
 ['remaining','salary left on the contract','This season’s salary and every later year already in the contract.'],
]);
/** One money measure for a player on a roster, or null when it isn't recorded. irPercent: how much of an injured-reserve salary counts, from the league's own setting. */
export function moneyFor(p,measure,irPercent=null){
 const c=p.contract;if(!c)return null;
 const known=v=>typeof v==='number'&&Number.isFinite(v)?v:null,salary=known(c.currentSalary);
 if(measure==='salary')return salary;
 if(measure==='counted')return p.rosterStatus==='TAXI_SQUAD'?0:p.rosterStatus==='ROSTER'?salary:p.rosterStatus==='INJURED_RESERVE'&&salary!==null&&known(irPercent)!==null?salary*irPercent/100:null;
 if(measure==='average')return known(c.aavSegments?.[0]);
 const years=c.salarySchedule?.slice(0,c.remainingYears);
 return years?.length===c.remainingYears&&years.every(v=>known(v)!==null)?sum(years):c.remainingYears===1?salary:null;
}
const middleOf=list=>{if(!list.length)return null;const s=[...list].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
/**
 * Players on a UPS roster with the chosen money measure and enough games: {rows: [{p, salary, money, ppg, up, perThousand}], money, up, salary, ppg}. The last four are the middle of each measure.
 * money: a MONEY_MEASURES key. up: 'ppg' or 'points'. everyone: true also keeps players under the games minimum. perThousand is always points against this season's contract salary.
 */
export function valueRows(index,positions,{money='salary',up='ppg',everyone=false,irPercent=null}={}){
 const rows=index.players.filter(p=>p.franchiseId&&positions.includes(p.pos)&&p.contract&&typeof p.contract.currentSalary==='number'&&p.ppg!==null&&(everyone||p.games>=index.ppgMinimum))
  .map(p=>({p,salary:p.contract.currentSalary,money:moneyFor(p,money,irPercent),ppg:p.ppg,up:p[up],perThousand:p.contract.currentSalary>0?p.points/(p.contract.currentSalary/1000):null})).filter(r=>r.money!==null);
 return {rows,salary:middleOf(rows.map(r=>r.salary)),ppg:middleOf(rows.map(r=>r.ppg)),money:middleOf(rows.map(r=>r.money)),up:middleOf(rows.map(r=>r.up))};
}
/** Points on a chart closer than `near` become one, at the first one's true place. `alone(row)` keeps a point by itself. No point is ever moved. [{x, y, list}] */
export function mergePoints(points,near,alone=()=>false){
 const out=[];
 for(const {row,x,y} of points){
  const on=alone(row)?null:out.find(s=>!s.alone&&Math.hypot(s.x-x,s.y-y)<near);
  if(on)on.list.push(row);else out.push({x,y,list:[row],alone:alone(row)});
 }
 return out;
}
/** The guarantee a contract records. MFL's text rounds it to the nearest hundred dollars, so where it agrees with 75% of the total value the exact figure is given; any other recorded amount is given as it is. */
export function recordedGuarantee(contract){
 const said=contract?.recordedGuarantee;if(said===null||said===undefined)return null;
 const exact=contract.tcv===null||contract.tcv===undefined?null:Math.floor(contract.tcv*0.75),share=exact!==null&&Math.abs(said-exact)<=50;
 return {amount:share?exact:said,share};
}
