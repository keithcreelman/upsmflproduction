// Past seasons belong to that season's owner. Made-up owners and teams throughout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ownershipFrom} from '../scripts/lib/ownership_register.mjs';
import {madeBy,FORMER} from '../src/components/draft/draft_model.js';
const IDS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
// 0001 changed hands after 2024. The new owner had 0002 before that. 0002's owner of 2025 is spelled two ways.
export const register=()=>({schema:1,owner_aliases:{'Robert Two':'Bob Two'},rows:[2024,2025].flatMap(season=>IDS.map((franchise_id,i)=>({season,franchise_id,team_name:'Team '+(i+1)+' of '+season+(i===4?' 🔨':''),owner:
  season===2024&&i===0?'Gone Owner':season===2024&&i===1?'Moved Owner':season===2025&&i===0?'Moved Owner':season===2025&&i===1?'Bob Two':season===2024&&i===2?'Robert Two':season===2025&&i===2?'New Three':'Owner '+(i+1)}))),
 finals:[{season:2024,champion:'Gone Owner',champion_franchise_id:'0001',champion_team:'Team 1 of 2024'}]});
test('a past season is credited to its own owner and team name, never to who has the franchise today',()=>{
 const o=ownershipFrom(register(),2025);
 assert.equal(o.todaysTeam(2024,'0001'),null,'an owner who left has no team today');
 assert.equal(o.todaysTeam(2024,'0002'),'0001','an owner who changed franchises keeps his own past');
 assert.equal(o.todaysTeam(2024,'0003'),'0002','two spellings are one person');
 assert.equal(o.todaysTeam(2024,'0004'),'0004');
 assert.equal(o.teamName(2024,'0001'),'Team 1 of 2024');assert.equal(o.teamName(2024,'0005'),'Team 5 of 2024');
 assert.deepEqual(o.champion(2024),{franchiseId:'0001',teamName:'Team 1 of 2024'});
});
test('no owner on record, two owners, or a champion the owner row denies all stop the build',()=>{
 const o=ownershipFrom(register(),2025);
 for(const bad of [()=>o.teamName(2023,'0001'),()=>o.todaysTeam(2023,'0001'),()=>o.todaysTeam(2024,null),()=>o.champion(2025)])assert.throws(bad,/refused/);
 for(const mutate of [r=>r.rows.push({...r.rows[0],owner:'Second Owner'}),r=>r.rows.pop(),r=>r.rows[0].owner='',r=>r.rows[0].team_name=' ',r=>delete r.finals,r=>r.schema=2])
  {const r=register();mutate(r);assert.throws(()=>ownershipFrom(r,2025),/refused/);}
 for(const mutate of [r=>r.finals[0].champion='Moved Owner',r=>r.finals[0].champion_team='Team 1 of 2025',r=>r.finals.push({...r.finals[0]})])
  {const r=register();mutate(r);assert.throws(()=>ownershipFrom(r,2025).champion(2024),/refused/);}
});
test('draft history filter: a team lists the picks its current owner made, and earlier owners are a group of their own',()=>{
 const pick=(franchiseId,todaysTeamId)=>({franchiseId,todaysTeamId}),left=pick('0001',null),moved=pick('0002','0001'),kept=pick('0004','0004'),unknown=pick(null,null);
 const all=[left,moved,kept,unknown],by=who=>all.filter(p=>madeBy(p,who));
 assert.deepEqual(by('all'),all);assert.deepEqual(by('0001'),[moved]);assert.deepEqual(by('0002'),[]);assert.deepEqual(by('0004'),[kept]);assert.deepEqual(by(FORMER),[left]);
});
