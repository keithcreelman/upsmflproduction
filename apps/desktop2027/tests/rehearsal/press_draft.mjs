// The Draft Room's own version of press.mjs: "+ Queue" pressed for a person's length (an eighth of a second) while other teams' picks keep redrawing the players and the board.
// The live room is drawn again only through createLive's watch in room_kit.js, so notWhilePressed() there covers it. None may be lost.
// UPS_ROOMS_SERVER=<copy of the room server's branch> node tests/rehearsal/press_draft.mjs [league seconds per real second, 10] [seconds, 60]
import {setStage,ET} from './stage.mjs';
const rate=Number(process.argv[2]??10),SECONDS=Number(process.argv[3]??60),HOLD=120,sleep=ms=>new Promise(r=>setTimeout(r,ms)),st=await setStage({event:'draft',seed:5,rate,league:{rookies:200},startAt:ET('2027-05-30T12:05')});let ok=false;
try{
 const slots=st.mfl.truth.slots,pool=[...st.mfl.league.pool.draft],p=(await st.open('0001',{width:1440})).page;await sleep(1500);
 await p.evaluate(()=>{window.drawn=0;const first=()=>document.querySelector('.dm-people tbody tr,.lr-prospects tbody tr');let last=first();new MutationObserver(()=>{if(first()!==last){last=first();window.drawn++;}}).observe(document.body,{childList:true,subtree:true});});
 let lost=0,n=0;const end=Date.now()+SECONDS*1000,state=async fk=>p.locator('[data-fk="'+fk+'"]').first().getAttribute('aria-pressed').catch(()=>null);
 while(Date.now()<end){
  const up=slots.find(s=>!s.player);if(n%3===0&&up&&up.team!=='0001'){const taken=new Set(slots.map(s=>s.player)),pick=pool.findLast(x=>!taken.has(x)&&(up.round<6||['DE','DT','LB','CB','S','PK','PN'].includes(st.mfl.truth.players.get(x).pos)));st.mfl.pick(up.team,pick,up.round+'.'+String(up.pick).padStart(2,'0'));}
  if(up?.team==='0001')st.mfl.trade('0001','0002',['DP_'+(up.round-1)+'_'+(up.pick-1)],[]);   // this team only watches
  const b=p.locator('[data-fk^="queue:"]:visible').nth(2+n%4),fk=await b.getAttribute('data-fk'),was=await state(fk),box=await b.scrollIntoViewIfNeeded().then(()=>b.boundingBox(),()=>null);if(!box){await sleep(200);continue;}
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await sleep(HOLD);await p.mouse.up();n++;
  let now=was;for(let i=0;i<14&&now===was;i++){await sleep(50);now=await state(fk);}if(now===was)lost++;await sleep(120);
 }
 const drawn=await p.evaluate(()=>window.drawn);ok=lost===0&&n>50&&drawn>10;console.log((ok?'✓ ':'✗ ')+n+' presses, '+lost+' lost, while the players were drawn again '+drawn+' times');
}finally{await st.close();}
process.exitCode=ok?0:1;
