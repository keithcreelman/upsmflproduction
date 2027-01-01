// Past auctions: the approved totals, a season's results only for the owner of that season, and the winning bid as a record nothing later can change.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {APP} from './lib/files.mjs';
import {pinned} from './lib/pinned.mjs';
import {playerIndex} from '../src/data/player_index.js';
import {AUCTION_HISTORY,OWNER_SINCE} from '../src/data/auction_history.js';
import {auctionWins,byTeam} from '../src/components/auction/auction_model.js';
import {seasonRows,franchiseResearch,shares,afterWin,contractsById,seasonsText} from '../src/components/auction/auction_past.js';
const {rooms,league}=await pinned(APP,{league:true});
const index=playerIndex(league),IDS=Object.keys(OWNER_SINCE).sort(),wins={faa:auctionWins(league.transactions,index,'freeAgentAuction'),era:auctionWins(league.transactions,index,'expiredRookieAuction')},x={since:OWNER_SINCE,history:AUCTION_HISTORY,season:league.season,wins:wins.faa,replay:rooms,index,ids:IDS};
test('every season reads the approved totals, and 2021 had no Expired Rookie Auction in May',()=>{
 const rows=seasonRows({history:AUCTION_HISTORY,season:2026,wins,replay:rooms}),brief=a=>a&&[a.nominations,a.won,a.total,a.top[0],a.top[1]];
 assert.deepEqual(rows.map(r=>[r.season,...brief(r.faa)]),[[2026,184,182,1315000,'Josh Allen',88000],[2025,171,171,798000,'Christian McCaffrey',56000],[2024,188,185,776000,'Tyreek Hill',61000],[2023,166,163,670000,'Derrick Henry',94000],[2022,187,187,1048000,'Tom Brady',66000],[2021,182,179,758000,'Keenan Allen',60000]]);
 assert.deepEqual(rows.map(r=>r.era&&[r.era.won,r.era.total]),[[14,37000],[13,55000],[14,259000],[20,445000],[17,222000],null]);
 assert.equal(rows[0].faa.atLow,98);for(const s of AUCTION_HISTORY)for(const a of [s.faa,s.era])if(a){assert.equal(a.teams.reduce((n,t)=>n+t[1],0),a.won);assert.equal(a.teams.reduce((n,t)=>n+t[2],0),a.total);}
});
test('a season belongs to the owner of that season; a franchise nobody is on record for stops the page',()=>{
 const rows=new Map(franchiseResearch(x).map(r=>[r.franchiseId,r])),said=id=>{const r=rows.get(id);return [seasonsText(r.seasons),r.won,r.total,r.high.amount,r.high.season];};
 assert.deepEqual(said('0008'),['2021–26',111,573000,94000,2023]);assert.deepEqual(said('0006'),['2025–26',24,84000,13000,2025]);assert.deepEqual(said('0005'),['2023–26',64,279000,41000,2023]);
 // The owner before 2023 paid the most of 2021. Today's owner of the same franchise never gets that bid.
 assert.equal(AUCTION_HISTORY.find(s=>s.season===2021).faa.top[2],'0002');assert.deepEqual(said('0002'),['2023–26',50,248000,55000,2026]);
 assert.throws(()=>franchiseResearch({...x,since:{...OWNER_SINCE,'0002':undefined}}),/No owner on record/);
 const unknown=franchiseResearch({...x,wins:wins.faa.map((w,i)=>i?w:{...w,amount:null})}).find(r=>r.franchiseId===wins.faa[0].franchiseId);assert.equal(unknown.total,null);assert.equal(unknown.average,null);
 assert.deepEqual(shares([60,30,0,0,0,0],3,10),[['QB',60],['RB',30]],'what went to an unlisted position still counts in the whole');assert.deepEqual(shares([0,0,0,0,0,0]),[]);
});
test('a trade, a cut or a new contract later never changes the winning bid, and none of them passes for it',()=>{
 const contracts=contractsById(league),find=name=>wins.faa.find(w=>w.name===name&&w.franchiseId==='0008'),after=(w,l=league,c=contracts)=>afterWin(w,{snapshot:l,contracts:c}),tidy=find('Chigoziem Okonkwo');
 const a=after(tidy);assert.equal(tidy.amount,7000);assert.deepEqual([a.election,a.schedule,a.total],['2-year · front-loaded (MYAC)',[11000,3000],14000]);
 assert.deepEqual([after(find('Jacoby Brissett')).election,after(find('Dak Prescott')).state,after(find('Dak Prescott')).schedule],['Kept 1 year','left',null]);
 // the same season after more has happened: he's restructured, then traded away. The auction's own rows are the same, to the dollar.
 const w0=JSON.stringify([wins.faa.map(w=>[w.playerId,w.franchiseId,w.amount,w.at]),byTeam(wins.faa,IDS).map(t=>[t.franchiseId,t.won,t.spent])]),moved={...league,transactions:{...league.transactions,rows:[{at:tidy.at+9000000,kind:'trade',franchiseId:'0008',partnerId:'0001',added:[],removed:['p'+tidy.playerId],amount:null,byCommissioner:false},...league.transactions.rows]},contracts:{...league.contracts,rows:league.contracts.rows.map(c=>c.playerId===tidy.playerId?{...c,franchiseId:'0001',currentSalary:1000,tcv:2000,salarySchedule:[1000,1000]}:c)}};
 const again=auctionWins(moved.transactions,playerIndex(moved),'freeAgentAuction');assert.equal(JSON.stringify([again.map(w=>[w.playerId,w.franchiseId,w.amount,w.at]),byTeam(again,IDS).map(t=>[t.franchiseId,t.won,t.spent])]),w0);
 const b=after(again.find(w=>w.playerId===tidy.playerId),moved,contractsById(moved));assert.deepEqual([b.state,b.schedule,b.total],['left',null,null]);
 // back on the roster after a cut: his contract now is a different one, so it's never shown as this win's schedule
 const back=wins.faa.map(w=>after(w)).filter(r=>r.state==='again');assert.ok(back.length);assert.ok(back.every(r=>r.schedule===null&&r.total===null&&/acquired again/.test(r.election)));
});
test('the word the league dropped for a player auction is in no page of this site',()=>{
 const files=dir=>readdirSync(dir).flatMap(f=>{const p=dir+'/'+f;return statSync(p).isDirectory()?files(p):/\.js$/.test(f)?[p]:[];}),found=[];
 // data files hold real names and published stories; a comment is not on a page, and neither is the list that bans the word
 for(const f of files(APP+'/src').filter(f=>!/\/src\/(data|live\/phone)\//.test(f))){const text=readFileSync(f,'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm,'').replace(/^export const BANNED_WORDS.*$/m,'');for(const m of text.matchAll(/(?<![a-z-])lots?(?![a-z-])/gi))if(!/a lot|lots of/i.test(text.slice(m.index-3,m.index+8)))found.push(f.slice(APP.length)+': '+text.slice(m.index-30,m.index+20));}
 assert.deepEqual(found,[]);
});
