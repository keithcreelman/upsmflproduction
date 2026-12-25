// Everything one practice event needs, on this Mac only: the room server's own code in Cloudflare's local runtime with a local database, a made-up MFL, a clock
// that can be moved, and the real pages with twelve made-up sign-ins. Nothing here can reach MFL, the test league or a deployed server:
//   the room server is given a made-up MFL to ask, its own outside connection answers 599, and its league number is one MFL has never had here
//   the page server listens on 127.0.0.1 and is the only place the pages' connection (src/live_rooms/connection.js) is ever filled in
// UPS_ROOMS_SERVER names a copy of the room server's branch (worker/ and tests/fixtures/made_up_mfl.mjs). It isn't part of this branch, so without it nothing runs.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {createLocalPreview} from '../../scripts/preview_standings.mjs';
import {season} from '../browser/sample_league.mjs';
import {loadTools} from '../browser/harness.mjs';
export const LEAGUE='90210',YEAR='2027',TEAMS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
/** The first morning after the 2026 season, whose stored rosters say who had years left. */
const COPY_DAY='2027-01-05';
export const ET=text=>Date.parse(text+':00-04:00');
export const CALENDAR={rookie_draft_at:'2027-05-30T12:00',era_open_at:'2027-05-31T06:00',era_close_at:'2027-06-05T06:00',faa_open_at:'2027-07-31T12:00',faa_nom_deadline_at:'2027-08-09T23:59',faa_close_at:'2027-08-11T12:00',contract_deadline_at:'2027-09-05T23:59'};
const SERVER=process.env.UPS_ROOMS_SERVER??'',WRANGLER=process.env.UPS_WRANGLER_DIR??path.join(path.dirname(process.execPath),'../lib/node_modules/wrangler');
export const missing=()=>[!fs.existsSync(path.join(SERVER,'worker/src/live_rooms/routes.js'))&&'UPS_ROOMS_SERVER (a copy of the room server’s branch)',!fs.existsSync(path.join(WRANGLER,'node_modules/miniflare'))&&'Cloudflare’s local runtime (UPS_WRANGLER_DIR)',!loadTools()&&'Playwright (UPS_PLAYWRIGHT_DIR)'].filter(Boolean);

// The front door of the room server. The rooms' own code is imported as it is; only what surrounds it is made up: who is signed in, the time, and MFL.
const DOOR=`import {handleRooms} from ${JSON.stringify(path.join(SERVER,'worker/src/live_rooms/routes.js'))};
const memo=new Map(),kept=new Map();
export default {async fetch(request,env){
 const url=new URL(request.url),t0=Date.now(),from=Number(request.headers.get('x-now')),rate=Number(request.headers.get('x-rate')),nowMs=()=>Math.round(from+(Date.now()-t0)*rate),as=request.headers.get('x-team');
 const mfl=async(op,rest)=>{const r=await env.MFL.fetch('https://mfl.invalid/',{method:'POST',body:JSON.stringify({op,...rest})});if(r.status!==200)throw new Error('no answer');return r.json();};
 const cache={match:async k=>{const v=kept.get(k);return v&&v.until>nowMs()?new Response(v.text):undefined;},put:async(k,r)=>{const s=Number(/max-age=(\\d+)/.exec(r.headers.get('Cache-Control'))[1]);kept.set(k,{text:await r.text(),until:nowMs()+s*1000});},delete:async k=>kept.delete(k)};
 // the worker's own stored copies of MFL's rosters: what each player's contract was when the season ended
 const bucket={get:async key=>{const c=await mfl('copy',{key});return c?{text:async()=>c.text,customMetadata:c.of,uploaded:new Date(c.at)}:null;}};
 const out=await handleRooms({env:{...env,UPS_MFL_BACKUPS:bucket},request,url,path:url.pathname,nowMs,memo,cache,sendWaitMs:Number(env.SEND_WAIT),mflWaitMs:Number(env.MFL_WAIT),
  activeSeason:async()=>({ok:true,season:'${YEAR}'}),
  signedIn:async()=>as?{league:env.LEAGUE_ID,season:'${YEAR}',fid:as}:{refusal:{http:401,body:{ok:false,status:'refused',reason:'unauthenticated',message:'Sign in to MFL to see this.'}}},
  mfl:(season,type,params)=>mfl('read',{type,params,season}),
  ownPage:async who=>{const p=await mfl('ownPage',{team:who.fid});return {...p,maximums:new Map(p.maximums),timeLeft:p.timeLeft?new Map(p.timeLeft):null};},
  send:r=>mfl('send',{request:r})});
 return Response.json(out.body,{status:out.http,headers:{'Cache-Control':'no-store'}});
}};`;

/**
 * event: faa | era | draft. league: extra settings for the made-up league. rate: how many league seconds pass in a real one.
 * → {mfl, clock, sql, restart, front, open, log, sends, close, ...}
 */
export async function setStage({event,seed=1,league={},rate=10,startAt}){
 const need=missing();if(need.length)throw Error('This needs '+need.join(', ')+'.');
 const fixture=await import(path.join(SERVER,'tests/fixtures/made_up_mfl.mjs')),req=createRequire(path.join(WRANGLER,'package.json')),{Miniflare}=req('miniflare'),esbuild=req('esbuild'),{pw}=loadTools();
 const clock={base:startAt,since:Date.now(),get at(){return this.base+(Date.now()-this.since)*rate;},jump(ms){this.base=this.at+ms;this.since=Date.now();}};
 const mfl=fixture.madeUpMfl({now:()=>clock.at,league:fixture.madeUpLeague({seed,season:YEAR,...league})});if(event!=='draft')mfl.openAuction(event);
 const places=fs.mkdtempSync(path.join(os.tmpdir(),'ups-rooms-'));
 // ---------- the made-up MFL's own door. Every send is written down here, before anything can go wrong with it ----------
 const ending=[],sends=[],holds=[],readHolds=[],atMfl=async request=>{
  const m=await request.json();
  try{
   if(m.op==='read'&&readHolds.length&&readHolds[0].type===m.type)await readHolds.shift().fn();
   if(m.op==='read')return Response.json(await mfl.read(m.type,m.params,m.season));
   if(m.op==='copy')return Response.json(m.key==='snapshots/'+COPY_DAY+'/rosters.json'?{text:JSON.stringify({version:'1.0',rosters:{franchise:TEAMS.map((id,i)=>({id,player:[{id:String(99001+i),status:'ROSTER',salary:'1000',contractStatus:'Vet-FAA',contractYear:'1'},...ending.filter(x=>x.team===id).map(x=>({id:x.player,status:'ROSTER',salary:'1000',contractStatus:x.status,contractYear:String(x.years)}))]}))}}),of:{season:String(YEAR-1),mfl_league_id:LEAGUE},at:COPY_DAY+'T09:05:20Z'}:null);
   if(m.op==='ownPage'){const p=await mfl.ownPage(m.team);return Response.json({...p,maximums:[...p.maximums],timeLeft:p.timeLeft instanceof Map?[...p.timeLeft]:null});}
   if(m.op==='send'){const r=m.request;sends.push({at:clock.at,...r});if(holds.length)await holds.shift()(r);return Response.json(await mfl.send(r));}
  }catch{/* no answer */}
  return new Response('',{status:599});
 };
 // ---------- the room server ----------
 const {outputFiles}=await esbuild.build({stdin:{contents:DOOR,resolveDir:SERVER,loader:'js'},bundle:true,format:'esm',write:false,logLevel:'silent'}),code=outputFiles[0].text;
 const start=()=>new Miniflare({modules:true,script:code,compatibilityDate:'2026-02-02',d1Databases:{UPS_MFL_DB:'practice'},d1Persist:path.join(places,'d1'),serviceBindings:{MFL:atMfl},outboundService:()=>{outside.push('the room server asked for something outside');return new Response('',{status:599});},
  bindings:{LEAGUE_ID:LEAGUE,LIVE_ROOMS:'actions',COMMISH_FRANCHISE_IDS:'0008',SEND_WAIT:String(25000/rate),MFL_WAIT:String(Math.max(2000,8000/rate))}});
 const outside=[];let mf=start(),db=await mf.getD1Database('UPS_MFL_DB');
 const statements=f=>fs.readFileSync(path.join(SERVER,'worker/migrations',f),'utf8').replace(/--[^\n]*/g,'').split(';').map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean);
 for(const f of ['0029_tag_submissions.sql','0034_extension_submissions.sql','0047_restructure_submissions.sql','0054_era_pool.sql','0056_ups_drop_events.sql','0074_mym_submissions.sql','0103_auction_contract_finalizations.sql','0185_live_rooms.sql'])for(const q of statements(f))await db.prepare(q).run();
 const sql=(q,...args)=>db.prepare(q).bind(...args).all().then(r=>r.results);
 // the log of the commissioner's own contract changes: the worker makes this table with the first one, so it is in no migration
 await sql('CREATE TABLE IF NOT EXISTS salary_change_log (id INTEGER PRIMARY KEY AUTOINCREMENT, created_ts TEXT NOT NULL, endpoint TEXT NOT NULL, league_id TEXT, season TEXT, dry_run INTEGER NOT NULL DEFAULT 0, player_id TEXT, '+['before','after'].flatMap(x=>['salary','contract_status','contract_year','contract_info'].map(c=>x+'_'+c+' TEXT')).join(', ')+', landed INTEGER, import_status INTEGER, notes TEXT)');
 await sql('CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)');
 await sql("INSERT INTO ups_settings VALUES ('auction_calendar',?,'x')",JSON.stringify({season:YEAR,faa:CALENDAR}));
 for(const p of mfl.league.pool.era)await sql("INSERT INTO ups_era_pool (season,league_id,player_id,snapshot_at_utc) VALUES (?,?,?,'x')",YEAR,LEAGUE,p);
 let up=true;
 /** A team released this player before the auction: MFL's log and, unless there is none, the league's own record of cuts, with the contract it had recorded for him.
  *  ended: his contract when the season ended {status, years, that season included}, or null when nobody had him then.
 *  changed: the league recorded an extension of his in the hours between the last game and that morning's copy of the rosters. corrected: the commissioner changed it by hand in those same hours. again: MFL shows a later cut of him than the league recorded. */
 async function released(team,player,{ended=null,status=null,years=null,record=true,changed=false,corrected=false,again=false}){if(ended)ending.push({team,player,...ended});const at=Math.floor(startAt/1000)-30*86400;mfl.truth.log.push({type:'FREE_AGENT',timestamp:String(at+(again?86400:0)),franchise:team,transaction:'|'+player+','});if(changed)await sql("INSERT INTO ups_extension_submissions (league_id,season,franchise_id,player_id,submitted_at_utc) VALUES (?,?,?,?,?)",LEAGUE,String(YEAR-1),team,player,COPY_DAY+' 05:00:00');if(corrected)await sql("INSERT INTO salary_change_log (created_ts,endpoint,league_id,season,player_id,before_contract_year,after_contract_year,landed) VALUES (?,'practice',?,?,?,'2','1',1)",COPY_DAY+' 05:00:00',LEAGUE,String(YEAR-1),player);if(!record)return;
  await sql("INSERT INTO ups_drop_events (season,league_id,player_id,franchise_id,dropped_at_unix,dropped_at_iso,pre_drop_contract_status,pre_drop_contract_year,detected_at_utc) VALUES (?,?,?,?,?,?,?,?,'x')",YEAR,LEAGUE,player,team,at,new Date(at*1000).toISOString(),status,years);}
 async function expiredRookie(player){await sql("INSERT INTO ups_era_pool (season,league_id,player_id,snapshot_at_utc) VALUES (?,?,?,'x') ON CONFLICT DO NOTHING",YEAR,LEAGUE,player);}
 /** The server stops where it stands, whatever it was doing, and starts again with what it had saved. */
 async function restart({down=0}={}){up=false;await mf.dispose();if(down)await new Promise(r=>setTimeout(r,down));mf=start();db=await mf.getD1Database('UPS_MFL_DB');up=true;}
 // ---------- the pages, and the one address they ask ----------
 const signIns=new Map(),log=[],asked=[],trouble=[],preview=createLocalPreview(season().s,{reviewZip:null});await new Promise(r=>preview.listen(0,'127.0.0.1',r));const inner='http://127.0.0.1:'+preview.address().port;
 const L=mfl.league,directory={season:Number(YEAR),players:[...L.players.values()].map(p=>[p.id,p.name,p.pos,null]),faa:{free:L.pool.faa,cuts:[]},era:{pool:L.pool.era.map(p=>[p])},draft:{prospects:L.pool.draft,onRosters:[...L.rosters.keys()],order:[],picks:[],trades:[]}};
 const connection=`const real=window.fetch.bind(window);
export const ROOMS_SERVER={practice:true,pace:${rate},sendMs:${75000/rate},league:${JSON.stringify(directory)},
 async ask(method,path,body,signal){const r=await real('/api/rooms/'+path,{method,signal,cache:'no-store',...(body===undefined?{}:{headers:{'content-type':'application/json'},body:JSON.stringify(body)})});return {status:r.status,body:await r.json().catch(()=>null)};}};\n`;
 const files=new Map(),front=http.createServer(async(q,s)=>{
  s.shouldKeepAlive=false;   // a browser repeats a request by itself when a connection it was using again drops. Without reuse, a lost one is really lost
  const url=new URL(q.url,'http://127.0.0.1'),token=/(?:^|; )practice=([0-9a-f]+)/.exec(q.headers.cookie??'')?.[1],team=signIns.get(token)??null;
  if(url.pathname.startsWith('/api/rooms/')){
   let text='';for await(const c of q)text+=c;const body=text?JSON.parse(text):undefined,entry={at:clock.at,team,method:q.method,path:url.pathname.slice(11)+url.search,body,status:null,answer:null};log.push(entry);
   const i=trouble.findIndex(t=>t.when(entry)),bad=i>=0?trouble.splice(i,1)[0].how:null;if(typeof bad==='function')await bad(entry);
   if(bad==='never'||!up){entry.status='never arrived';return q.socket.destroy();}
   try{
    const go=()=>mf.dispatchFetch('http://rooms.invalid'+url.pathname+url.search,{method:q.method,body:text||undefined,headers:{'x-now':String(clock.at),'x-rate':String(rate),...(team?{'x-team':team}:{})}});
    const first=bad==='repeated'?go():null,r=await go();if(first){entry.other=JSON.parse(await(await first).text());}entry.status=r.status;const answer=await r.text();entry.answer=JSON.parse(answer);
    if(bad==='answer lost'){entry.lost=true;return q.socket.destroy();}
    s.writeHead(r.status,{'content-type':'application/json','cache-control':'no-store'});return s.end(answer);
   }catch{entry.status='no answer';return q.socket.destroy();}   // the server stopped in the middle
  }
  if(url.pathname==='/js/live_rooms/connection.js'){s.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'});return s.end(connection);}
  if(!files.has(url.pathname)){const r=await fetch(inner+url.pathname);files.set(url.pathname,{status:r.status,headers:Object.fromEntries(r.headers),body:Buffer.from(await r.arrayBuffer())});}
  const f=files.get(url.pathname),{'content-length':_l,'transfer-encoding':_t,connection:_c,'keep-alive':_k,...headers}=f.headers;
  s.writeHead(f.status,{...headers,'content-security-policy':headers['content-security-policy'].replace("connect-src 'none'","connect-src 'self'")});s.end(f.body);
 });
 await new Promise(r=>front.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+front.address().port,browser=await pw.chromium.launch(),odd=[];
 /** One device: its own browser, signed in as this team (or nobody), on the event's room. */
 async function open(team,{width=1440,viewing=team??TEAMS[0],theme='light'}={}){
  const context=await browser.newContext({viewport:{width,height:900}});
  if(team){const token=randomBytes(16).toString('hex');signIns.set(token,team);await context.addCookies([{name:'practice',value:token,url:base,httpOnly:true}]);}
  await context.addInitScript(({viewing,theme})=>{localStorage.setItem('ups2.f0.viewingAs',JSON.stringify(viewing));localStorage.setItem('ups2.f0.prefs',JSON.stringify({theme,pos:'vibrant',density:'comfortable',motion:'system'}));},{viewing,theme});
  const d={team,width,context,page:null,async show(){
   const p=d.page=await context.newPage();p.on('pageerror',e=>odd.push(team+': '+e.message));p.on('request',r=>{if(r.method()==='POST'&&/\/requests$/.test(r.url()))asked.push({team,id:JSON.parse(r.postData()).id,player:JSON.parse(r.postData()).player});if(!r.url().startsWith(base+'/')&&!r.url().startsWith('data:'))odd.push(team+' asked '+r.url());});
   await p.goto(base+'/#/'+(event==='draft'?'rookie-draft/draft-room':'auctions/room'));if(event==='era'){await p.waitForSelector('[data-fk="lr-event:era"]');await p.click('[data-fk="lr-event:era"]');}
   await p.waitForSelector(event==='draft'?'.lr-pin-in':'.ar-band');return p;}};
  await d.show();return d;
 }
 const api=async(team,method,where,body)=>{const r=await mf.dispatchFetch('http://rooms.invalid/api/rooms/'+where,{method,body:body?JSON.stringify(body):undefined,headers:{'x-now':String(clock.at),'x-rate':String(rate),'x-team':team}});return {status:r.status,body:await r.json()};};
 return {event,released,expiredRookie,mfl,clock,rate,sql,restart,open,api,log,asked,sends,odd,outside,base,browser,signIns,
  /** The next request like this one goes wrong between the page and the server: 'never' (it doesn't arrive), 'answer lost', a function (something that happens after it left the page and before the server has it), or 'repeated' (the browser sends it twice by itself, as Chrome does after a dropped connection). */
  between(when,how){trouble.push({when,how});},
  /** The next send reaches the made-up MFL's door and waits there for the function given. */
  holdSend(fn){holds.push(fn);},
  /** The next read of this kind waits there. */
  holdRead(type,fn){readHolds.push({type,fn});},
  async close(){await browser.close();front.closeAllConnections();preview.closeAllConnections();await Promise.all([new Promise(r=>front.close(r)),new Promise(r=>preview.close(r))]);await mf.dispose();}};
}
