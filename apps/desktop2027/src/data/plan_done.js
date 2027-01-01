// Which steps of a plan have really happened, read from what the league shows and never from what was sent. Pure.
//   doneFinder({franchiseId, moves, log}) -> f(move) -> {at: seconds} or null
//     moves   MFL's own list of moves for the season, or null        log   the league's contract record (contract_log.js rows), or null
// A step is done when the same thing is on record for this team after the step went into the plan (move.since, milliseconds). A cut planned before that was
// kept needs no day: a player on the roster when it was planned and dropped by this team can only be the same cut. Terms that differ from the plan aren't it.
const LOGGED={ext:'extension',tag:'tag',rs:'restructure',mym:'mym'},DROPS=['freeAgent','blindBid','commissioner','expiredRookieAuction','freeAgentAuction'];
const sameList=(a,b)=>a.length===b.length&&[...a].sort().join()===[...b].sort().join(),people=refs=>refs.filter(r=>r[0]==='p').map(r=>r.slice(1));
export function doneFinder({franchiseId,moves,log}){
 const mine=(moves??[]).filter(r=>r.franchiseId===franchiseId||r.partnerId===franchiseId),deals=(log??[]).filter(r=>r.team===franchiseId&&!r.void);
 const after=m=>r=>Number.isFinite(m.since)&&r.at*1000>=m.since,newest=l=>l.length?{at:Math.max(...l.map(r=>r.at))}:null;
 return m=>{
  if(m.k==='cut'){const ref='p'+m.id,own=mine.filter(r=>r.franchiseId===franchiseId),drops=own.filter(r=>DROPS.includes(r.kind)&&r.removed.includes(ref)),last=newest(drops);
   if(!last||m.since&&!drops.some(after(m)))return null;
   return mine.some(r=>r.at>last.at&&(r.added.includes(ref)||r.kind==='trade'&&r.removed.includes(ref)))?null:last;}   // back on the team since: that cut was an earlier one
  if(m.k==='up')return newest(mine.filter(r=>r.franchiseId===franchiseId&&r.kind==='taxi'&&r.removed.includes('p'+m.id)).filter(after(m)));
  if(m.k==='trade'){if(!m.out.length&&!m.in.length)return null;
   return newest(mine.filter(r=>r.kind==='trade').filter(after(m)).filter(r=>{const sent=r.franchiseId===franchiseId,other=sent?r.partnerId:r.franchiseId,[out,got]=sent?[r.removed,r.added]:[r.added,r.removed];
    // a future pick is the same pick; one MFL already gave a slot can only be counted
    const samePicks=(refs,keys)=>{const all=refs.filter(x=>x[0]==='f'||x[0]==='d');return all.length===keys.length&&all.every(x=>x[0]==='d'||keys.includes(x.slice(1)));},cash=refs=>refs.filter(x=>x[0]==='m').reduce((a,x)=>a+Number(x.slice(1)),0);
    return other===m.fid&&sameList(people(out),m.out)&&sameList(people(got),m.in)&&samePicks(out,m.po)&&samePicks(got,m.pi)&&cash(out)===m.cs&&cash(got)===m.cg;}));}
  const kind=LOGGED[m.k];if(!kind)return null;
  return newest(deals.filter(r=>r.kind===kind&&r.player===m.id).filter(after(m)).filter(r=>m.k==='ext'?r.was&&r.now.years.length-r.was.years.length===m.years&&(m.first==null||r.now.years.includes(m.first)):m.k==='mym'?r.now.years.length===m.years:m.k==='rs'?r.now.years.join()===m.to.join():true));
 };
}
/**
 * A planned step the league already shows, or that was sent from this site and confirmed, so it is never counted a second time on top of the real contract.
 *   yearsOf(id) -> the salaries on record now, or null        sends: this owner's own sends (live/pending.js), completed ones used
 * A step's `was` is what it changed on the day it was planned. When the first season it added pay to is on the contract now, that year isn't new any more.
 */
const ACTION={ext:'extension',mym:'mym',tag:'tag',rs:'restructure',opt:'rookie_option'},nothing=v=>v==null||v===0||Array.isArray(v)&&v[0]===0&&v[1]===0;
export function shownFinder({yearsOf,sends=[],now}){
 return m=>{
  if(!ACTION[m.k])return null;
  const years=yearsOf(m.id);if(!years)return null;
  const same=m.k==='rs'?Array.isArray(m.to)&&years.slice(1).join()===m.to.join():true,first=Array.isArray(m.was)?m.was.findIndex((v,i)=>i>0&&!nothing(v)):-1;
  const sent=sends.find(r=>r.state==='completed'&&r.action===ACTION[m.k]&&r.playerId===String(m.id)&&!(Number.isFinite(m.since)&&r.doneAt<m.since));
  if(sent&&same&&(!m.years||m.k==='mym'&&years.length===m.years||m.k==='ext'&&years.length>m.years))return {at:sent.doneAt/1000};
  const added=m.k==='ext'?m.years:m.k==='mym'?m.years-1:0;
  return added&&first>0&&years.length===first+added?{at:(m.since??now)/1000,guess:true}:null;
 };
}
