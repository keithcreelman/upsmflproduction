// Strict one-hop routing for the three authorized public MFL exports.
// This module has no network or credential access; the caller supplies a GET.
import {EXPORTS} from './standings_observation.mjs';
const shard=/^www[0-9]{1,3}\.myfantasyleague\.com$/;
const pairs=u=>JSON.stringify([...u.searchParams.entries()].sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1])));
export function approvedRedirect(initial,location){
 if(typeof location!=='string'||!location||location.length>2048)throw Error('missing or invalid redirect location');
 let from,to;
 try{from=new URL(initial);to=new URL(location);}catch{throw Error('redirect must be an absolute URL');}
 if(!EXPORTS.some(e=>e.url===initial)||to.protocol!=='https:'||!shard.test(to.hostname)||to.port||to.username||to.password||to.hash)throw Error('redirect host or URL refused');
 if(to.pathname!==from.pathname||pairs(to)!==pairs(from))throw Error('redirect changed export scope');
 return to;
}
export async function observeExport(entry,get,now=Date.now){
 if(!EXPORTS.some(e=>e.name===entry.name&&e.url===entry.url))throw Error('unapproved export');
 const started=now();
 let result=await get(entry.url,undefined);
 let host=new URL(entry.url).hostname,redirected=false;
 if(result.status===302){
  const to=approvedRedirect(entry.url,result.location);
  host=to.hostname;redirected=true;
  result=await get(to.href,to.origin+'/');
 }
 if(result.status!==200)throw Error(entry.name+': expected final HTTP 200, received '+result.status);
 return {name:entry.name,status:result.status,bytes:result.bytes,started,ended:now(),redirected,finalHost:host};
}
