// Bench burns, for League › History › Records: the weeks a bench player beat one of his own team's starters at the same position by a wide margin.
// The weekly issue has always counted them this way. It names a specific miss; it doesn't say the better lineup was legal or knowable.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {playerIndex} from '../../data/player_index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {fname} from './season_model.js';
import {Mark} from './parts.js';
export const BURN=15;
/** Each team's widest miss of each finished week: [{franchiseId, week, pos, bench, starter, by}], widest first. A player with no recorded score is never compared. */
export function benchBurns(snapshot,least=BURN){
 const index=playerIndex(snapshot),out=[];
 for(const l of snapshot.playerScores?.lineups??[]){if(l.week>snapshot.throughWeek)continue;
  const known=l.players.map(p=>({...p,who:index.byId.get(p.playerId)})).filter(p=>p.points!==null&&p.who?.pos);let worst=null;
  for(const b of known.filter(p=>p.status==='nonstarter'))for(const a of known.filter(p=>p.status==='starter'&&p.who.pos===b.who.pos)){const by=b.points-a.points;if(by>=least-1e-9&&(!worst||by>worst.by))worst={franchiseId:l.franchiseId,week:l.week,pos:b.who.pos,bench:b,starter:a,by};}
  if(worst)out.push(worst);}
 return out.sort((a,b)=>b.by-a.by||a.week-b.week||a.franchiseId.localeCompare(b.franchiseId));
}
export function BenchBurns(snapshot,me){
 if(!snapshot?.playerScores?.lineups)return h('p',{class:'muted'},'Bench burns aren’t available: this copy has no weekly lineups.');
 const all=benchBurns(snapshot),by=snapshot.rows.map(r=>{const own=all.filter(b=>b.franchiseId===r.franchiseId);return {franchiseId:r.franchiseId,count:own.length,worst:own[0]??null};}).sort((a,b)=>b.count-a.count||(b.worst?.by??-1)-(a.worst?.by??-1));
 const said=b=>[b.bench.who.name+' '+b.bench.points.toFixed(1),h('small',{class:'muted hs-under'},'on the bench, '+b.starter.who.name+' started for '+b.starter.points.toFixed(1).replace('-','−')+' · '+b.pos)],week={key:'week',label:'Week',num:true,render:b=>String(b.week)},margin={key:'by',label:'By',num:true,render:b=>h('b',null,b.by.toFixed(1))};
 return h('section',null,h('h3',{class:'hs-sec',id:'hs-burns'},'Bench burns ',Mark('calculated'),h('small',null,snapshot.season+' · Weeks 1–'+snapshot.throughWeek+' · a bench player beat a starter at his position by '+BURN+' or more')),
  h('div',{class:'lg-two'},DataTable({caption:'Bench burns by owner',tableClass:'dt-text hs-wide',mineKey:r=>r.franchiseId===me,rows:by,columns:[{key:'franchiseId',label:'Team',id0:true,render:r=>FranchiseCell({franchise:franchiseById(r.franchiseId)})},{key:'count',label:'Weeks',num:true,render:r=>h('b',null,String(r.count))},{key:'worst',label:'Widest',num:true,render:r=>r.worst?r.worst.by.toFixed(1)+' · Wk '+r.worst.week:'None'}]}),
   DataTable({caption:'Widest bench burns',tableClass:'dt-text hs-wide',mineKey:b=>b.franchiseId===me,rows:all.slice(0,10),columns:[week,{key:'team',label:'Team',id0:true,render:b=>fname(b.franchiseId)},{key:'who',label:'Left on the bench',render:said},margin]})),
  h('p',{class:'muted cap'},'One a week for each team, its widest. Scores are final, so nobody could know this before kickoff, and the swap may not have been a legal lineup. Lineups before '+snapshot.season+' aren’t kept here, so this isn’t an all-time list.'));
}
