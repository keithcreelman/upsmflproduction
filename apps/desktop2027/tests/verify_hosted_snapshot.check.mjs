import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyDoor,DOOR,verifyHost,checkResponse,HOSTS,FILES,ARTICLES} from '../scripts/verify_hosted_snapshot.mjs';
import {sha256} from '../scripts/lib/dist_manifest.mjs';
import {HOSTED_HEADERS as HEADERS} from '../scripts/lib/dist_config.mjs';
const url=HOSTS[0]+'/build.json',headers={...HEADERS,'Cache-Control':'no-store'};
const bytes=Buffer.from('synthetic bytes');
const response={status:200,url,headers,body:bytes};
test('signed-in artifact must have exact bytes, no-store and security headers, and no redirect',()=>{
 assert.doesNotThrow(()=>checkResponse(response,sha256(bytes),url));
 for(const bad of [
  {...response,status:302},
  {...response,url:'https://other.example/build.json'},
  {...response,headers:{...headers,'Cache-Control':'public, max-age=0'}},
  {...response,headers:{...headers,'Content-Security-Policy':"connect-src *"}},
  {...response,body:Buffer.from('wrong')}
 ])assert.throws(()=>checkResponse(bad,sha256(bytes),url));
});
test('verify both approved host paths using pinned synthetic manifest; reject modified data',async()=>{
 const pin={buildId:'synthetic',commit:'c',digest:'d',sourceDate:'2026-12-20',snapshotSha256:sha256(bytes)};
 const bodies=new Map(FILES.map(([p])=>[p,bytes]));
 bodies.set('/build.json',Buffer.from(JSON.stringify({...pin,tier:'hosted-snapshot-candidate'})));
 const manifest=Buffer.from(FILES.map(([route,file])=>sha256(bodies.get(route))+'  '+file).join('\n')+'\n');
 pin.manifest=sha256(manifest);bodies.set('/MANIFEST.sha256',manifest);
 const seen=[];
 const read=async url=>{seen.push(url);return {status:200,url,headers,body:bodies.get(new URL(url).pathname)};};
 for(const host of HOSTS)await verifyHost(host,read,pin,()=>{});
 assert.equal(seen.length,10);
 // A build with the full UPS Center issues has that file checked too, and it must be the pinned one.
 bodies.set(ARTICLES[0],bytes);const longer=Buffer.from(manifest.toString()+sha256(bytes)+'  '+ARTICLES[1]+'\n'),with14={...pin,manifest:sha256(longer),articlesSha256:sha256(bytes)};
 bodies.set('/MANIFEST.sha256',longer);assert.equal(await verifyHost(HOSTS[0],read,with14,()=>{}),6);
 await assert.rejects(()=>verifyHost(HOSTS[0],read,{...with14,articlesSha256:'0'.repeat(64)},()=>{}),/digest/);
 bodies.set('/MANIFEST.sha256',manifest);await assert.rejects(()=>verifyHost(HOSTS[0],read,{...pin,articlesSha256:sha256(bytes)},()=>{}),/digest/);
 bodies.set('/js/data/standings_local.js',Buffer.from('modified'));
 await assert.rejects(()=>verifyHost(HOSTS[0],read,pin,()=>{}),/response bytes/);
 await assert.rejects(()=>verifyHost('https://other.example',read,pin,()=>{}),/unapproved host/);
});

test('the live door check passes for the shipped relay and fails for one that lets anything else through',async()=>{
 const relay=(await import('../hosted-live/read_relay.js')).default,real=globalThis.fetch;let asked=[],leak={};
 globalThis.fetch=async(u,o)=>{asked.push(o.method+' '+new URL(u).pathname);return new Response(JSON.stringify({league:{auction_kind:'email',franchises:{franchise:[{id:'0001',owner_name:'Private Person',email:'p@example.com'}]}}}),{status:200});};
 const ask=async(method,url)=>{const r=await relay.fetch(new Request(url,{method}));return {status:leak[method]??r.status,url,headers:Object.fromEntries(r.headers),body:Buffer.from(await r.arrayBuffer())};};
 try{
  assert.equal(await verifyDoor(HOSTS[0],ask,()=>{}),DOOR.length);
  assert.deepEqual(asked,['GET /api/mfl-export'],'only the read reached the league');
  for(const m of ['POST','PUT','DELETE']){leak={[m]:200};await assert.rejects(()=>verifyDoor(HOSTS[0],ask,()=>{}),/live door/);}
  leak={};await assert.rejects(()=>verifyDoor(HOSTS[0],async(m,u)=>({...await ask(m,u),body:Buffer.from('{"league":{"franchises":{"franchise":[{"email":"x"}]}}}')}),()=>{}),/live door/);
  await assert.rejects(()=>verifyDoor('https://other.example',ask,()=>{}),/unapproved/);
 }finally{globalThis.fetch=real;}
});
