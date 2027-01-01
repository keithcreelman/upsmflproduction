// Cap adjustments kept with this build: this season's entries, and earlier seasons with what confirms each one. Pure.
// Every earlier entry is Verified, Partly documented or Unresolved. A record that is missing is never read as a clean one.
//   Verified            MFL posted it, and the league's own record of the same trade or cut has the same team and amount (and, for a cut, the same player)
//   Partly documented   MFL posted it and says what kind it is, but nothing else here has the same amount, or it is one total for several cuts
//   Unresolved          MFL posted it without a reason this site can read, or the same line is posted twice
export const STATUS=Object.freeze({V:'Verified',P:'Partly documented',U:'Unresolved'});
export const STATUS_RULE='Earlier seasons. Each entry is Verified, Partly documented or Unresolved. A missing record is never read as a clean one.';
export const PAST_KINDS=Object.freeze({cut:'Cut penalty',cuts:'Cut penalties, one total',trade:'Traded salary',fine:'Missed nomination or auction fine',round:'Rounding',credit:'Credit or offset',other:'No reason recorded'});
/** What one of MFL's older lines is, without keeping its words. */
export function pastEntry(text){
 const t=String(text??'').trim(),cut=/^Dropped\s+(.+?),\s*(.+?)\s+[A-Z]{2,3}\*?\s+(?:QB|RB|WR|TE|PK|PN|K|P|DT|DE|LB|CB|S)\b/.exec(t);
 if(cut)return {kind:'cut',player:cut[2].replace(/\*$/,'')+' '+cut[1]};
 const kind=/^Dropped/.test(t)?'cut':/rounding/i.test(t)?'round':/nomination|auction[ _-]*penalty/i.test(t)?'fine':/^(20\d\d|cap|off|prior year|current year)[\s\S]*penalt/i.test(t)?'cuts'
  :/offset allowance|offset|credit|relief|adjustment|optout|load/i.test(t)?'credit':/trade|\||split traded|mahomes|^(LH|HT|RDC)-/i.test(t)?'trade':'other';
 return {kind,player:null};
}
const plain=name=>String(name??'').toLowerCase().replace(/[^a-z]/g,'');
/** Matches each entry with the league's own trades and cuts, one to one. rows: {team, amount, kind, player, text}. */
export function confirm(rows,report){
 const trades=report.filter(r=>r.adjustment_type==='TRADED_SALARY').map(r=>({team:r.franchise_id,amount:r.amount})),cuts=report.filter(r=>r.adjustment_type!=='TRADED_SALARY').map(r=>({team:r.franchise_id,amount:r.amount,name:plain(r.player_name.split(', ').reverse().join(' '))})),seen=new Set();
 const take=(list,test)=>{const i=list.findIndex(test);if(i<0)return false;list.splice(i,1);return true;};
 return rows.map(r=>{
  const key=[r.team,r.amount,r.text].join('|'),twice=['cut','trade'].includes(r.kind)&&/[a-z]{3}/i.test(r.text)&&!/^traded?[ _]?salary$/i.test(r.text)&&seen.has(key);seen.add(key);
  const status=twice||r.kind==='other'?'U':r.kind==='trade'?take(trades,t=>t.team===r.team&&t.amount===r.amount)?'V':'P':r.kind==='cut'&&r.player?take(cuts,c=>c.team===r.team&&c.amount===r.amount&&c.name===plain(r.player))?'V':'P':'P';
  return {...r,status};
 });
}
/** This season's entries in the shape the live answer has, for a team whose total is still MFL's; otherwise null. saved: SAVED_ADJUSTMENTS. */
export function savedList(saved,season,franchiseId,total){
 const t=saved?.season===season?saved.now.find(([id])=>id===franchiseId):null;if(!t)return null;
 return {franchiseId,total:t[1],agrees:t[1]===total,savedOn:saved.savedOn,items:t[2].map(([posted,category,amount,playerId,playerName,cutDate,detail,was])=>({posted,category,amount,playerId,playerName,cutDate,detail,was:was&&{type:was[0],salary:was[1],length:was[2],left:was[3],total:was[4]}}))};
}
export const pastSeasons=saved=>(saved?.past??[]).map(([y])=>y).sort((a,b)=>b-a);
/** One team's entries in an earlier season, newest first, with a count of each status; null when that season isn't on record here. */
export function pastList(saved,season,franchiseId){
 const all=saved?.past.find(([y])=>y===season)?.[1];if(!all)return null;
 const items=all.filter(([team])=>team===franchiseId).map(([,posted,kind,amount,player,status])=>({posted,kind,amount,player,status})).sort((a,b)=>String(b.posted).localeCompare(String(a.posted)));
 return {season,items,total:items.reduce((a,r)=>a+r.amount,0),count:Object.fromEntries(Object.keys(STATUS).map(k=>[k,items.filter(r=>r.status===k).length]))};
}
