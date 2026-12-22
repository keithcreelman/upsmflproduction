#!/usr/bin/env node
// Read-only signed-in review of the one published T1 release. Never handles or
// persists a login code, cookie, credential, response body, or browser profile.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadTools} from '../tests/browser/harness.mjs';
import {sha256,parseManifest} from './lib/dist_manifest.mjs';
import {HEADERS} from './lib/dist_config.mjs';
import {PIN} from './deploy_hosted_snapshot.mjs';

export const HOSTS=Object.freeze(['https://ups-desktop2-test.pages.dev','https://af4b9a81.ups-desktop2-test.pages.dev']);
export const FILES=Object.freeze([['/','index.html'],['/build.json','build.json'],['/js/data/standings_local.js','js/data/standings_local.js'],['/js/app.js','js/app.js']]);
// Checked in every build that has it. The full UPS Center issues name owners, so a build pinned with them must serve exactly those bytes.
export const ARTICLES=Object.freeze(['/js/data/center_articles.js','js/data/center_articles.js']);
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
 if(pin.articlesSha256&&hashes.get(ARTICLES[1])!==pin.articlesSha256)fail('snapshot digest differs');
 const files=hashes.has(ARTICLES[1])?[...FILES,ARTICLES]:FILES;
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
  }
  console.log('SIGNED-IN RESULT: PASS — '+PIN.buildId+' on both addresses. '+checks+' exact artifact/header checks.');
 }finally{await browser.close();}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{
 // Avoid network/browser diagnostics that could contain authentication URLs.
 const m=String(e.message);
 const allowed=/^(expected direct|Cache-Control must|security header differs|response bytes differ|duplicate manifest|snapshot digest|missing manifest|incorrect build|no command-line|Playwright tools|unapproved host)/;
 console.error('SIGNED-IN RESULT: NOT VERIFIED — '+(allowed.test(m)?m:'browser or request did not complete. Check sign-in and connectivity.'));
 console.error('Do not widen Access or share the site. If an authenticated artifact/header check failed, restore the previous simulated deployment and remove the data-bearing deployment per the release plan.');
 process.exitCode=1;
});
