// Local Git-backed source only; shared reconciliation is runtime portable.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { reconcileSnapshot,SOURCE } from './standings_reconcile.mjs';
export { reconcileSnapshot,SOURCE } from './standings_reconcile.mjs';
const refuse=why=>{throw Error('Standings snapshot refused: '+why);};
export function checkedSnapshot(read){
  const raw={};
  for(const [name,digest] of Object.entries(SOURCE.digests)){
    const bytes=read(name);
    if(createHash('sha256').update(bytes).digest('hex')!==digest)refuse('source digest mismatch: '+name);
    raw[name]=JSON.parse(bytes.toString('utf8'));
  }
  return reconcileSnapshot(raw);
}
export function readTrackedSnapshot(cwd){
  // Git object reads only. No checkout, fetch, auth token, MFL, Worker, or database.
  return checkedSnapshot(name=>execFileSync('git',['show',SOURCE.commit+':'+SOURCE.folder+'/'+name+'.json'],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']}));
}
