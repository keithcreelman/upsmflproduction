// Made-up expected points in the shape the private folder has. Nothing here is a real player's figure: they are arithmetic on the week number.
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createHash} from 'node:crypto';
export const FIELDS=['comparable','expected','source_differs_from_box'],OK=Object.freeze({QB:'provisional',RB:'validated',WR:'validated',TE:'validated'});
const sha=t=>createHash('sha256').update(t).digest('hex');
/** Every player given, one line a week: comparable 10 + the week, expected 9.5 + the week. */
export const lines=(players,through)=>players.map(p=>[p.id,p.pos,Array.from({length:through},(_,i)=>[i+1,11+i,10.5+i])]);
export const seasonFile=(season,through,players,more={})=>({season,through,method:'xfp-complete-1',fields:FIELDS,positions:['QB','RB','WR','TE'],players,...more});
/** What the app reads: the same thing scripts/lib/expected_points_snapshot.mjs makes. */
export const madeUpBook=(seasons,status=OK)=>({method:'xfp-complete-1',season:Math.max(...Object.keys(seasons).map(Number)),through:14,status,why:{},seasons});
/** A private folder on disk. change(validation) may return another status record, or null for none; spoil: file names changed after the check. */
export function folder(files,{status=OK,change=v=>v,spoil=[]}={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ups-xfp-')),listed={};
 for(const f of files){const name='expected_'+f.season+'.json',text=JSON.stringify(f);listed[name]=sha(text);fs.writeFileSync(path.join(dir,name),text+(spoil.includes(name)?' ':''));}
 const v=change({method:'xfp-complete-1',run:'2026-12-31T07:01:32',seasons:files.map(f=>f.season),through:files.at(-1).through,files:listed,positions:Object.fromEntries(Object.entries(status).map(([p,s])=>[p,{status:s,missed:s==='suspended'?['made up']:[]}]))});
 if(v)fs.writeFileSync(path.join(dir,'validation.json'),typeof v==='string'?v:JSON.stringify(v));
 return {dir,done:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
