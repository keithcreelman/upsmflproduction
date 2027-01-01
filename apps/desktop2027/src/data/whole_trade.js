// One trade from a player's history, whole: what each team got. Read from the season's recorded moves; nothing is guessed when a side is empty.
import {franchiseById} from './sim_franchises.js';
import {amountOrUnknown} from '../format/index.js';
const team=id=>franchiseById(id)?.name??'A UPS team that isn’t identified';
const pick=ref=>{const [year,round,rest]=ref.slice(1).split('-');return ref[0]==='d'?year+' pick '+round+'.'+rest:year+' Round '+round+' pick ('+team(rest)+')';};
/** move: one of the player's own moves. -> {at, byCommissioner, sides: [{franchiseId, got: [{playerId, text}]}]} or null. */
export function wholeTrade(transactions,playerId,move){
 if(move.kind!=='trade')return null;
 const ref='p'+playerId,row=transactions?.rows.find(r=>r.kind==='trade'&&r.at===move.at&&[...r.added,...r.removed].includes(ref));if(!row)return null;
 const names=new Map(transactions.players.map(p=>['p'+p.playerId,p])),item=r=>r[0]==='p'?{playerId:r.slice(1),text:names.get(r)?.name??'Name not listed',pos:names.get(r)?.position??null}:{playerId:null,text:r[0]==='m'?amountOrUnknown(Number(r.slice(1)))+' in traded salary':pick(r)};
 return {at:row.at,byCommissioner:row.byCommissioner,sides:[{franchiseId:row.franchiseId,got:row.added.map(item)},{franchiseId:row.partnerId,got:row.removed.map(item)}]};
}
