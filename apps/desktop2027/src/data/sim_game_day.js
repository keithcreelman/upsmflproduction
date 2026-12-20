// Sample display slots, not the shared league lineup engine. No eligibility or save authority.
import {samplePlayers} from './sim_players.js';
import {homeFixtures,simAt} from './sim_scenarios.js';
import {SIM_FRANCHISES} from './sim_franchises.js';
const DEF=['DL','LB','DB'], FLEX=['RB','WR','TE'];
export const SLOT_DEFS=Object.freeze([
 ['QB',['QB'],1,'Offense'],['RB 1',['RB'],4,'Offense'],['RB 2',['RB'],5,'Offense'],['WR 1',['WR'],8,'Offense'],['WR 2',['WR'],9,'Offense'],['TE',['TE'],13,'Offense'],['Flex 1',FLEX,10,'Offense'],['Flex 2',FLEX,6,'Offense'],['Superflex',['QB',...FLEX],2,'Offense'],
 ['K',['PK'],15,'Kicker and punter'],['P',['PN'],16,'Kicker and punter'],
 ['DL 1',['DL'],17,'Defense'],['DL 2',['DL'],18,'Defense'],['LB 1',['LB'],20,'Defense'],['LB 2',['LB'],21,'Defense'],['DB 1',['DB'],24,'Defense'],['DB 2',['DB'],26,'Defense'],['Def flex',DEF,19,'Defense']
]);
export function gameModel(id,scenarioId){
 const home=homeFixtures(id).matchup;
 const players=samplePlayers(id).filter(p=>p.ownership==='My roster');
 const slots=SLOT_DEFS.map(([name,allowed,playerId,group],i)=>({key:'slot-'+i,name,allowed,playerId:scenarioId==='week'&&i===17?null:playerId,group}));
 const count=slots.filter(s=>s.playerId!=null).length;
 const base=Math.floor(home.myProjected/count);
 let remaining=home.myProjected-base*count;
 const starters=new Map(slots.filter(s=>s.playerId!=null).map(s=>[s.playerId,base+(remaining-->0?1:0)]));
 const pool=players.map(p=>({...p,projection:starters.get(p.id)??(Number.isFinite(p.ppg)?Math.round(p.ppg):null),locked:scenarioId==='week'&&p.id===1,kickoff:simAt((scenarioId==='week'&&p.id===1?-2:p.id%3===0?26:50)*3600000)}));
 return {home,slots,pool,scoreboard:SIM_FRANCHISES.map(f=>({franchise:f,score:f.id===id||home.opponents.some(o=>o.franchiseId===f.id)?0:null,projection:f.id===id?home.myProjected:home.opponents.find(o=>o.franchiseId===f.id)?.projected??null}))};
}
export function lineupRows(model,changes={}){
 return model.slots.map(s=>({...s,player:model.pool.find(p=>p.id===(Object.hasOwn(changes,s.key)?changes[s.key]:s.playerId))??null,changed:Object.hasOwn(changes,s.key)}));
}
export function availablePlayers(model,changes,key){
 const rows=lineupRows(model,changes),slot=rows.find(s=>s.key===key);
 if(!slot||slot.player?.locked)return [];
 const used=new Set(rows.filter(s=>s.key!==key).map(s=>s.player?.id));
 return model.pool.filter(p=>!used.has(p.id)&&!p.locked&&slot.allowed.includes(p.pos)&&!['Out','Injured reserve'].includes(p.injury));
}
export function projection(rows){
 const selected=rows.filter(r=>r.player);
 if(selected.some(r=>!Number.isFinite(r.player.projection)))return null;
 return selected.reduce((sum,r)=>sum+r.player.projection,0);
}
