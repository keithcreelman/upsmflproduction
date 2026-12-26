// An owner's private draft board: their own order, tiers, notes, stars and a queue, for one list of players. Kept in this browser only. Pure data.
// The list's own rank is never changed here, and a player who is drafted keeps his place, tier and note. Nothing here can make a pick.
// The rank a player got when first put on the board (the file's order for a list brought in) is kept as the original rank, for a look back after the draft.
//   { v:1, order:[ids], queue:[ids], info:{ id: { t: tier, n: note, s: true, o: original rank, e: day the tier or note was last changed } } }
import {placeFor} from '../core/whose.js';
const MOST=400,UNDO=40,isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v),copy=v=>JSON.parse(JSON.stringify(v)),isId=v=>typeof v==='string'&&/^[a-z]?\d{1,7}$/.test(v);
const ids=v=>[...new Set((Array.isArray(v)?v:[]).filter(isId))].slice(0,MOST),tierOk=t=>Number.isInteger(t)&&t>=1&&t<=20;
function read(raw){
 const info={};for(const [id,x] of Object.entries(isObject(raw?.info)?raw.info:{}))if(isId(id)&&isObject(x)){const r={...(tierOk(x.t)?{t:x.t}:{}),...(typeof x.n==='string'&&x.n.trim()?{n:x.n.trim().slice(0,200)}:{}),...(x.s===true?{s:true}:{}),...(Number.isInteger(x.o)&&x.o>=1&&x.o<=9999?{o:x.o}:{}),...(typeof x.e==='string'&&/^\d{4}-\d\d-\d\d$/.test(x.e)?{e:x.e}:{})};if(Object.keys(r).length)info[id]=r;}
 const order=ids(raw?.order);let last=Math.max(0,...Object.values(info).map(x=>x.o).filter(Boolean));for(const id of order)if(!info[id]?.o)info[id]={...info[id],o:++last};
 return {v:1,order,queue:ids(raw?.queue),info};
}
const today=()=>{const d=new Date(),two=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate());};
const books=new Map();
/** listId: '2026', 'sample' or 'mine'. The same object for the whole visit, so undo works across the draft pages. */
export function boardBook(browser,franchiseId,listId){
 const place=placeFor(browser,franchiseId),{store}=place,key=place.key('draftboard.'+franchiseId+'.'+listId);if(books.get(key)?.store===store)return books.get(key);
 let data=read(store.get(key)),kept=true;const past=[];
 const write=()=>{kept=store.set(key,data);},edit=fn=>{const was=copy(data);fn(data);data=read(data);if(JSON.stringify(was)!==JSON.stringify(data)){past.push(was);if(past.length>UNDO)past.shift();write();}};
 const move=(name,id,to)=>edit(d=>{const from=d[name].indexOf(id);if(from<0)return;d[name].splice(from,1);d[name].splice(Math.max(0,Math.min(to,d[name].length)),0,id);});
 const put=(id,field,v)=>edit(d=>{const x=d.info[id]??={};if(v==null)delete x[field];else x[field]=v;if(field!=='s')x.e=today();});
 const book={store,
  get order(){return data.order;},get queue(){return data.queue;},get kept(){return kept;},get canUndo(){return past.length>0;},
  rank:id=>data.order.indexOf(id)+1||null,tier:id=>data.info[id]?.t??null,note:id=>data.info[id]?.n??'',star:id=>data.info[id]?.s===true,original:id=>data.info[id]?.o??null,edited:id=>data.info[id]?.e??null,queued:id=>data.queue.includes(id),
  add:id=>edit(d=>{if(!d.order.includes(id))d.order.push(id);}),drop:id=>edit(d=>{d.order=d.order.filter(x=>x!==id);if(d.info[id])delete d.info[id].o;}),
  /** to: the place wanted, 1 first. */
  place:(id,to)=>move('order',id,to-1),nudge:(id,by)=>move('order',id,data.order.indexOf(id)+by),
  setTier:(id,t)=>put(id,'t',tierOk(t)?t:null),setNote:(id,n)=>put(id,'n',String(n??'').trim()||null),setStar:(id,on)=>put(id,'s',on?true:null),
  enqueue:id=>edit(d=>{if(!d.queue.includes(id))d.queue.push(id);}),dequeue:id=>edit(d=>{d.queue=d.queue.filter(x=>x!==id);}),nudgeQueue:(id,by)=>move('queue',id,data.queue.indexOf(id)+by),
  /** Replaces the whole board, as one step that can be undone. rows: [{id, tier, note, star}] in the owner's order. */
  load:rows=>edit(d=>{d.order=rows.map(r=>r.id);d.info=Object.fromEntries(rows.map((r,i)=>[r.id,{t:r.tier??undefined,n:r.note??undefined,s:r.star===true,o:i+1}]));}),
  clear:()=>edit(d=>{d.order=[];d.queue=[];d.info={};}),
  undo(){if(!past.length)return false;data=past.pop();write();return true;}};
 books.set(key,book);return book;
}
export const forgetBoards=()=>books.clear();
