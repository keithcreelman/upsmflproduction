import test from 'node:test';
import assert from 'node:assert/strict';
import {EXPORTS} from '../scripts/lib/standings_observation.mjs';
import {approvedRedirect,observeExport} from '../scripts/lib/standings_redirect.mjs';
const e=EXPORTS[1],good=e.url.replace('api.myfantasyleague.com','www48.myfantasyleague.com');
test('one redirect to approved HTTPS shard preserves exact export scope and sends only a shard referer',async()=>{
 const calls=[];
 const r=await observeExport(e,async(url,ref)=>{calls.push({url,ref});return calls.length===1?{status:302,location:good}:{status:200,bytes:Buffer.from('{}')};},()=>100);
 assert.deepEqual(calls,[{url:e.url,ref:undefined},{url:good,ref:'https://www48.myfantasyleague.com/'}]);
 assert.equal(r.redirected,true);assert.equal(r.finalHost,'www48.myfantasyleague.com');
});
test('reject redirects to arbitrary host, insecure URL, userinfo, altered scope, extra or missing parameters',()=>{
 for(const bad of [
  good.replace('www48.myfantasyleague.com','www48.myfantasyleague.com.example.invalid'),
  good.replace('www48.myfantasyleague.com','api.myfantasyleague.com'),
  good.replace('https:','http:'),good.replace('https://','https://name@'),
  good.replace('www48.myfantasyleague.com','www48.myfantasyleague.com:444'),
  good.replace('/2026/','/2027/'),good.replace('/export','/import'),
  good.replace('L=74598','L=1'),good.replace('weeklyResults','schedule'),
  good+'&extra=1',good.replace('&W=YTD',''),good+'#fragment',null
 ])assert.throws(()=>approvedRedirect(e.url,bad));
 assert.equal(approvedRedirect(e.url,good).href,good);
});
test('never follows a second redirect, never retries, and direct 200 uses one request',async()=>{
 let n=0;await assert.rejects(()=>observeExport(e,async()=>{n++;return {status:302,location:good};}),/expected final HTTP 200/);assert.equal(n,2);
 n=0;await assert.rejects(()=>observeExport(e,async()=>{n++;return {status:503};}),/expected final HTTP 200/);assert.equal(n,1);
 n=0;const r=await observeExport(e,async()=>{n++;return {status:200,bytes:Buffer.from('{}')};});assert.equal(n,1);assert.equal(r.redirected,false);
});
