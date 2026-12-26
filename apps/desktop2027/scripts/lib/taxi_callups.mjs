// One finished season's temporary call-ups, from MFL's public weekly pages: every Round 2 to 6 pick who can still be on a taxi squad the season after, and the
// scoring weeks that used a call-up. The rule is docs/league_context_v1.md, B2: active or on injured reserve in a scoring week, one a week, whoever had him.
// A week his NFL team is off uses none (the league's ruling of October 16, 2026). MFL's pages give only the NFL team he is on when they are read, in January,
// so his team that week comes from the saved weekly statistics (captures/statistics.json). When they can't say, he is held for review.
//
//   Each week's rosters say who was active or on injured reserve, for all twelve teams. The weekly results check them: in a playoff week MFL may list only
//   the teams that play, and it never lists injured reserve, so results alone would come up short, and a short count could price a cut at $0.
//   What they disagree on is held for review: null, which a page reads as "can't be confirmed".
//
// Pure, but for readCallups. Nothing is made, and nothing saved is accepted, before Week 17 is final: every game over, and Thursday morning past.
import fs from 'node:fs';
import path from 'node:path';
import {nflTeam} from '../../src/format/index.js';
import {usesWeek} from '../../src/data/callup_week.js';
export const WEEKS=17,CALLUPS_PATH='js/data/callup_history.js',KIND='ups-taxi-callups';
const TEAMS=12,NFL_TEAMS=32,PICKS=72,ENOUGH=4,FEWEST=20,DAY=86400e3;
const refuse=why=>{throw Error('Call-up record refused: '+why);};
const list=x=>x==null?[]:Array.isArray(x)?x:[x],id=x=>/^\d{1,7}$/.test(String(x??''))&&Number(x)>0?String(Number(x)):null,team=x=>/^\d{4}$/.test(String(x??''))?String(x):null;
const two=w=>String(w).padStart(2,'0'),drafts=season=>[season-1,season];   // anyone picked earlier is past his three league years by the next season
/** Every answer it takes, Week 17's schedule first. */
export const wanted=season=>[...Array.from({length:WEEKS},(_,i)=>WEEKS-i).flatMap(week=>[{type:'nflSchedule',season,week,file:'schedule_w'+two(week)+'.json'},{type:'rosters',season,week,file:'rosters_w'+two(week)+'.json'},{type:'weeklyResults',season,week,file:'results_w'+two(week)+'.json'}]),
 {type:'players',season,file:'players.json'},...drafts(season).map(y=>({type:'draftResults',season:y,file:'draft_'+y+'.json'}))];
/** One week's NFL games: {teams playing, last kickoff, over}. */
function gamesOf(body,week){
 const s=body?.nflSchedule,games=list(s?.matchup),playing=games.flatMap(g=>list(g?.team).map(t=>String(t?.id??'')));
 if(Number(s?.week)!==week||playing.length!==games.length*2||playing.some(t=>!/^[A-Z]{2,3}$/.test(t))||new Set(playing).size!==playing.length)refuse('Week '+week+' schedule');
 return {playing:new Set(playing),last:Math.max(...games.map(g=>/^\d{9,11}$/.test(String(g.kickoff??''))?Number(g.kickoff):NaN)),over:games.every(g=>String(g.gameSecondsRemaining??'')==='0')};
}
export const notYet=()=>refuse('Week '+WEEKS+' isn’t final');
/** When Week 17 is final: noon Eastern on the Thursday after its last game (stat corrections end that morning, G6). Refuses while a game isn't over. */
export function finalFrom(body,season){
 const g=gamesOf(body,WEEKS);if(g.playing.size!==NFL_TEAMS||!g.over||!Number.isFinite(g.last))notYet();
 const day=new Date(g.last*1000-5*3600e3),next=Date.UTC(day.getUTCFullYear(),day.getUTCMonth(),day.getUTCDate(),17)+((4-day.getUTCDay()+7)%7||7)*DAY;
 return inRange(next,season)?next:refuse('Week '+WEEKS+' schedule');
}
/** Week 17 is played around New Year, so its Thursday is in the first half of January. */
const inRange=(at,season)=>at>=Date.UTC(season+1,0,3)&&at<Date.UTC(season+1,0,16)&&new Date(at).getUTCDay()===4;
/** Too early by the calendar alone, before anything is asked. */
export const tooEarly=(season,now)=>!(now>=Date.UTC(season+1,0,3));

/** The NFL teams each player had statistics for: Map(id → [[week, team]]), from the app's saved statistics. Refuses a copy without this season's weeks. */
export function weeklyTeams(book,season){
 const rows=book?.season===season?book.seasons?.[season]?.players:null;
 if(!rows?.length||rows.some(([p,weeks])=>!id(p)||!Array.isArray(weeks)||weeks.some(w=>!Number.isInteger(w[0])||typeof w[1]!=='string')))refuse('no weekly statistics for '+season);
 return new Map(rows.map(([p,weeks])=>[id(p),weeks.map(w=>[w[0],w[1]])]));
}
/** answers: Map(file → {body, readAt}). weekly: weeklyTeams(). -> {kind, season, weeks, finalFrom, readAt, count, players: {id: [weeks] | null}, held: {id: [why]}, byes: {id: [weeks]}} */
export function historyFrom(answers,{season,now,weekly}){
 if(!(weekly instanceof Map))refuse('no weekly statistics for '+season);
 const at=file=>answers.get(file)??refuse('no '+file),final=finalFrom(at('schedule_w'+WEEKS+'.json').body,season);
 if(!(now>=final))notYet();
 const reads=wanted(season).map(w=>[w.file,Date.parse(at(w.file).readAt)]);
 for(const [file,t] of reads){if(!Number.isFinite(t)||t>now)refuse('read time of '+file);if(t<final)refuse(file+' was read before Week '+WEEKS+' was final');}
 // the picks, and each one's NFL team
 const picks=new Set();
 for(const year of drafts(season)){
  const rows=list(at('draft_'+year+'.json').body?.draftResults?.draftUnit).flatMap(u=>list(u?.draftPick)),byRound=n=>rows.filter(p=>Number(p.round)===n).length;
  if(rows.length!==PICKS||[1,2,3,4,5,6].some(n=>byRound(n)!==TEAMS))refuse('the '+year+' draft');
  for(const p of rows)if(Number(p.round)>1&&id(p.player))picks.add(id(p.player));   // a pick nobody was taken with has no player
 }
 const nfl=new Map(list(at('players.json').body?.players?.player).map(p=>[id(p?.id),String(p?.team??'').toUpperCase()]));
 for(const p of picks)if(!nfl.has(p))refuse('player '+p+' isn’t in MFL’s player list');
 const schedule={byTeam:{}};for(let week=1;week<=WEEKS;week++)for(const t of gamesOf(at('schedule_w'+two(week)+'.json').body,week).playing)(schedule.byTeam[nflTeam(t)]??=[]).push({week});
 const used=new Map([...picks].map(p=>[p,[]])),held={},byes={},off=new Map(),note=(where,p,said)=>(where[p]??=[]).push(said);
 for(let week=1;week<=WEEKS;week++){
  const {playing,over}=gamesOf(at('schedule_w'+two(week)+'.json').body,week);if(!over)refuse('Week '+week+' isn’t final');
  for(const t of playing)off.set(t,(off.get(t)??0)+1);
  const teams=list(at('rosters_w'+two(week)+'.json').body?.rosters?.franchise),body=at('results_w'+two(week)+'.json').body?.weeklyResults,where=new Map();
  if(teams.length!==TEAMS||new Set(teams.map(f=>team(f.id))).size!==TEAMS||teams.some(f=>!team(f.id)||list(f.player).length<FEWEST))refuse('Week '+week+' rosters');
  for(const f of teams)for(const p of list(f.player)){const who=id(p?.id);if(!who)refuse('Week '+week+' rosters');if(where.has(who))refuse('Week '+week+': player '+who+' is on two rosters');where.set(who,{team:f.id,status:String(p.status??'').toUpperCase()});}
  // a team can meet more than one opponent in a week, and is listed each time
  const listed=new Map([...list(body?.matchup).flatMap(m=>list(m?.franchise)),...list(body?.franchise)].map(f=>[team(f?.id),list(f?.player)])),lined=new Map();
  if(Number(body?.week)!==week||!listed.size||listed.has(null)||[...listed.values()].some(l=>l.length<FEWEST))refuse('Week '+week+' results');
  let strangers=0;for(const [f,players] of listed)for(const p of players){lined.set(id(p?.id),p?.score);if(where.get(id(p?.id))?.team!==f)strangers++;}
  if(strangers>3)refuse('Week '+week+' rosters aren’t that week’s');
  for(const p of picks){
   const spot=where.get(p),inLineup=lined.has(p);if(!spot&&!inLineup)continue;
   const status=spot?.status??'';if(status==='TAXI_SQUAD'&&!inLineup)continue;
   const say=why=>note(held,p,'Week '+week+': '+why);
   if(!(status==='ROSTER'||status==='INJURED_RESERVE')){say(inLineup?'in a lineup, but not active on that week’s rosters':'an unknown roster status');continue;}
   if(status==='ROSTER'&&listed.has(spot.team)&&!inLineup){say('active on that week’s rosters, but not in his team’s lineup');continue;}
   const his=nfl.get(p),uses=usesWeek({week,points:Number(lined.get(p)||NaN)||null,box:{weeks:(weekly.get(p)??[]).map(([w,team])=>({week:w,box:{team}}))},now:/^[A-Z]{2,3}$/.test(his)&&his!=='FA'?nflTeam(his):null,schedule});
   if(uses)used.get(p).push(week);else if(uses===false)note(byes,p,week);else say('no points, and which NFL team he was on then isn’t on record');
  }
 }
 if(off.size!==NFL_TEAMS||[...off.values()].some(n=>n!==WEEKS-1))refuse('an NFL team doesn’t have exactly one week off');
 // four certain weeks settle it, whatever else is unclear
 const players=Object.fromEntries([...used].map(([p,weeks])=>[p,held[p]&&weeks.length<ENOUGH?null:weeks]));
 return {kind:KIND,season,weeks:WEEKS,finalFrom:new Date(final).toISOString(),readAt:new Date(Math.min(...reads.map(r=>r[1]))).toISOString(),count:used.size,players,held,byes};
}
/** A saved record, checked again. -> {season: {playerId: [weeks] | null}}, the shape earlierCallups() in src/data/taxi_rule.js reads. */
export function checkHistory(record,{now=Date.now()}={}){
 const r=record,season=r?.season,final=Date.parse(r?.finalFrom),read=Date.parse(r?.readAt);
 if(r?.kind!==KIND||!Number.isInteger(season)||season<2026||!r.players||typeof r.players!=='object')refuse('not a call-up record');
 if(r.weeks!==WEEKS||!inRange(final,season)||!(read>=final)||!(now>=read))refuse('it wasn’t made after Week '+WEEKS+' was final');
 const rows=Object.entries(r.players);if(rows.length!==new Set(rows.map(([p])=>id(p))).size||rows.some(([p])=>id(p)!==p)||rows.length!==r.count)refuse('players');
 for(const [p,weeks] of rows)if(weeks!==null&&!(Array.isArray(weeks)&&weeks.every((w,i)=>Number.isInteger(w)&&w>=1&&w<=WEEKS&&(!i||w>weeks[i-1]))))refuse('weeks of player '+p);
 return Object.freeze({[season]:Object.freeze(Object.fromEntries(rows.map(([p,weeks])=>[p,weeks&&Object.freeze([...weeks])])))});
}
/** The private build's way in: one checked record a season (paths joined with ":"), or null when no file is named. */
export function readCallups(files,o){
 if(!files)return null;
 const all={};for(const file of files.split(path.delimiter)){const one=checkHistory(JSON.parse(fs.readFileSync(file,'utf8')),o),[season]=Object.keys(one);if(season in all)refuse('two records of '+season);all[season]=one[season];}
 return all;
}
export const callupModule=history=>'export const CALLUP_HISTORY = '+JSON.stringify(history)+';\n';
