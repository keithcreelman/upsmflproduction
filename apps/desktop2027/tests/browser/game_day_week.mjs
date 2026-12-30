// One whole made-up Game Day week: twelve full rosters, an NFL schedule, projections, injuries and live scores. No real player, lineup or score.
//   gameDayWeek({stage, opponents, playoffs, feed, byes, takesLater})   Later weeks: every team's lineup is still empty at MFL (byWeek.laterLineups), kickoffs are a week apart,
//   and only the next week has projections. takesLater: does the league server say it takes a lineup for a later week.   byes: {MFL team code: week} to change who is off later;   stage: before | live | final     opponents: 1 | 2 | 3 (regular season)     feed: ok | down | stale
// open(page, base, week) hands it to the site's own modules, through its own live update (overlay.js). Nothing is asked and nothing can be sent.
import {season} from './sample_league.mjs';
const FIRST=['Marcus','Eli','DeShawn','Tobias','Jalen','Cole','Andre','Rashad','Trey','Owen','Malik','Bryson','Xavier','Grady','Isaiah','Cam','Dontae','Reggie','Wes','Nico'],LAST=['Hollowell','Okonkwo-Reyes','Tarver','Lindqvist','Beauregard','Pruitt','Vance','St. Amand','Mabry','Castellanos','Ruck','Fairweather','Dunmore','Oyelaran','Teague','Winterbourne','Bly','Kessinger','Amadi','Poe'];
export const SHAPE=['QB','RB','RB','WR','WR','TE','RB','WR','QB','PK','PN','DT','DE','LB','LB','CB','S','DE','QB','RB','WR','WR','TE','LB','CB','DT','RB','WR','LB'];
const BENCH_AT=18,TAXI_AT=26,IR_AT=28,PROJ={QB:18.4,RB:11.2,WR:10.6,TE:8.1,PK:8,PN:6.5,DT:6.8,DE:8.9,LB:10.4,CB:7.6,S:8.2};
// Thursday, Sunday 1 p.m., 4:25, Sunday night, Monday night (MFL's own team codes)
const NFL=[['DAL','WAS',0],['BUF','NEP',1],['CIN','BAL',1],['ATL','CAR',1],['GBP','CHI',1],['HOU','IND',1],['TBB','NOS',1],['CLE','PIT',1],['MIA','NYJ',1],['SEA','SFO',2],['DEN','KCC',2],['ARI','LAR',2],['LVR','LAC',2],['PHI','NYG',3],['MIN','DET',4]];
const BYES=['JAC','TEN'],CLUBS=[...NFL.flatMap(g=>g.slice(0,2)),...BYES];
export function gameDayWeek({stage='live',opponents=1,playoffs=opponents===1,feed='ok',me=2,byes=null,takesLater=true}={}){
 const {s,ids}=season(),week=playoffs?16:11,sunday=Date.parse(playoffs?'2026-12-27T18:00:00Z':'2026-11-15T18:00:00Z'),H=3600000,kick=[sunday-65*H+15*60000,sunday,sunday+3*H+25*60000,sunday+7*H+20*60000,sunday+31*H+15*60000];
 const now={before:sunday-70*H,live:sunday+1.75*H,final:sunday+48*H}[stage],clock=k=>stage==='before'||kick[k]>now?3600:k===0?0:Math.max(0,3600-Math.round((now-kick[k])/H*1200));
 const teams=ids.map((id,t)=>({id,players:SHAPE.map((position,i)=>{const n=t*SHAPE.length+i;return {id:String(12000+n),name:FIRST[(n*7+t)%20]+' '+LAST[(n*3+i+t*5)%20],position,nflTeam:i===20&&t===me?'JAC':CLUBS[(n*5+t*3)%30],status:i===IR_AT?'ir':i>=TAXI_AT?'taxi':'active'};})}));
 const ORDER=CLUBS.filter(c=>!BYES.includes(c)),PLAN=byes??(playoffs?{}:{IND:week+1,ATL:week+2,SEA:week+2}),byeOf=c=>BYES.includes(c)?week:PLAN[c]??(playoffs?5+ORDER.indexOf(c)%10:ORDER.indexOf(c)%5?5+ORDER.indexOf(c)%6:week+3),MFL_TO_SITE={JAC:'JAX',NEP:'NE',GBP:'GB',TBB:'TB',NOS:'NO',SFO:'SF',KCC:'KC',LVR:'LV'},byeWeeks=Object.fromEntries(CLUBS.map(c=>[MFL_TO_SITE[c]??c,byeOf(c)])),clubGame=Object.fromEntries(NFL.flatMap(([home,away,k])=>[[home,{opp:away,isHome:true,k}],[away,{opp:home,isHome:false,k}]]));
 const all=teams.flatMap((t,ti)=>t.players.map((p,i)=>({...p,t:ti,i,bye:byeOf(p.nflTeam)})));
 for(const p of all)p.projected=Math.round((PROJ[p.position]*(p.i<BENCH_AT?1:.8)+((Number(p.id)*13)%50)/10-2)*10)/10;
 const mine=all.filter(p=>p.t===me);
 // someone to worry about: a starter ruled out, one questionable, a bench player MFL has no projection for, and a stronger bench player
 const late=mine.filter(p=>p.i<BENCH_AT&&clubGame[p.nflTeam]?.k>=2),out=late.find(p=>p.position==='LB')??late.at(-1),maybe=late.find(p=>p!==out&&p.position==='WR')??late.find(p=>p!==out);mine[23].projected=14.2;mine[23].nflTeam='SEA';mine[19].projected=15.8;mine[19].nflTeam='PHI';mine[22].projected=null;mine[22].nflTeam='KCC';for(const p of mine)p.bye=byeOf(p.nflTeam);
 const hurt=[[out,'Out','Knee'],[maybe,'Questionable','Ankle'],[mine[28],'IR','Shoulder']].filter(([p])=>p);
 const line=p=>{const g=clubGame[p.nflTeam],left=g?clock(g.k):0;if(!g)return {points:0,secondsLeft:0};if(left===3600)return {points:null,secondsLeft:3600};const share=(3600-left)/3600,luck=((Number(p.id)*37)%22)/10;return {points:Math.round((p.projected??4)*share*luck*10)/10,secondsLeft:left};};
 const games=playoffs?s.postseason.upcoming.map(g=>[g.franchiseA,g.franchiseB]):Array.from({length:opponents},(_,r)=>{const ring=ids.slice(1),turn=[...ring.slice(r+3),...ring.slice(0,r+3)],row=[ids[0],...turn];return Array.from({length:6},(_,i)=>[row[i],row[11-i]].sort());}).flat();
 s.rosters={...s.rosters,week,byes:byeWeeks,rows:all.map(p=>({franchiseId:ids[p.t],playerId:p.id,name:p.name,position:p.position,nflTeam:p.nflTeam,rosterStatus:{active:'ROSTER',taxi:'TAXI_SQUAD',ir:'INJURED_RESERVE'}[p.status]}))};
 const scoreOf=p=>line(p).points,total=(t,pts)=>Math.round(t.reduce((n,p)=>n+pts(p)*10,0))/10,starters=t=>all.filter(p=>p.t===t&&p.i<BENCH_AT);
 const through=playoffs?14:week-1,past=(p,w)=>Math.round((PROJ[p.position]*(.4+((Number(p.id)*w*7)%13)/10))*10)/10,weeksOf=n=>Array.from({length:n},(_,i)=>i+1);
 s.playerScores={...s.playerScores,throughWeek:through,rows:all.map(p=>{const weeks=weeksOf(through).map(w=>past(p,w)),points=Math.round(weeks.reduce((a,b)=>a+b*10,0))/10;return {playerId:p.id,weeks,scoredWeeks:through,points,ppg:points/through};})};
 const lineup=(w,t)=>({week:w,franchiseId:ids[t],points:total(starters(t),p=>past(p,w)),players:all.filter(p=>p.t===t&&p.status==='active').map(p=>({playerId:p.id,points:p.i===24?null:past(p,w),status:p.i<BENCH_AT?'starter':'nonstarter'}))});
 s.playerScores.lineups=weeksOf(through).flatMap(w=>ids.map((_,t)=>lineup(w,t)));
 const word=(x,y)=>x>y?'W':x<y?'L':'T',played=(w,a,b)=>{const x=lineup(w,ids.indexOf(a)).points,y=lineup(w,ids.indexOf(b)).points;return {week:w,franchiseA:a,franchiseB:b,pointsA:x,pointsB:y,resultA:word(x,y),resultB:word(y,x)};};
 s.matchups=s.matchups.filter(g=>g.week<=through).map(g=>played(g.week,g.franchiseA,g.franchiseB));
 for(const r of s.rows){const own=s.matchups.filter(g=>[g.franchiseA,g.franchiseB].includes(r.franchiseId)),n=x=>own.filter(g=>(g.franchiseA===r.franchiseId?g.resultA:g.resultB)===x).length;Object.assign(r,{wins:n('W'),losses:n('L'),ties:n('T'),pointsFor:total(weeksOf(through),w=>lineup(w,ids.indexOf(r.franchiseId)).points),pointsAgainst:100});}
 if(playoffs){s.postseason.completed=s.postseason.completed.map(g=>played(15,g.franchiseA,g.franchiseB));s.postseasonLineups={rows:ids.map((_,t)=>lineup(15,t))};}
 else{s.throughWeek=through;s.schedule={lastRegularWeek:14,games:weeksOf(4).flatMap(k=>games.map(([a,b])=>({week:week+k-1,franchiseA:a,franchiseB:b}))).filter(g=>g.week<=14)};for(const k of ['seeds','postseason','postseasonLineups'])delete s[k];s.calendar.rows=s.calendar.rows.filter(r=>r.key!=='playoffs2');s.market.throughWeek=through;}
 if(!playoffs)delete s.seedDetail;
 const read=(data,at=now-20000)=>({state:'ready',data,readAt:at}),side=id=>{const t=ids.indexOf(id),players=all.filter(p=>p.t===t&&p.status==='active').map(p=>({id:p.id,starter:p.i<BENCH_AT,...line(p)})),on=players.filter(p=>p.starter),begun=on.some(p=>p.secondsLeft<3600&&clubGame[all.find(x=>x.id===p.id).nflTeam]);return {id,started:begun,score:begun?Math.round(on.reduce((n,p)=>n+(p.points===null?0:p.points*10),0))/10:null,secondsLeft:0,playing:on.filter(p=>p.secondsLeft>0&&p.secondsLeft<3600).length,toPlay:on.filter(p=>p.secondsLeft===3600).length,players};};
 const nfl=Object.fromEntries(Object.entries(clubGame).map(([c,g])=>[c,{opp:g.opp,isHome:g.isHome,kickoff:kick[g.k]/1000,status:clock(g.k)===0?'final':kick[g.k]<=now?'live':'scheduled'}]));
 const us={JAC:'JAX',LVR:'LV',NEP:'NE',NOS:'NO',SFO:'SF',KCC:'KC',TBB:'TB',GBP:'GB'},code=c=>us[c]??c;
 const byTeam={};for(const [home,away,k] of NFL){const end=kick[k]+3.3*H<now,x=17+k*3,y=20+(k*7)%11;byTeam[code(home)]=[{week,opponent:code(away),home:true,kickoff:kick[k]/1000,us:end?x:null,them:end?y:null,final:end}];byTeam[code(away)]=[{week,opponent:code(home),home:false,kickoff:kick[k]/1000,us:end?y:null,them:end?x:null,final:end}];}
 const POS=['QB','RB','WR','TE','PK','PN','DL','LB','DB'],allowed={teams:Object.fromEntries(CLUBS.map((c,i)=>[code(c),Object.fromEntries(POS.map((p,j)=>[p,{rank:(i*7+j*5)%32+1,of:32,perGame:22-((i*7+j*5)%32)/3}]))])),prior:false,season:2026,from:1,to:through};
 const notes={week,teams:Object.fromEntries(NFL.flatMap(([a,b,k])=>[[code(a),{spread:-3.5,total:44.5,sky:k===1?'Indoors':'38°F, Cloudy, wind 12 mph'}],[code(b),{spread:3.5,total:44.5,sky:k===1?'Indoors':'38°F, Cloudy, wind 12 mph'}]]))};
 s.injuries={...s.injuries,rows:hurt.map(([p,status,detail])=>({playerId:p.id,status,detail,expectedReturn:null}))};
 s.projections={week,readAt:new Date(now-2*H).toISOString(),rows:all.filter(p=>p.projected!==null).map(p=>({playerId:p.id,points:p.projected}))};
 const weekly={week,games:games.map(([a,b])=>[side(a),side(b)]),withoutOpponent:[]};
 const later=weeksOf(17).filter(w=>w>week),off=(c,w)=>byeOf(c)===w,byWeek={laterLineups:Object.fromEntries(later.map(w=>[w,{week:w,teams:Object.fromEntries(ids.map(id=>[id,[]]))}])),
  games:Object.fromEntries(later.map(w=>[w,{week:w,lastCompleteWeek:week-1,teams:Object.fromEntries(Object.entries(clubGame).filter(([c,g])=>!off(c,w)&&!off(g.opp,w)).map(([c,g])=>[c,{opp:g.opp,isHome:g.isHome,kickoff:(kick[g.k]+(w-week)*168*H)/1000,status:'scheduled'}]))}])),
  projections:{[week+1]:{week:week+1,players:Object.fromEntries(all.filter(p=>p.projected!==null&&!off(p.nflTeam,week+1)).map(p=>[p.id,Math.round((40-p.projected)*10)/10]))}}};
 const reads={rosters:{week,laterWeeks:takesLater,teams:teams.map((t,i)=>({id:t.id,name:'Sample',players:all.filter(p=>p.t===i).map(({id,name,position,nflTeam,status,bye})=>({id,name,position,nflTeam,status,bye})),starters:all.filter(p=>p.t===i&&p.i<BENCH_AT).map(p=>p.id)}))},games:{week,teams:nfl,lastCompleteWeek:week-1},nflGames:{byTeam},allowed,gameNotes:notes,league:{teams:ids.map((id,i)=>({id,name:null,division:'ABCD'[i%4]}))}};
 return {s,ids,me:ids[me],week,now,feed,reads,byWeek,injuries:s.injuries,liveRead:feed==='down'?{state:'failed',data:null,readAt:null}:read(weekly,feed==='stale'?now-14*60000:now-20000),missed:feed==='stale',out:hurt[0]?.[0],maybe:hurt[1]?.[0],strong:mine[19],all:mine,starters:mine.filter(p=>p.i<BENCH_AT)};
}
/** The connected site on this week. fid: who is signed in. fail: names of reads that don't answer. */
export async function open(page,base,w,{theme='light',hash='#/game-day',fid=w.me,view=w.me,fail=[],prefs={},connected=true}={}){
 await page.clock.install({time:w.now});
 await page.addInitScript(([theme,who,prefs])=>{localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'}));localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(who));for(const [k,v] of Object.entries(prefs))localStorage.setItem('ups2.f0.'+k,JSON.stringify(v));},[theme,view,prefs]);
 await page.goto(base+'/#/help');await page.waitForFunction(()=>window.__upsReady===true);
 await update(page,w,{fid,fail,connected});await page.evaluate(h=>{location.hash=h;},hash);await page.locator('#gd-body').waitFor();
}
/** What a refresh does: new reads, the site's own overlay, and the pages drawn again. */
export const update=(page,w,{fid=w.me,fail=[],connected=true}={})=>page.evaluate(async({w,fid,fail,connected})=>{
 const act=await import('/js/components/kit/act.js'),now=await import('/js/data/league_now.js'),{overlay}=await import('/js/live/overlay.js');
 window.asked??=[];window.sends??=0;if(connected)(await import('/js/live/league_clock.js')).syncLeagueClock(Date.now()/1000);   // the server's time, as the real read gives it
 const answer=(n,a={})=>{const own=w.byWeek?.[n]?.[a.week]??w.byPlayer?.[n]?.[a.playerId],data=a.week!=null&&a.week!==w.week&&['games','gameNotes','projections','laterLineups'].includes(n)||a.playerId!=null?own:own??w.reads[n];return fail.includes(n)||window.down?.includes(n)||!data?{state:'failed',data:null,readAt:null,why:''}:window.old?.includes(n)?{state:'stale',data,readAt:w.now-900000,why:''}:{state:'ready',data:window.instead?.[n]??data,readAt:w.now};};   // window.down, window.old (only an earlier copy), window.instead: the next answers change without the page being drawn again
 if(connected)act.setLive({connected:true,session:{current:()=>({state:'signed_in',signedIn:true,fid}),check:async()=>({signedIn:true,fid})},reads:{load:async(n,a)=>{(window.asks??=[]).push(n);return answer(n,a);},snapshot:(n,a)=>answer(n,a)},
  actions:{sending:()=>false,prepare:async(id,args)=>{window.asked.push([id,args]);return {ok:true,title:'Week '+w.week+' lineup',confirm:'Submit lineup',lines:['Lineup checked']};},send:async()=>{window.sends++;return {outcome:'sending_off'};}}},async()=>{window.readAgain=(window.readAgain??0)+1;});
 const base=now.BUILT_LEAGUE,memory=window.memory??={};
 if(w.missed&&!memory.week)memory.week=[w.liveRead];
 const out=overlay(base,{liveScores:w.missed?{state:'failed',data:null}:w.liveRead,games:{state:'ready',data:w.reads.games,readAt:w.now},injuries:{state:'failed',data:null}},{memory});
 // the injury list and lineups in the copy count as read today
 const {liveLine}=await import('/js/live/live_points.js'),people=new Map(out.rosters.rows.map(r=>[r.playerId,r])),proj=new Map(out.projections.rows.map(r=>[r.playerId,r.points])),hurt=new Map(out.injuries.rows.map(r=>[r.playerId,r.status]));
 const raw=new Map([...(w.liveRead.data?.games??[]).flat(),...(w.liveRead.data?.withoutOpponent??[])].flatMap(f=>f.players.map(p=>[p.id,p]))),again=p=>liveLine(raw.get(p.playerId),{nflTeam:people.get(p.playerId)?.nflTeam??null,bye:out.rosters.byes[({JAC:'JAX'})[people.get(p.playerId)?.nflTeam]??people.get(p.playerId)?.nflTeam]??null,projected:proj.get(p.playerId)??null,injury:hurt.get(p.playerId)??''},{games:w.reads.games.teams,week:w.week,at:w.liveRead.readAt});
 const live={live:{...out.live,...(fail.includes('injuries')||window.down?.includes('injuries')?{}:{injuries:w.now})}};   // unless a test says the list couldn't be read
 now.setLeague(out.liveWeek?{...out,...live,liveWeek:{...out.liveWeek,teams:out.liveWeek.teams.map(t=>({...t,players:t.players.map(again),bench:t.bench.map(again)}))}}:{...out,...live});
 dispatchEvent(new HashChangeEvent('hashchange'));
},{w,fid,fail,connected});
