// nflverse's play-by-play (CC BY 4.0, published the day after a game) → the plays every UPS page reads (src/plays/provider.js). Facts only: its written descriptions are used to tell a wide
// kick from a short one and are never kept. The scoring part was checked on games it had not seen, Dec 30, 2026: 7,424 of 7,449 player-weeks exact.
const n=v=>v===''||v===undefined||v===null||v==='NA'?null:Number(v),yes=v=>n(v)===1,FIX={LA:'LAR'};export const club=c=>FIX[c]??c;
/** Who did what: [[gsis id, event, amount]]. */
export function credits(p){
 const o=[],e=(id,ev,v=1)=>{if(id)o.push([id,ev,v??0]);},num=k=>n(p[k])??0,on=k=>yes(p[k]),td=on('touchdown')?p.td_player_id:null;
 if(on('two_point_attempt')){if(p.two_point_conv_result==='success'){e(p.passer_player_id,'P2');e(p.receiver_player_id,'C2');if(!p.receiver_player_id)e(p.rusher_player_id,'R2');}}
 else{
  if(on('complete_pass')){e(p.passer_player_id,'PY',num('passing_yards'));e(p.receiver_player_id,'CC');e(p.receiver_player_id,'CY',num('receiving_yards'));if(p.lateral_receiver_player_id)e(p.lateral_receiver_player_id,'CY',num('lateral_receiving_yards'));if(on('pass_touchdown')){e(p.passer_player_id,'PS',num('passing_yards'));e(td,'RC',num('passing_yards'));}}
  if(on('interception'))e(p.passer_player_id,'IN');
  if(p.rusher_player_id){e(p.rusher_player_id,'RY',num('rushing_yards'));if(p.lateral_rusher_player_id)e(p.lateral_rusher_player_id,'RY',num('lateral_rushing_yards'));if(on('rush_touchdown'))e(td,'RS',num('yards_gained'));}
  if(on('first_down_pass')){e(p.passer_player_id,'FD');e(p.receiver_player_id,'FD');}if(on('first_down_rush'))e(p.lateral_rusher_player_id||p.rusher_player_id,'FD');
 }
 if(on('sack')){e(p.passer_player_id,'TSY',Math.abs(num('yards_gained')));if(p.sack_player_id)e(p.sack_player_id,'SK');else{e(p.half_sack_1_player_id,'SK',.5);e(p.half_sack_2_player_id,'SK',.5);}}
 e(p.interception_player_id,'IC');for(const k of [1,2]){e(p[`pass_defense_${k}_player_id`],'PD');e(p[`qb_hit_${k}_player_id`],'QH');}
 for(const k of [1,2]){
  e(p[`tackle_for_loss_${k}_player_id`],'TKL');e(p[`solo_tackle_${k}_player_id`],'TK');e(p[`tackle_with_assist_${k}_player_id`],'TK');e(p[`forced_fumble_player_${k}_player_id`],'FF');
  const f=p[`fumble_recovery_${k}_player_id`];if(f){const second=k===2&&p.fumbled_2_player_id&&p.fumbled_2_player_id!==f,from=second?p.fumbled_2_team:p.fumbled_1_team;if(from&&p[`fumble_recovery_${k}_team`]!==from){e(f,'FC');if(second)e(p.fumbled_2_player_id,'FL');}}
 }
 if(on('fumble_lost'))e(p.fumbled_1_player_id,'FL');for(const k of [1,2,3,4])e(p[`assist_tackle_${k}_player_id`],'AS');e(p.safety_player_id,'SF');
 if(p.punt_returner_player_id&&num('return_yards'))e(p.punt_returner_player_id,'UY',num('return_yards'));if(p.kickoff_returner_player_id&&num('return_yards'))e(p.kickoff_returner_player_id,'KY',num('return_yards'));
 if(p.punter_player_id){if(!on('punt_blocked'))e(p.punter_player_id,'PUNT',num('kick_distance'));if(on('punt_inside_twenty'))e(p.punter_player_id,'PI');if(on('punt_blocked')){e(p.punter_player_id,'HBP');e(p.blocked_player_id,'BLP');}}
 if(p.field_goal_result==='made')e(p.kicker_player_id,'FG',num('kick_distance'));else if(p.field_goal_result){e(p.kicker_player_id,'MG',num('kick_distance'));if(p.field_goal_result==='blocked')e(p.blocked_player_id,'BLF');}
 if(p.extra_point_result==='good')e(p.kicker_player_id,'EP');else if(p.extra_point_result){e(p.kicker_player_id,'EM');if(p.extra_point_result==='blocked')e(p.blocked_player_id,'BLE');}
 if(td){
  const y=num('return_yards')||num('fumble_recovery_1_yards'),kick=/punt|kickoff/.test(p.play_type),off=p.td_team&&p.td_team===p.posteam&&!kick;
  if(on('punt_blocked'))e(td,'#BP');else if(p.field_goal_result==='blocked')e(td,'#BF');
  else if(on('return_touchdown')&&!off){if(on('interception')){e(td,'IR',y);e(p.passer_player_id,'#IT');}else if(p.play_type==='punt'&&!on('fumble_lost'))e(td,'PR',y);else if(p.play_type==='kickoff')e(td,'KO',y);else{e(td,'DR',y);if(on('fumble_lost'))e(p.fumbled_1_player_id,'#FT');}}
  else if(!o.some(([g,ev])=>g===td&&/^(RS|RC)$/.test(ev)))e(td,'FR',Math.max(0,num('fumble_recovery_1_yards')));
 }
 return o;
}
const kindOf=p=>yes(p.two_point_attempt)?'2-point try':p.play_type==='extra_point'?'extra point':p.play_type==='field_goal'?'field goal':['punt','kickoff'].includes(p.play_type)?p.play_type:yes(p.sack)?'sack':yes(p.interception)?'interception':p.play_type==='pass'?(yes(p.complete_pass)?'pass':'incomplete'):p.play_type==='run'||p.play_type==='qb_kneel'?'run':'other';
/** One row → one play, without who (the caller maps the ids). */
export function playFrom(p){
 const kind=kindOf(p),at=p.time_of_day?Math.round(Date.parse(p.time_of_day)/1000):null,home=p.posteam===p.home_team,miss=/Wide (Left|Right)|(?:Hit|hits) (?:the )?(?:Left|Right) Upright|\bShort\b/i.exec(p.field_goal_result==='missed'?p.desc:'')?.[0]?.toLowerCase()??null;
 const out={id:Number(p.play_id),seq:n(p.order_sequence),at,q:n(p.qtr),clock:p.time?.replace(/^0(?=\d:)/,'')||null,kind,off:p.posteam?club(p.posteam):null,yl:n(p.yardline_100),down:n(p.down),dist:n(p.ydstogo),yards:n(p.yards_gained),air:n(p.air_yards),side:p.pass_location||p.run_location||null,gap:p.run_gap||null,
  kick:n(p.kick_distance),ret:n(p.return_yards)||null,awayScore:n(home?p.defteam_score_post:p.posteam_score_post),homeScore:n(home?p.posteam_score_post:p.defteam_score_post),how:miss};
 // A kickoff is recorded from the receiving team's side; here the team that has the ball to start is the one kicking.
 if(kind==='kickoff'){out.off=club(p.defteam);out.yl=out.yl===null?null:100-out.yl;}
 if(!p.down)out.dist=null;if(!['punt','kickoff','field goal'].includes(kind))out.kick=null;if(!['pass','incomplete','interception'].includes(kind))out.air=null;
 for(const [k,v] of [['td',yes(p.touchdown)],['lost',yes(p.fumble_lost)],['made',p.field_goal_result==='made'],['blocked',yes(p.punt_blocked)||p.field_goal_result==='blocked'],['touchback',yes(p.touchback)],['fair',yes(p.punt_fair_catch)||yes(p.kickoff_fair_catch)],['wiped',p.play_type==='no_play'],['reviewed',yes(p.replay_or_challenge)]])if(v)out[k]=true;
 for(const k in out)if(out[k]===null)delete out[k];return out;
}
/** A CSV with quoted fields → rows as objects. */
export function rowsOf(text,want=()=>true){
 const out=[];let head=null,row=[],cell='',quoted=false;const end=()=>{row.push(cell);cell='';if(!head)head=row;else if(row.length===head.length){const o=Object.fromEntries(head.map((k,i)=>[k,row[i]]));if(want(o))out.push(o);}row=[];};
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;}else if(c==='"')quoted=true;else if(c===','){row.push(cell);cell='';}else if(c==='\n')end();else if(c!=='\r')cell+=c;}
 if(cell||row.length)end();return out;
}
