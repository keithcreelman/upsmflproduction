// Tag prices: the copy runs beside the reviewed original (read from git history), and the deadline averages match their record. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {TAG_BASELINE_2026 as B} from '../src/data/tag_baseline_2026.js';
import {TAG_BANDS,tagGroup,tagSide,tagFloor,bandPrices,pointsRanks,tagPrice,tagText} from '../src/data/tag_prices.js';
import {tagBoard,tagEstimate,tagPriceList,tagBasis} from '../src/data/tag_plan.js';
const APP=join(dirname(fileURLToPath(import.meta.url)),'..');
// The branches may be cleaned up one day: then the comparison is skipped and says so, and the pinned numbers below still hold.
const git=spec=>{try{return execFileSync('git',['show',spec],{cwd:APP,maxBuffer:32*1024*1024,encoding:'utf8',stdio:['ignore','pipe','ignore']});}catch{return null;}};
const record=git('origin/claude/tag-baseline-file-2026:data/tag_baselines/2026_week1_deadline.json'),code=git('a3ea10732:worker/src/tag_estimates.js')??git('origin/claude/tag-estimates-route-b:worker/src/tag_estimates.js');
const temp=mkdtempSync(join(tmpdir(),'ups-tag-'));test.after(()=>rmSync(temp,{recursive:true,force:true}));
const prices=bandPrices(B.rows);

test('the deadline averages: same players, positions, averages and squads as the approved record',{skip:!record&&'the record’s branch isn’t in this copy of the repository'},()=>{
 const source=JSON.parse(record);
 const kind=c=>String(c).toLowerCase(),flat=source.rows.map(r=>[String(r.player_id),r.position,r.aav,kind(r.class),r.roster_status==='TAXI_SQUAD']).sort((a,b)=>a[0]<b[0]?-1:1);
 assert.deepEqual(B.rows.map(r=>[r.id,r.position,r.average,r.kind,r.taxi]).sort((a,b)=>a[0]<b[0]?-1:1),flat);
});
test('the deadline averages haven’t changed since they were copied',()=>{
 assert.equal(B.rows.length,480);assert.equal(new Set(B.rows.map(r=>r.id)).size,480);assert.deepEqual([B.season,B.status],[2026,'APPROVED']);
 const digest=createHash('sha256').update(JSON.stringify(B.rows.map(r=>[r.id,r.position,r.average,r.kind,r.taxi,r.reserve]))).digest('hex');
 assert.equal(digest,'ebbf33a8f16b85df9ac62b9f0e041b4f9814e0b0a1acb3cb20796c3d1550a613');
});
test('every price equals the original, for every position, rank and average',{skip:!code&&'the original’s branch isn’t in this copy of the repository'},async()=>{
 const f=join(temp,'tag_estimates.mjs');writeFileSync(f,code);const T=await import(pathToFileURL(f));
 const theirs=T.buildTierBids(B.rows.map(r=>({pid:r.id,pos:r.position,aav:r.average,st:r.taxi?'TAXI_SQUAD':'ROSTER',name:r.id})),T.TAG_TIER_BANDS);
 for(const [g,bands] of Object.entries(TAG_BANDS)){
  assert.deepEqual(prices[g],T.TAG_TIER_BANDS[g].map(b=>theirs[g][b.tier]),g);
  assert.deepEqual(bands.map(b=>[b.from,b.to]),T.TAG_TIER_BANDS[g].map(b=>[b.rankMin,b.rankMax]),g);
  for(let rank=0;rank<=45;rank++)for(const average of [0,1000,4999,9091,14000,50000,50001,64000]){
   const mine=tagPrice({position:g,rank:rank||null,average,prices}),t=T.priceVeteran({group:g,rank,baselineAav:average,tierBids:theirs,bands:T.TAG_TIER_BANDS});
   assert.deepEqual([mine.price,mine.bandPrice,mine.floor,mine.band===null?0:mine.band+1,mine.from==='floor'],[t.estimate,t.tierPrice,t.floor,t.tier,t.governedBy==='floor'],[g,rank,average].join(' '));
  }
 }
 for(const p of ['QB','RB','WR','TE','LB','DE','DT','DL','CB','S','DB','PK','PN','K','XX','',null])assert.equal(tagGroup(p),T.groupOf(p));
 const rows=B.rows.map((r,i)=>({id:r.id,position:r.position,points:(i*37)%90,name:'P'+(i%50)}));
 assert.deepEqual([...pointsRanks(rows)].map(([id,{tied,...r}])=>[id,r]),[...T.rankPlayers(rows.map(r=>({pid:r.id,group:r.position,points:r.points,name:r.name})))]);
});
test('110% of the average, up to the next $1,000, with no rounding slip',()=>{
 assert.deepEqual([14000,50000,50001,9000,0,null].map(tagFloor),[16000,55000,56000,10000,0,0]);
 const a=tagPrice({position:'WR',rank:60,average:50000,prices});assert.deepEqual([a.price,a.from],[55000,'floor']);
});
test('running backs: the second price covers ranks 5 to 12',()=>{
 const pool=bandPrices(Array.from({length:31},(_,i)=>({position:'RB',average:(40-i)*1000,taxi:false})));
 assert.deepEqual(pool.RB,[39000,33000,19000]);
 const at=rank=>tagPrice({position:'RB',rank,average:0,prices:pool}).price;assert.deepEqual([1,4,5,8,9,12,13,40].map(at),[39000,39000,33000,33000,33000,33000,19000,19000]);
});
test('taxi salaries don’t count toward a price; no rank pays the lowest; kickers and punters pay $1,000 more',()=>{
 assert.deepEqual(bandPrices([{position:'TE',average:9000,taxi:true},{position:'TE',average:5000,taxi:false}]).TE,[5000,0,0]);
 assert.equal(tagPrice({position:'QB',rank:null,average:0,prices}).price,Math.min(...prices.QB));
 assert.equal(tagPrice({position:'PN',rank:9,average:3000,prices}).price,4000);assert.equal(tagPrice({position:'PK',rank:null,average:null,prices}).price,1000);
 assert.equal(tagPrice({position:'??',rank:1,average:1000,prices}),null);assert.deepEqual(['QB','TE','DE','PK','PN','S',''].map(tagSide),['offense','offense','defense','defense','defense','defense',null]);
});
const league=(over={})=>({season:2026,playerScores:{throughWeek:14,rows:[]},rosters:{rows:[]},...over});
test('no estimate: an expiring rookie, a player tagged last time, an unknown position, and a season with no averages',()=>{
 const board=tagBoard(league(),2027),ask=(who,b=board)=>tagEstimate(b,{id:'1',position:'WR',kind:'vet',...who});
 for(const r of [ask({kind:'rookie'}),ask({kind:'tag'}),ask({position:'XX'}),ask({},tagBoard(league(),2028))]){assert.equal(r.ok,false);assert.equal(r.price,null);assert.ok(r.why);}
 assert.match(ask({kind:'tag'}).why,/auction/);
});
test('ranks: Weeks 1 to 17, as the written rule has it (C8), everyone in the league counts, and a price without a rank says it could be higher',()=>{
 const weeks=(n,late=0)=>[...Array(14).fill(n),late],rows=[1,2,3,4,5,6,7].map(i=>({playerId:'9'+i,weeks:weeks(20-i)}));rows.push({playerId:'77',weeks:weeks(1,0)});rows.push({playerId:'78',weeks:weeks(1,500)});
 const people=rows.map(r=>({playerId:r.playerId,name:'N'+r.playerId,position:'WR'}));
 const s=league({playerScores:{throughWeek:15,rows:[]},everyone:{throughWeek:15,rows},market:{rows:people}});s.playerScores.rows=rows.slice(0,1);
 const board=tagBoard(s,2027),t=tagEstimate(board,{id:'77',position:'WR',kind:'vet'}),late=tagEstimate(board,{id:'78',position:'WR',kind:'vet'});
 assert.equal(late.rank,1,'a big Week 15 counts');assert.equal(late.price,prices.WR[0]);assert.equal(t.rank,9);assert.equal(t.price,prices.WR[1]);assert.equal(board.final,false,'Weeks 16 and 17 are still to come');assert.match(tagBasis(board),/Weeks 1 to 15.*Weeks 1 to 17/);
 const none=tagEstimate(tagBoard(league(),2027),{id:'77',position:'WR',kind:'vet'});assert.equal(none.atLeast,true);assert.match(none.notes.join(' '),/could be higher/);
 assert.match(tagBasis(tagBoard(league({playerScores:{throughWeek:9,rows:rows.map(r=>({...r,weeks:r.weeks.slice(0,9)}))},market:{rows:people}}),2027)),/Weeks 1 to 9, only weeks on a UPS active roster.*can still change/);
});
test('the price list has every position and no made-up amount',()=>{
 const list=tagPriceList(tagBoard(league(),2027));assert.deepEqual(list.map(g=>g.group),['QB','RB','WR','TE','DL','LB','DB','PK']);
 for(const g of list)for(const r of g.rows)assert.ok(g.group==='PK'?r.price===null:r.price>=1000);assert.deepEqual(tagPriceList(tagBoard(league(),2028)),[]);
});
test('the contract text for a tag has the form the 1.0 site sends',()=>{
 const text=(position,rank,average)=>tagText(tagPrice({position,rank,average,prices:bandPrices([{position:'DB',average:4000,taxi:false},...Array(11).fill({position:'DB',average:2000,taxi:false})])}));
 assert.equal(text('CB',9,1000),'CL 1| TCV 2K| AAV 2K| GTD 1.5K| Tag| Tier 2| Formula: Avg Top 7-12 DB AAV');
 assert.match(text('S',9,9000),/^CL 1\| TCV 10K\| AAV 10K\| GTD 7\.5K\| Tag\| Tier 2\| Formula: Avg Top 7-12 DB AAV \| 10% AAV floor \(rounded up to \$1K\)$/);
});
