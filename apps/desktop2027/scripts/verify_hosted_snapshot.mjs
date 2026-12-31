#!/usr/bin/env node
// Read-only signed-in review of the one published T1 release. Never handles or
// persists a login code, cookie, credential, response body, or browser profile.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadTools} from '../tests/browser/harness.mjs';
import {sha256,parseManifest} from './lib/dist_manifest.mjs';
import {HOSTED_HEADERS as HEADERS} from './lib/dist_config.mjs';
import {PIN} from './deploy_hosted_snapshot.mjs';

export const HOSTS=Object.freeze(['https://ups-desktop2-test.pages.dev','https://eeba6a80.ups-desktop2-test.pages.dev']);
export const FILES=Object.freeze([['/','index.html'],['/build.json','build.json'],['/js/data/standings_local.js','js/data/standings_local.js'],['/js/app.js','js/app.js']]);
// Checked in every build that has it. The full UPS Center issues name owners, so a build pinned with them must serve exactly those bytes.
export const ARTICLES=Object.freeze(['/js/data/center_articles.js','js/data/center_articles.js']);
export const HISTORY=Object.freeze(['/js/data/playoffs_history.js','js/data/playoffs_history.js']);   // past owners' names: the same
export const BOOK=Object.freeze(['/js/data/draft_book.js','js/data/draft_book.js']);   // past drafts
export const STATISTICS=Object.freeze(['/js/data/statistics_book.js','js/data/statistics_book.js']);   // and in the league records
export const PRIME_REPLAY=Object.freeze(['/js/data/prime_replay.js','js/data/prime_replay.js']);   // the week Prime Time plays back
export const CALLUPS=Object.freeze(['/js/data/callup_history.js','js/data/callup_history.js']);   // last season's taxi call-ups
export const CONTRACT_HISTORY=Object.freeze(['/js/data/contract_history_book.js','js/data/contract_history_book.js']);   // every player's reviewed contracts
export const EXPECTED_POINTS=Object.freeze(['/js/data/expected_points_book.js','js/data/expected_points_book.js']);   // expected points and each position's status
export const LEAGUE_HISTORY=Object.freeze(['/js/data/league_history.js','js/data/league_history.js']);
function fail(message){throw Error(message);}
export function checkResponse(response,expectedHash,expectedUrl){
 if(response.status!==200||response.url!==expectedUrl)fail('expected direct authenticated HTTP 200');
 const headers=Object.fromEntries(Object.entries(response.headers).map(([k,v])=>[k.toLowerCase(),String(v)]));
 if(headers['cache-control']!=='no-store')fail('Cache-Control must be exactly no-store');
 for(const [name,value] of Object.entries(HEADERS)){
  if(headers[name.toLowerCase()]!==value)fail('security header differs: '+name);
 }
 if(sha256(response.body)!==expectedHash)fail('response bytes differ from approved release');
}
export async function verifyHost(base,read,pin=PIN,log=console.log){
 if(!HOSTS.includes(base))fail('unapproved host');
 const manifestUrl=base+'/MANIFEST.sha256';
 const manifest=await read(manifestUrl);
 checkResponse(manifest,pin.manifest,manifestUrl);
 const entries=parseManifest(manifest.body.toString('utf8'));
 const hashes=new Map(entries.map(r=>[r.path,r.sha256]));
 if(hashes.size!==entries.length)fail('duplicate manifest entry');
 log('PASS '+manifestUrl+' — exact bytes, no-store, security headers');
 if(pin.articlesSha256&&hashes.get(ARTICLES[1])!==pin.articlesSha256||pin.historySha256&&hashes.get(HISTORY[1])!==pin.historySha256||pin.draftBookSha256&&hashes.get(BOOK[1])!==pin.draftBookSha256||pin.statisticsSha256&&hashes.get(STATISTICS[1])!==pin.statisticsSha256||pin.primeReplaySha256&&hashes.get(PRIME_REPLAY[1])!==pin.primeReplaySha256||pin.leagueHistorySha256&&hashes.get(LEAGUE_HISTORY[1])!==pin.leagueHistorySha256||pin.callupsSha256&&hashes.get(CALLUPS[1])!==pin.callupsSha256||pin.contractHistorySha256&&hashes.get(CONTRACT_HISTORY[1])!==pin.contractHistorySha256||pin.expectedPointsSha256&&hashes.get(EXPECTED_POINTS[1])!==pin.expectedPointsSha256)fail('snapshot digest differs');
 const files=[...FILES,...[ARTICLES,HISTORY,BOOK,STATISTICS,PRIME_REPLAY,LEAGUE_HISTORY,CALLUPS,CONTRACT_HISTORY,EXPECTED_POINTS].filter(f=>hashes.has(f[1]))];
 for(const [route,file] of files){
  const expected=hashes.get(file);
  if(!expected)fail('missing manifest entry: '+file);
  if(file==='js/data/standings_local.js'&&expected!==pin.snapshotSha256)fail('snapshot digest differs');
  const url=base+route,response=await read(url);
  checkResponse(response,expected,url);
  if(file==='build.json'){
   const stamp=JSON.parse(response.body.toString('utf8'));
   if(['buildId','commit','digest','sourceDate','snapshotSha256'].some(k=>stamp[k]!==pin[k])||stamp.tier!=='hosted-snapshot-candidate')fail('incorrect build stamp');
  }
  log('PASS '+url+' — exact bytes, no-store, security headers');
 }
 return files.length+1;
}
// The read-only door to the league (hosted-live/read_relay.js), for a build that has it. The refused questions name no real route, so nothing could happen
// even if the door were wrong. No sign-in is used and no answer is printed.
export const DOOR=Object.freeze([['GET','/live/api/mfl-export?L=74598&YEAR=2026&TYPE=league&JSON=1',200],['GET','/live/not-a-route',403],['POST','/live/not-a-route',405],['PUT','/live/not-a-route',405],['DELETE','/live/not-a-route',405],
 // signing in: nobody is signed in here, a sign-in can't be asked for by address, and one owner's read is refused
 ['GET','/live/session',200],['GET','/live/session?username=x',403],['PUT','/live/session',405],['GET','/live/api/me?L=74598',401],
 // the commissioner's review is refused before a sign-in
 ['GET','/live/commissioner/contract-history',401],['POST','/live/commissioner/contract-history',405]]);
export async function verifyDoor(base,ask,log=console.log){
 if(!HOSTS.includes(base))fail('unapproved host');
 for(const [method,route,want] of DOOR){
  const url=base+route,r=await ask(method,url),type=String(r.headers['content-type']||'');
  if(r.status!==want||r.url!==url||!/^application\/json/.test(type))fail('live door differs: '+method+' '+route.split('?')[0]);
  if(String(r.headers['cache-control'])!=='private, no-store')fail('live door differs: an answer could be stored');
  if(route==='/live/session'&&method==='GET'){if(r.body.toString('utf8')!=='{"ok":true,"state":"out","ended":false}')fail('live door differs: sign-in');}
  else if(want===200){
   let league;try{league=JSON.parse(r.body.toString('utf8')).league;}catch{league=null;}
   if(!league?.franchises||/"(?:owner_name|email|cell|address)"\s*:/i.test(r.body.toString('utf8')))fail('live door differs: league answer');
  }
 }
 log('PASS '+base+'/live/ — reads answered, everything else refused');
 return DOOR.length;
}
async function main(){
 if(process.argv.length!==2)fail('no command-line options or alternate hosts accepted');
 const tools=loadTools();
 if(!tools)fail('Playwright tools unavailable; use the same UPS_PLAYWRIGHT_DIR as the browser tests');
 let checks=0;
 const browser=await tools.pw.chromium.launch({headless:false});
 try{
  const context=await browser.newContext({acceptDownloads:false});
  const page=await context.newPage();
  for(const base of HOSTS){
   console.log('Sign in in the browser window if prompted: '+base);
   await page.goto(base+'/build.json',{waitUntil:'domcontentloaded'});
   await page.waitForURL(u=>u.origin===base&&u.pathname==='/build.json',{timeout:300000});
   // Browser request context shares the manually authenticated session without
   // extracting its cookies. Refuse redirects for every artifact GET.
   checks+=await verifyHost(base,async url=>{
    const r=await context.request.get(url,{maxRedirects:0,timeout:30000,headers:{'Cache-Control':'no-cache'}});
    try{return {status:r.status(),url:r.url(),headers:r.headers(),body:await r.body()};}
    finally{await r.dispose();}
   });
   if(PIN.network==='read-only')checks+=await verifyDoor(base,async(method,url)=>{
    const r=await context.request.fetch(url,{method,maxRedirects:0,timeout:30000});
    try{return {status:r.status(),url:r.url(),headers:r.headers(),body:await r.body()};}
    finally{await r.dispose();}
   });
  }
  console.log('SIGNED-IN RESULT: PASS — '+PIN.buildId+' on both addresses. '+checks+' exact checks.');
 }finally{await browser.close();}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{
 // Avoid network/browser diagnostics that could contain authentication URLs.
 const m=String(e.message);
 const allowed=/^(expected direct|Cache-Control must|security header differs|response bytes differ|duplicate manifest|snapshot digest|missing manifest|incorrect build|no command-line|Playwright tools|unapproved host|live door)/;
 console.error('SIGNED-IN RESULT: NOT VERIFIED — '+(allowed.test(m)?m:'browser or request did not complete. Check sign-in and connectivity.'));
 console.error('Do not widen Access or share the site. If an authenticated artifact/header check failed, restore the previous simulated deployment and remove the data-bearing deployment per the release plan.');
 process.exitCode=1;
});
