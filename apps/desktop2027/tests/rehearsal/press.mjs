// A press of a person's length (an eighth of a second) while the board keeps changing under it. Before notWhilePressed() in room_kit.js the board could be drawn again in
// the middle and take the button away: 45 of 163 presses were lost at ten times real speed, and 1 of 233 at real speed. None may be.
// node tests/rehearsal/press.mjs [league seconds per real second, 10] [seconds, 60]
import {setStage,TEAMS,ET} from './stage.mjs';
import {shut} from './owners.mjs';
const rate=Number(process.argv[2]??10),SECONDS=Number(process.argv[3]??60),HOLD=120,sleep=ms=>new Promise(r=>setTimeout(r,ms)),st=await setStage({event:'faa',seed:5,rate,startAt:ET('2027-08-01T12:05')});let ok=false;
try{
 const pool=st.mfl.league.pool.faa;for(const [i,t] of TEAMS.entries())st.mfl.nominate(t,pool[i],3000);
 await st.api('0008','POST','switch',{actions:'on'});const p=(await st.open('0001',{width:1440})).page;await sleep(1500);
 await p.evaluate(()=>{window.drawn=0;const first=()=>document.querySelector('.lr-board tbody tr');let last=first();new MutationObserver(()=>{if(first()!==last){last=first();window.drawn++;}}).observe(document.body,{childList:true,subtree:true});});
 let lost=0,n=0;const end=Date.now()+SECONDS*1000;
 while(Date.now()<end){
  if(n%5===0){const l=st.mfl.truth.lots.get(pool[(n/5)%12]);st.mfl.bid(l.leader==='0002'?'0003':'0002',l.player,l.max+1000);}
  const box=await p.locator('[data-fk^="bid:"]:visible').nth(2).boundingBox();if(!box){await sleep(200);continue;}
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await sleep(HOLD);await p.mouse.up();n++;
  if(!await p.waitForSelector('.udlg-layer',{timeout:700}).then(()=>true,()=>false))lost++;await shut(p);await sleep(150);
 }
 const drawn=await p.evaluate(()=>window.drawn);ok=lost===0&&n>50&&drawn>10;console.log((ok?'✓ ':'✗ ')+n+' presses, '+lost+' lost, while the board was drawn again '+drawn+' times');
}finally{await st.close();}
process.exitCode=ok?0:1;
