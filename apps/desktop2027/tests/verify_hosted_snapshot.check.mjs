import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyHost,checkResponse,HOSTS,FILES} from '../scripts/verify_hosted_snapshot.mjs';
import {sha256} from '../scripts/lib/dist_manifest.mjs';
import {HEADERS} from '../scripts/lib/dist_config.mjs';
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
 bodies.set('/js/data/standings_local.js',Buffer.from('modified'));
 await assert.rejects(()=>verifyHost(HOSTS[0],read,pin,()=>{}),/response bytes/);
 await assert.rejects(()=>verifyHost('https://other.example',read,pin,()=>{}),/unapproved host/);
});
