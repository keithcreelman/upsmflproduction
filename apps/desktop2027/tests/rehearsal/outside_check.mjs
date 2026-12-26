// The check from outside. It reads only what the made-up MFL really holds, what went through its door, and what the pages showed. It shares no code with the
// app or with the room server: the money, the lineup and the winners are worked out again here.
const GROUP={QB:'QB',RB:'RB',WR:'WR',TE:'TE',PK:'PK',PN:'PN',DE:'DL',DT:'DL',LB:'LB',CB:'DB',S:'DB'};
const SPOTS=['QB','RB','RB','WR','WR','TE','PK','PN','DL','DL','LB','LB','DB','DB','RB WR TE','RB WR TE','QB RB WR TE','DL LB DB'].map(x=>x.split(' '));
/** How many of the 18 lineup spots these players can fill, by seating them one by one and moving others when that helps. */
function filled(positions){const sits=Array(SPOTS.length).fill(-1),seat=(i,tried)=>SPOTS.some((ok,k)=>{if(tried.has(k)||!ok.includes(positions[i]))return false;tried.add(k);if(sits[k]===-1||seat(sits[k],tried)){sits[k]=i;return true;}return false;});return positions.reduce((n,_,i)=>n+(seat(i,new Set())?1:0),0);}
export function books(mfl,team,now){
 const {rosters,players,lots,adjustments}=mfl.truth,own=[...rosters].filter(([,p])=>p.team===team),active=own.filter(([,p])=>p.status==='ROSTER'),leads=[...lots.values()].filter(l=>!l.over&&l.leader===team),pos=id=>GROUP[players.get(id).pos];
 const paid=active.reduce((n,[,p])=>n+p.salary,0)+own.filter(([,p])=>p.status==='INJURED_RESERVE').reduce((n,[,p])=>n+p.salary/2,0),held=l=>now>=l.since+l.clock?l.price:l.max;
 const room=300000-paid-adjustments[team]-leads.reduce((n,l)=>n+held(l),0),size=active.length+leads.length,keep=Math.max(0,27-size,18-filled([...active.map(([id])=>pos(id)),...leads.map(l=>pos(l.player))]));
 return {size:active.length,leads:leads.length,room,spare:room-1000*keep,atMost:300000-paid-adjustments[team]-leads.reduce((n,l)=>n+l.price,0),spent:paid+adjustments[team]};
}
/** What MFL's list says was won, oldest first: [team, player, dollars]. */
export const winsIn=mfl=>mfl.truth.log.filter(x=>x.type==='AUCTION_WON').map(x=>{const [player,amount]=x.transaction.split('|');return [x.franchise,player,Number(amount)];}).reverse();
/** Nothing went out twice: every request number reached MFL's door once at most, and changed something there once at most. */
export function sentOnce(stage){
 const bad=[],doors=new Set(),done=new Set();for(const s of stage.sends){if(doors.has(s.id))bad.push('sent twice: '+s.id);doors.add(s.id);}
 for(const a of stage.mfl.truth.arrivals){if(done.has(a.id))bad.push('arrived twice: '+a.id);done.add(a.id);if(!doors.has(a.id))bad.push('arrived without being sent: '+a.id);}
 const posts=new Map();for(const x of stage.asked){if(posts.has(x.id))bad.push('a page asked twice with '+x.id);posts.set(x.id,x.team);}
 for(const s of stage.sends)if(posts.get(s.id)!==s.team&&stage.event!=='draft')bad.push('sent for a team that didn’t press it: '+s.id);
 return bad;
}
/** No team can owe more than it has, or hold more than 35 players. late: teams a very late arrival was allowed to put over. */
export function moneyHolds(stage,teams,late=new Set()){const bad=[];for(const t of teams){const b=books(stage.mfl,t,stage.clock.at);if(b.spare<0&&!late.has(t))bad.push(t+' is over by $'+-b.spare);if(b.size>35)bad.push(t+' has '+b.size+' players');}return bad;}
/** What went from the server to each device: the shared board has only what MFL shows everyone, and a private view only ever goes to its own team. */
export function kept(stage,secrets){
 const bad=[],names=Object.values(stage.mfl.league.names);let boards=0,own=0;
 for(const x of stage.log){if(!x.answer)continue;const text=JSON.stringify(x.answer);
  if(/\/board/.test(x.path)){boards++;if(/maximum|"most"|waiting/i.test(text))bad.push('a private word on the shared board');for(const r of x.answer.board?.records??[])if(r[5])bad.push('the shared board names who pushed a price up');if(names.some(n=>text.includes(n+' forced')))bad.push('the shared board names a losing bidder');}
  if(/\/mine$/.test(x.path)&&x.answer.ok){own++;if(x.answer.team!==x.team)bad.push('a private view went to '+x.team+' for '+x.answer.team);for(const [player,max] of Object.entries(x.answer.maximums??{})){const mine=secrets.filter(s=>s.team===x.team&&s.player===player).map(s=>s.amount);if(!mine.includes(max))bad.push(x.team+' was told a maximum it never sent: '+player+' '+max);}for(const w of x.answer.waiting??[])if(w.team!==x.team&&!w.byCommissioner)bad.push('another team’s request was shown to '+x.team);}
 }
 return {bad,boards,own};
}
