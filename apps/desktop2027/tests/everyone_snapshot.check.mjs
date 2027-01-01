// Every player's scores, free agents' NFL teams and the projections: how they are captured, checked against the league's own weekly results, and what
// they may and may not change. Made-up players only, and the pinned file itself. No request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {APP} from './lib/files.mjs';
import {CAPTURE_PIN} from '../scripts/lib/capture_pin.mjs';
import {makeCapture,captureText,laterScores,reconcileEveryone,checkedCapture,sha,CAPTURE_PATH} from '../scripts/lib/everyone_snapshot.mjs';
import {wanted,address,collect,pinText} from '../scripts/capture_player_exports.mjs';
import {readPinnedBase} from '../scripts/lib/hosted_snapshot.mjs';
const AT='2026-12-23T16:00:00Z',N=600,ids=Array.from({length:N},(_,i)=>String(i+1));
const scoresOf=week=>Object.fromEntries(ids.map((id,i)=>[id,((i%40)+week/10).toFixed(1)]));
const bytes=o=>Buffer.from(JSON.stringify(o)),weekly=(root,week,map)=>bytes({[root]:{week:String(week),playerScore:Object.entries(map).map(([id,score])=>({id,score,week:String(week)}))}});
const people=()=>[...Array.from({length:1600},(_,i)=>({id:String(i+1),name:`Made${i+1}, Player`,position:i%2?'WR':'QB',team:i%5?'BUF':'FA'})),{id:'9901',name:'Bills, Buffalo',position:'TMQB',team:'BUF'},{id:'9902',name:'Bills, Buffalo',position:'Coach',team:'BUF'}];
const answers=(last=3,change=()=>{})=>{const a=[...Array.from({length:last},(_,i)=>({type:'playerScores',week:i+1,readAt:AT,bytes:weekly('playerScores',i+1,scoresOf(i+1))})),{type:'projectedScores',week:last+1,readAt:AT,bytes:weekly('projectedScores',last+1,{...scoresOf(last+1),2:''})},{type:'players',readAt:AT,bytes:bytes({players:{player:people()}})}];change(a);return a;};
const capture=change=>makeCapture(answers(3,change),{season:2026,unnamed:new Set(['5'])});
// Weeks 1 and 2 are the regular season here, Week 3 a finished playoff week. Player 1 is rostered, 2 is on the taxi squad, 4 to 6 are free agents.
const snapshot=()=>{const s=w=>Number(scoresOf(w)[1]);return {season:2026,throughWeek:2,postseason:{currentWeek:4},
 playerScores:{rows:[{playerId:'1',weeks:[s(1),null]},{playerId:'2',weeks:[null,null]}],lineups:[{week:1,players:[{playerId:'1',points:s(1)},{playerId:'4',points:Number(scoresOf(1)[4])}]}]},
 postseasonLineups:{rows:[{week:3,players:[{playerId:'1',points:s(3)}]}]},rosters:{rows:[{playerId:'1',position:'QB'},{playerId:'2',position:'WR'}]},
 market:{identified:1,rows:[{playerId:'4',name:'Known Name',position:'WR',nameSource:'x'},{playerId:'5',name:null,position:null,nameSource:null},{playerId:'6',name:null,position:null,nameSource:null},{playerId:'7000',name:null,position:null,nameSource:null}]}};};

test('a capture keeps only scores, positions, teams and projections; a blank is left out and team units are not players',()=>{
 const c=capture();assert.deepEqual(c.scores[1],[0.1,0.2,0.3]);assert.equal(Object.hasOwn(c.projected,'2'),false);assert.equal(c.teams[9901],undefined);assert.equal(c.teams[9902],undefined);
 assert.deepEqual(c.teams[5],['QB','BUF','Player Made5'],'a name is kept only for a player the older directory can’t name');assert.deepEqual(c.teams[4],['WR','BUF']);
 assert.deepEqual(JSON.parse(captureText(c)),c);assert.equal(c.sources.length,5);assert.ok(c.sources.every(s=>/^[0-9a-f]{64}$/.test(s.sha256)));
});
test('a wrong week, a short answer, a repeated player, a word for a number or a gap in the weeks refuses the capture',()=>{
 const set=(i,b)=>a=>{a[i].bytes=b;};
 for(const change of [set(0,weekly('playerScores',2,scoresOf(1))),set(0,weekly('playerScores',1,{1:'5.0'})),set(0,weekly('playerScores',1,{...scoresOf(1),3:'n/a'})),a=>a.splice(1,1),a=>{a[3].week=7;},a=>{a[0].readAt='today';},set(4,bytes({players:{player:people().slice(0,50)}})),
  a=>{const o=JSON.parse(a[0].bytes);o.playerScores.playerScore.push(o.playerScores.playerScore[0]);a[0].bytes=bytes(o);}])assert.throws(()=>capture(change),/refused/);
});
test('beside the league’s results: identical or refused, trimmed to finished weeks, and a name or team is only filled in, never replaced',()=>{
 const s=snapshot(),{everyone,projections,market}=reconcileEveryone(capture(),s);
 assert.equal(everyone.throughWeek,3);assert.equal(everyone.checkedScores,3);assert.deepEqual(everyone.rows.map(r=>r.playerId),['1','2','4','5','6']);assert.deepEqual(everyone.rows[3].weeks,[4.1,4.2,4.3]);
 assert.equal(projections.week,4);assert.deepEqual(projections.rows.map(r=>r.playerId),['1','4','5','6'],'nobody outside the league’s lists, and no zero for a blank');
 assert.deepEqual(market.rows.map(r=>[r.name,r.position,r.nflTeam]),[['Known Name','WR','BUF'],['Player Made5','QB','BUF'],[null,'WR','FA'],[null,null,null]]);assert.equal(market.identified,2);
 assert.deepEqual(s,snapshot(),'the daily snapshot itself is not touched');
 const later=snapshot();later.postseason.currentWeek=3;later.postseasonLineups.rows=[];assert.equal(reconcileEveryone(capture(),later).everyone.throughWeek,2,'a week the snapshot doesn’t have as finished is left out');
 for(const mutate of [s=>s.playerScores.lineups[0].players[0].points=0.2,s=>s.playerScores.lineups[0].players[1].points=null,s=>s.playerScores.rows[0].weeks[0]=9,s=>s.postseasonLineups.rows[0].players[0].points=1,s=>s.rosters.rows[0].position='TE',s=>s.market.rows[0].position='QB',s=>s.season=2025]){const x=snapshot();mutate(x);assert.throws(()=>reconcileEveryone(capture(),x),/refused/);}
});
test('a score MFL corrected after the league copy: refused until it is named, both answers kept, the league copy’s on the pages, and nothing else let through',()=>{
 const c=capture(),s=snapshot(),line=s.playerScores.lineups[0],id=line.players[0].playerId,was=line.players[0].points,now=was+1.3;c.scores[id][line.week-1]=now;
 assert.deepEqual(laterScores(c,s),[[line.week,id,was,now]]);assert.throws(()=>reconcileEveryone(c,s),/refused/);
 const named={...c,later:laterScores(c,s)},all=reconcileEveryone(named,s).everyone;assert.equal(all.rows.find(r=>r.playerId===id).weeks[line.week-1],was);assert.equal(all.checkedScores,2,'the one that differs isn’t called identical');assert.deepEqual(JSON.parse(captureText(named)).later,named.later);assert.equal(JSON.parse(captureText(named)).scores[id][line.week-1],now,'MFL’s own answer stays in the file');
 for(const later of [[[line.week,id,was,now+1]],[[line.week,id,was+1,now]],[...named.later,[1,'2',0,1]],[]])assert.throws(()=>reconcileEveryone({...c,later},s),/refused/);
 assert.throws(()=>reconcileEveryone({...capture(),later:named.later},s),/refused/,'a name for a difference that isn’t there');
});
test('the capture file’s fingerprints are of MFL’s own answers: the scores the league copy differs on are named, and shown as the league copy has them',()=>{
 const c=checkedCapture(fs.readFileSync(path.join(APP,CAPTURE_PATH))),s=readPinnedBase(APP);assert.deepEqual(laterScores(c,s),c.later??[]);for(const [week,id,was,now] of c.later??[]){assert.equal(c.scores[id][week-1],now);assert.equal(reconcileEveryone(c,s).everyone.rows.find(r=>r.playerId===id).weeks[week-1],was);}
});
test('the capture file is the pinned one, byte for byte, and has no owner, key or sign-in in it',()=>{
 const b=fs.readFileSync(path.join(APP,CAPTURE_PATH)),c=checkedCapture(b);
 assert.equal(c.season,2026);assert.equal(c.sources.filter(s=>s.type==='playerScores').length,CAPTURE_PIN.weeks);assert.equal(fs.readFileSync(path.join(APP,'scripts/lib/capture_pin.mjs'),'utf8'),pinText(CAPTURE_PIN));
 assert.deepEqual(Object.keys(c).filter(k=>k!=='later'),['league','season','sources','scores','teams','projected']);assert.doesNotMatch(b.toString(),/@|https?:|owner|cookie/i);
 assert.throws(()=>checkedCapture(Buffer.concat([b,Buffer.from(' ')])),/not the pinned one/);assert.equal(sha(b),CAPTURE_PIN.sha256);
});
test('asking MFL: public league exports only, one at a time with a wait, and never twice for the same answer',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ups-cap-'));
 try{
  const log=[],ask=async(url,o)=>{log.push(url);assert.equal(o.method,'GET');assert.deepEqual(Object.keys(o.headers),['Accept']);return {ok:true,text:async()=>'{}'};},wait=async ms=>{log.push(ms);};
  assert.equal(await collect(dir,2026,2,{ask,wait}),4);assert.deepEqual(log.filter(x=>typeof x==='number'),[1500,1500,1500]);assert.equal(typeof log[1],'number');
  assert.ok(log.filter(x=>typeof x==='string').every(u=>/^https:\/\/www48\.myfantasyleague\.com\/2026\/export\?TYPE=(playerScores|projectedScores|players)&L=74598(&W=\d+)?&JSON=1$/.test(u)));
  assert.equal(await collect(dir,2026,2,{ask,wait}),0);assert.equal(wanted(2).length,4);assert.equal(address(2026,{type:'players'}).includes('W='),false);
  fs.rmSync(path.join(dir,'players.json'));await assert.rejects(collect(dir,2026,2,{ask:async()=>({ok:false,status:429}),wait}),/429/);assert.equal(fs.existsSync(path.join(dir,'players.json')),false);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
