// What an owner does with a room, through the page only: the same buttons, boxes and windows a person uses. Nothing here talks to the server.
const box=p=>p.locator('dialog,[role=dialog]').last();
const seen=(p,key)=>p.locator('[data-fk="'+key+'"]:visible').first();
/** Closes whatever window is open. */
export async function shut(p){for(let i=0;i<4&&await p.locator('.udlg-layer').count();i++){await p.keyboard.press('Escape');await p.waitForTimeout(40);}}
/** Reads the window once it has stopped working. */
async function outcome(p,{wait=20000}={}){await p.waitForFunction(()=>{const d=[...document.querySelectorAll('dialog,[role=dialog]')].at(-1);return d&&!/Sending…|Checking…/.test(d.innerText);},null,{timeout:wait});return (await box(p).innerText()).replace(/\s+/g,' ');}
/** Amount, Review, the last button. twice: presses it twice, fast. → {why} when the page itself said no, or {text} of the receipt. */
async function sendIt(p,amount,press,{twice=false,leave=false}={}){
 await p.fill('#lr-amount',String(amount));await box(p).getByRole('button',{name:'Review'}).click();
 if(await p.locator('#lr-amount-why').count()){const why=await p.locator('#lr-amount-why').innerText();if(why){await shut(p);return {why};}}
 const go=box(p).getByRole('button',{name:press});if(twice)await go.dblclick();else await go.click();
 if(leave)return {left:true};
 const text=await outcome(p);await shut(p);return {text};
}
export async function bid(d,player,amount,opts){
 const p=d.page;await shut(p);await p.fill('#lr-search',player);const b=seen(p,'bid:'+player);if(!await b.count()){await p.fill('#lr-search','');return {why:'no bid button'};}
 try{await b.click({timeout:4000});}catch{await p.fill('#lr-search','');return {why:'no bid button'};}
 await p.waitForFunction(()=>document.querySelector('#lr-amount')||document.querySelector('.udlg-layer'),null,{timeout:8000});
 const out=await p.locator('#lr-amount').count()?await sendIt(p,amount,'Place practice bid',opts):{why:await outcome(p)};
 if(!opts?.leave){await shut(p);await p.fill('#lr-search','');}return out;
}
export async function nominate(d,player,amount,opts){
 const p=d.page;await shut(p);await p.click('[data-fk="lr-nominate"]');await p.waitForFunction(()=>document.querySelector('.udlg-layer'),null,{timeout:8000});
 if(!await p.locator('#lr-find').count()){const why=await outcome(p);await shut(p);return {why};}
 await p.fill('#lr-find',player);const b=box(p).locator('.lr-pool button');if(!await b.count()){await shut(p);return {why:'not on the list'};}
 await b.first().click();await p.waitForFunction(()=>document.querySelector('#lr-amount')||!document.querySelector('#lr-find'),null,{timeout:8000});await p.waitForTimeout(60);
 if(!await p.locator('#lr-amount').count()){await p.waitForFunction(()=>document.querySelector('.udlg-layer'));if(!await p.locator('#lr-amount').count()){const why=await outcome(p);await shut(p);return {why};}}
 return sendIt(p,amount,'Practice nomination',opts);
}
/** The draft is one screen. A phone shows one part at a time, so there its own button is pressed first; every pick and trade opens under Just picked. */
export async function part(p,v){const b=p.locator('[data-fk="lr-dview:'+(v==='activity'?'board':v)+'"]');if(await b.isVisible())await b.click();if(v==='activity'&&!await p.locator('.lr-feed').count())await p.click('[data-fk="lr-dview:activity"]');}
export async function pickPlayer(d,player,{twice=false}={}){
 const p=d.page;await shut(p);await part(p,'players');if(await p.locator('[data-fk="lr-only:all"]').getAttribute('aria-pressed')==='false')await p.click('[data-fk="lr-only:all"]');await p.fill('#lr-search',player);const b=seen(p,'pick:'+player);
 try{await b.click({timeout:2500});}catch{await p.fill('#lr-search','');return {why:'no pick button'};}
 await p.waitForFunction(()=>document.querySelector('.udlg-layer'),null,{timeout:8000});const go=box(p).getByRole('button',{name:'Submit practice pick'});
 if(!await go.count()){const why=await outcome(p);await shut(p);return {why};}
 if(twice)await go.dblclick();else await go.click();const text=await outcome(p);await shut(p);await p.fill('#lr-search','');return {text};
}
/** Presses Check MFL on everything that isn't confirmed. */
export async function check(d){
 const p=d.page;await shut(p);const n=await p.locator('[data-fk^="check:"]').count();
 for(let i=0;i<n;i++){const b=p.locator('[data-fk^="check:"]').first();if(!await b.count())break;await b.click({timeout:4000}).catch(()=>{});await p.waitForTimeout(580);}   // it can settle by itself just before the press
 return n;
}
const money=t=>{const m=/−?\$[\d,]+/.exec(t??'');return m?Number(m[0].replace(/[$,]/g,'').replace('−','-')):null;};
const idIn=t=>/Player (\d{5})/.exec(t)?.[1]??null;
/** Everything the room shows this device right now, in all four views, in words. */
export async function readRoom(d){
 const p=d.page;await shut(p);const out={},view=async v=>{await p.click('[data-fk="lr-view:'+v+'"]');await p.waitForTimeout(30);for(let i=0;i<9&&await p.locator('.lr-main [data-fk="lr-more"]:visible').count();i++){await p.locator('.lr-main [data-fk="lr-more"]:visible').first().click();await p.waitForTimeout(30);}};   // long lists stop at 40 rows
 const rows=sel=>p.locator(sel).evaluateAll(l=>l.map(r=>[...r.children].map(c=>c.innerText.replace(/\s+/g,' ').trim())));
 await view('results');out.results=(await rows('.lr-main tbody tr')).map(r=>({player:idIn(r[0]),price:money(r[2]),text:r.join(' | ')}));out.wonCount=await p.locator('.lr-work > [role=status]').innerText();
 await view('teams');out.teams=(await rows('.lr-teams tbody tr')).map(r=>r);
 await view('activity');out.activity=await p.locator('.lr-feed li').evaluateAll(l=>l.map(x=>x.innerText.replace(/\s+/g,' ')));
 await view('open');out.open=(await rows('.lr-board tbody tr')).filter(r=>r.length>4).map(r=>({player:idIn(r[1]),left:r[2],price:money(r[3]),you:r[5]}));
 out.odd=await p.locator('.lr-board tbody tr:visible,.lr-cards li:visible').evaluateAll(l=>l.map(r=>r.innerText).filter(t=>{const m=/Your practice maximum \$([\d,]+)/.exec(t.replace(/\s+/g,' '));return m&&Number(m[1].replace(/,/g,''))%1000;}));
 out.maximums=await p.locator('.lr-board tbody tr:visible,.lr-cards li:visible').evaluateAll(l=>l.map(r=>r.innerText.replace(/\s+/g,' ')).filter(t=>/practice maximum/.test(t)).map(t=>[/Player (\d{5})/.exec(t)[1],Number(/Your practice maximum \$([\d,]+)/.exec(t)[1].replace(/,/g,''))]));
 out.mine=await p.locator('.lr-rail .lr-mine li').evaluateAll(l=>l.map(x=>x.innerText.replace(/\s+/g,' ')));out.mineWon=out.mine.filter(t=>/ Won\b/.test(t)).map(t=>({player:idIn(t),price:money(t)}));
 out.pin=(await p.locator('.lr-pin').innerText()).replace(/\s+/g,' ');out.room=money(/Room left, at most (\S+)/.exec(out.pin)?.[1]);out.money=(await p.locator('.lr-rail').innerText()).replace(/\s+/g,' ');out.notices=(await p.locator('.lr-notices').innerText().catch(()=>'')).replace(/\s+/g,' ');out.all=await p.locator('.lr-room').innerText();
 return out;
}
/** How the page looks at its width: nothing sideways, nothing too small. */
export const fit=p=>p.evaluate(()=>({wide:document.documentElement.scrollWidth-innerWidth,over:[...document.querySelectorAll('.lr-room dl > div')].filter(d=>{const at=n=>{const r=document.createRange();r.selectNodeContents(n);return [...r.getClientRects()];},[k,...v]=[...d.children];return k&&v.some(x=>at(k).some(a=>at(x).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)));}).map(d=>d.innerText.replace(/\s+/g,' ').slice(0,60)),small:[...document.querySelectorAll('.lr-room *')].filter(n=>n.childNodes.length&&[...n.childNodes].some(c=>c.nodeType===3&&c.data.trim())&&n.getClientRects().length&&!n.closest('.sr-only,.u-init,[aria-hidden=true]')&&parseFloat(getComputedStyle(n).fontSize)<12).length,
 low:innerWidth<700?[...document.querySelectorAll(':is(.lr-room,.lr-top) :is(button,select,input:not([type=checkbox]))')].filter(n=>n.getClientRects().length&&!n.closest('.dr-player')&&n.getBoundingClientRect().height<44).map(n=>n.getAttribute('aria-label')??n.textContent.slice(0,30)):[]}));
