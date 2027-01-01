#!/usr/bin/env node
// One-build, one-attempt A4-T1 release. Never used by normal simulated deploys.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {assertPrivateCandidate,candidateHeaders,isHostedAllowed,ROUTES_PATH,ROUTES_TEXT,DATA_PATH,ARTICLES_PATH} from './lib/hosted_snapshot.mjs';
import {HISTORY_PATH} from './lib/playoffs_history_snapshot.mjs';
import {BOOK_PATH} from './lib/draft_book_snapshot.mjs';
import {CALLUPS_PATH} from './lib/taxi_callups.mjs';
import {CONTRACT_HISTORY_PATH} from './lib/contract_history_snapshot.mjs';
import {EXPECTED_POINTS_PATH} from './lib/expected_points_snapshot.mjs';
import {STATISTICS_PATH} from './lib/statistics_snapshot.mjs';
import {PRIME_REPLAY_PATH} from './lib/prime_replay_snapshot.mjs';
import {LEAGUE_HISTORY_PATH} from './lib/league_history_snapshot.mjs';
import {ROOMS_PATH} from './lib/live_rooms_snapshot.mjs';
import {sha256,digestOf,parseManifest} from './lib/dist_manifest.mjs';
import {reviewFiles,reviewMatches} from './lib/identity_review.mjs';
import {heldMarks,refuseHeld} from './lib/held_names.mjs';
import {privateDir,logPath,tokenDeclarationPath,PROJECT} from './lib/paths.mjs';
import {parseLog,dropsOnDay,formatLine,MAX_DROPS_PER_UTC_DAY} from './lib/private_log.mjs';
import {MIN_TOKEN_HOURS} from './deploy_private.mjs';
import {checkLoggedOut,SNAPSHOT_PATHS} from './verify_private_deploy.mjs';

const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
export const PIN=Object.freeze({
 commit:'ce63242e2e46a3694bd047c48cc1563511b621d3',
 buildId:'t1c-ce63242e-d1980034',
 digest:'d1980034cdad7e70ba224e727d8ae2f8f55ee650133a63edd36d60010465a527',
 manifest:'a885da28dabc7c47a1e1676528e63ad9a4bab381153f9e3ae9b2be599432a617',
 snapshotSha256:'e13dba021601b89aafcf2a4303947fe39b7ee364facbc40976f847d2b40380b3',
 articlesSha256:'50fe92fc19803e41ef730641efffc93487102c5da3d52414452c88fe45a29de8',
 historySha256:'ac39578043cf89c4075544fcf41c89808573651bfedb49d9985ebf939bb9749b',
 draftBookSha256:'6eba352f43b5e96571f378b4773e5ca0a162691d0b0cf900f80c0b1eed0501f7',
 statisticsSha256:'efb5ece74f18d6feccc2f549144dce3fa377f71becaf08d88bcc802e9ce75ac7',
 roomsSha256:'11abaa61568c9ba11e28b32d847e6615d45d814e09d4eb75ef21bcb3925f2552',
 primeReplaySha256:'045114d63b68f153be891644717b5030b3391f5f3708c0672becb8324894ce81',
 contractHistorySha256:'1ce47895527e4b75aa6da5fe3a812120bdf4c7302e682f67ae127b317c67af66',
 expectedPointsSha256:'a66670e3952cd484484956371bd2273f32bac4415354becfb2b2989ede11bf95',
 sourceDate:'2026-12-30',pass:2917,known:['team preview 0003: the count of finished seasons matches the register'],network:'read-only'
});
/** Approved builds that may still be uploaded besides PIN, so a newer build never breaks the command already given for an earlier one. A folder is matched by its manifest alone. */
export const EARLIER=Object.freeze([Object.freeze({
 commit:'241ac1edc6e2885c2f05137570be679aea92d687',
 buildId:'t1c-241ac1ed-302e4248',
 digest:'302e4248913068020577fbf309f0b04cacf58ed541ef1138823166729f1a3ad3',
 manifest:'38d86560532d8d6af97cf6c19f7a058c0cbd1e88590b9d859da49f77fa50045f',
 snapshotSha256:'e13dba021601b89aafcf2a4303947fe39b7ee364facbc40976f847d2b40380b3',
 articlesSha256:'50fe92fc19803e41ef730641efffc93487102c5da3d52414452c88fe45a29de8',
 historySha256:'ac39578043cf89c4075544fcf41c89808573651bfedb49d9985ebf939bb9749b',
 draftBookSha256:'6eba352f43b5e96571f378b4773e5ca0a162691d0b0cf900f80c0b1eed0501f7',
 statisticsSha256:'efb5ece74f18d6feccc2f549144dce3fa377f71becaf08d88bcc802e9ce75ac7',
 roomsSha256:'11abaa61568c9ba11e28b32d847e6615d45d814e09d4eb75ef21bcb3925f2552',
 primeReplaySha256:'045114d63b68f153be891644717b5030b3391f5f3708c0672becb8324894ce81',
 contractHistorySha256:'1ce47895527e4b75aa6da5fe3a812120bdf4c7302e682f67ae127b317c67af66',
 expectedPointsSha256:'a66670e3952cd484484956371bd2273f32bac4415354becfb2b2989ede11bf95',
 sourceDate:'2026-12-30',pass:2917,known:['team preview 0003: the count of finished seasons matches the register'],network:'read-only'
}),Object.freeze({
 commit:'0e783a0597300ca485df91e9eefc64ef8ee8110a',
 buildId:'t1c-0e783a05-ced98779',
 digest:'ced9877931944ad9336424dd6bd3d94b398ef1fb382e15049981df2bf6e36e44',
 manifest:'03fc708169490c46f028177634d90bac1c639aba43d6524e360bf4dff775453d',
 snapshotSha256:'e13dba021601b89aafcf2a4303947fe39b7ee364facbc40976f847d2b40380b3',
 articlesSha256:'50fe92fc19803e41ef730641efffc93487102c5da3d52414452c88fe45a29de8',
 historySha256:'ac39578043cf89c4075544fcf41c89808573651bfedb49d9985ebf939bb9749b',
 draftBookSha256:'6eba352f43b5e96571f378b4773e5ca0a162691d0b0cf900f80c0b1eed0501f7',
 statisticsSha256:'efb5ece74f18d6feccc2f549144dce3fa377f71becaf08d88bcc802e9ce75ac7',
 roomsSha256:'11abaa61568c9ba11e28b32d847e6615d45d814e09d4eb75ef21bcb3925f2552',
 primeReplaySha256:'045114d63b68f153be891644717b5030b3391f5f3708c0672becb8324894ce81',
 contractHistorySha256:'1ce47895527e4b75aa6da5fe3a812120bdf4c7302e682f67ae127b317c67af66',
 expectedPointsSha256:'a66670e3952cd484484956371bd2273f32bac4415354becfb2b2989ede11bf95',
 sourceDate:'2026-12-30',pass:2855,known:['team preview 0003: the count of finished seasons matches the register'],network:'read-only'
}),Object.freeze({
 commit:'694cd4b7e8c8063259d63f54dd46083769a9174f',
 buildId:'t1c-694cd4b7-bcda5068',
 digest:'bcda5068486a2b63d797185d3ba4db1bbd27799a28c792097a54e5b6660002a2',
 manifest:'d4706c88cb4795ce0034f11e502711e4b928182121531f2fd5ca48111859668e',
 snapshotSha256:'e13dba021601b89aafcf2a4303947fe39b7ee364facbc40976f847d2b40380b3',
 articlesSha256:'50fe92fc19803e41ef730641efffc93487102c5da3d52414452c88fe45a29de8',
 historySha256:'ac39578043cf89c4075544fcf41c89808573651bfedb49d9985ebf939bb9749b',
 draftBookSha256:'6eba352f43b5e96571f378b4773e5ca0a162691d0b0cf900f80c0b1eed0501f7',
 statisticsSha256:'efb5ece74f18d6feccc2f549144dce3fa377f71becaf08d88bcc802e9ce75ac7',
 roomsSha256:'11abaa61568c9ba11e28b32d847e6615d45d814e09d4eb75ef21bcb3925f2552',
 primeReplaySha256:'045114d63b68f153be891644717b5030b3391f5f3708c0672becb8324894ce81',
 contractHistorySha256:'1ce47895527e4b75aa6da5fe3a812120bdf4c7302e682f67ae127b317c67af66',
 expectedPointsSha256:'a66670e3952cd484484956371bd2273f32bac4415354becfb2b2989ede11bf95',
 sourceDate:'2026-12-30',pass:2845,known:['team preview 0003: the count of finished seasons matches the register'],network:'read-only'
}),Object.freeze({
 commit:'72b0ee5a0b73e18d9dc616eaf37dee149c44fecb',
 buildId:'t1c-72b0ee5a-eaa799a4',
 digest:'eaa799a47760325360f3138c2000da3687a781b02e4ca7d8cc695d7227aa1991',
 manifest:'b77b82270cc82054893b9826fa227f6c8bddcac02a31807c790be88c69604f69',
 snapshotSha256:'fa449f8391057365d14f2b71810c8381072485ad0128a0d1cc6bf5581ceae42d',
 articlesSha256:'50fe92fc19803e41ef730641efffc93487102c5da3d52414452c88fe45a29de8',
 historySha256:'ac39578043cf89c4075544fcf41c89808573651bfedb49d9985ebf939bb9749b',
 draftBookSha256:'6eba352f43b5e96571f378b4773e5ca0a162691d0b0cf900f80c0b1eed0501f7',
 statisticsSha256:'8cfe37aa23bee439167dd9af52a9175a72250d6c6f4ad4474c5e60c1b973ed1f',
 roomsSha256:'11abaa61568c9ba11e28b32d847e6615d45d814e09d4eb75ef21bcb3925f2552',
 primeReplaySha256:'045114d63b68f153be891644717b5030b3391f5f3708c0672becb8324894ce81',
 contractHistorySha256:'1ce47895527e4b75aa6da5fe3a812120bdf4c7302e682f67ae127b317c67af66',
 expectedPointsSha256:'89fa131b0270d91a4db9d085a0036a3bddd92e357c07a5f8e4923151202b5a66',
 sourceDate:'2026-12-30',pass:2800,network:'read-only'
}),Object.freeze({
 commit:'de5ade20da0fe906658100b9cb54091a29a84491',
 buildId:'t1c-de5ade20-9443d149',
 digest:'9443d149c01054a9673959c3acb682c389fc1c394165d76be3ff21aea54065d7',
 manifest:'13cc8897044ba099f987f3486e021d6993d8101a6098ffc0738fa0db4928b840',
 snapshotSha256:'8c3431bb6dc1a8b5a089a8abecef5b24cff708f4acc58e89ded89de541fb3a2d',
 articlesSha256:'00bae17a3b9c7e2db2776276288334ae9efbf1cb90c7ad47b7a024825b0accd2',
 historySha256:'ac39578043cf89c4075544fcf41c89808573651bfedb49d9985ebf939bb9749b',
 draftBookSha256:'6eba352f43b5e96571f378b4773e5ca0a162691d0b0cf900f80c0b1eed0501f7',
 statisticsSha256:'7d723cfec0428f64c73c6c6a7fc355d3d3f11d60c987d2beb6187eb0b1c674a8',
 roomsSha256:'11abaa61568c9ba11e28b32d847e6615d45d814e09d4eb75ef21bcb3925f2552',
 primeReplaySha256:'045114d63b68f153be891644717b5030b3391f5f3708c0672becb8324894ce81',
 contractHistorySha256:'1ce47895527e4b75aa6da5fe3a812120bdf4c7302e682f67ae127b317c67af66',
 expectedPointsSha256:'64f3fb241b394ed0416c17ef4957fafe2c58209f51236a19e595dd6fac1c5c13',
 sourceDate:'2026-12-24',pass:2774,network:'read-only'
}),Object.freeze({
 commit:'5749d59a0e647226c22ca323ee0cd6364b5e3671',
 buildId:'t1c-5749d59a-b160c1b1',
 digest:'b160c1b17ce65f5ac247b23d3ceedf56536e00f0f1c8cbb013c2d0fbb1482f5e',
 manifest:'7bc2392e248a80b6b347df6eb33ff9d9b16eca224420f3bb668e43fd6be03399',
 snapshotSha256:'8c3431bb6dc1a8b5a089a8abecef5b24cff708f4acc58e89ded89de541fb3a2d',
 articlesSha256:'00bae17a3b9c7e2db2776276288334ae9efbf1cb90c7ad47b7a024825b0accd2',
 historySha256:'ac39578043cf89c4075544fcf41c89808573651bfedb49d9985ebf939bb9749b',
 draftBookSha256:'6eba352f43b5e96571f378b4773e5ca0a162691d0b0cf900f80c0b1eed0501f7',
 statisticsSha256:'483668e65b5a4d7f38b80933516caf496ec590fa787b0a519d54ff232fa6089e',
 roomsSha256:'11abaa61568c9ba11e28b32d847e6615d45d814e09d4eb75ef21bcb3925f2552',
 primeReplaySha256:'045114d63b68f153be891644717b5030b3391f5f3708c0672becb8324894ce81',
 contractHistorySha256:'1ce47895527e4b75aa6da5fe3a812120bdf4c7302e682f67ae127b317c67af66',
 sourceDate:'2026-12-24',pass:2717,network:'read-only'
}),Object.freeze({
 commit:'751e5fcac7c0b69d1b3ec7c639de66f75807d797',
 buildId:'t1c-751e5fca-280d62f4',
 digest:'280d62f4023f3e92660e9be9fca0c09ea9b52df4c63219f6c6e251cf1689c5af',
 manifest:'eb5677ec7255ef05f22bafe3ef152c1d0be0a8eb57333e104e7d6b47db7dc275',
 snapshotSha256:'8c3431bb6dc1a8b5a089a8abecef5b24cff708f4acc58e89ded89de541fb3a2d',
 articlesSha256:'00bae17a3b9c7e2db2776276288334ae9efbf1cb90c7ad47b7a024825b0accd2',
 historySha256:'ac39578043cf89c4075544fcf41c89808573651bfedb49d9985ebf939bb9749b',
 draftBookSha256:'6eba352f43b5e96571f378b4773e5ca0a162691d0b0cf900f80c0b1eed0501f7',
 statisticsSha256:'483668e65b5a4d7f38b80933516caf496ec590fa787b0a519d54ff232fa6089e',
 roomsSha256:'11abaa61568c9ba11e28b32d847e6615d45d814e09d4eb75ef21bcb3925f2552',
 primeReplaySha256:'045114d63b68f153be891644717b5030b3391f5f3708c0672becb8324894ce81',
 contractHistorySha256:'1ce47895527e4b75aa6da5fe3a812120bdf4c7302e682f67ae127b317c67af66',
 sourceDate:'2026-12-24',pass:2691,network:'read-only'
}),Object.freeze({
 commit:'2c553b8ccea723f8456716a8e3086fd146d96faf',
 buildId:'t1c-2c553b8c-79886351',
 digest:'79886351a578e4f199e235320bae09be6f27f32bbfb04994a9597eb5d77afdd4',
 manifest:'38a67da3f290cbfad0bb5dcd027d878be87431c972ab93af5962feb0b371086a',
 snapshotSha256:'8c3431bb6dc1a8b5a089a8abecef5b24cff708f4acc58e89ded89de541fb3a2d',
 articlesSha256:'00bae17a3b9c7e2db2776276288334ae9efbf1cb90c7ad47b7a024825b0accd2',
 historySha256:'ac39578043cf89c4075544fcf41c89808573651bfedb49d9985ebf939bb9749b',
 draftBookSha256:'6eba352f43b5e96571f378b4773e5ca0a162691d0b0cf900f80c0b1eed0501f7',
 statisticsSha256:'483668e65b5a4d7f38b80933516caf496ec590fa787b0a519d54ff232fa6089e',
 roomsSha256:'11abaa61568c9ba11e28b32d847e6615d45d814e09d4eb75ef21bcb3925f2552',
 contractHistorySha256:'1ce47895527e4b75aa6da5fe3a812120bdf4c7302e682f67ae127b317c67af66',
 sourceDate:'2026-12-24',pass:2638,network:'read-only'
})]);
export function pinFor(dir,earlier=EARLIER){
 const f=path.join(dir,'MANIFEST.sha256'),m=fs.existsSync(f)&&fs.lstatSync(f).isFile()?sha256(fs.readFileSync(f)):null;
 return earlier.find(p=>p.manifest===m)??PIN;
}
const MAIN='https://ups-desktop2-test.pages.dev';
const PREVIOUS='https://eeba6a80.ups-desktop2-test.pages.dev';
const refuse=m=>{throw Error(m);};
export function inspect(dir,pin=pinFor(dir),marks=heldMarks(ROOT)){
 const files=new Map();
 function walk(d){
  for(const e of fs.readdirSync(d,{withFileTypes:true})){
   const p=path.join(d,e.name),s=fs.lstatSync(p);
   if((s.mode&0o077)!==0)refuse('candidate permissions not private');
   if(s.isDirectory())walk(p);
   else if(s.isFile()&&s.nlink===1)files.set(path.relative(dir,p).split(path.sep).join('/'),fs.readFileSync(p));
   else refuse('candidate contains links or non-regular files');
  }
 }
 walk(dir);
 refuseHeld(files,marks);   // before anything else: no file holds a team name that waits for the commissioner
 const read=p=>files.get(p)||refuse('missing candidate file');
 const manifest=read('MANIFEST.sha256');
 if(sha256(manifest)!==pin.manifest)refuse('exact approved manifest differs');
 const rows=parseManifest(manifest.toString('utf8'));
 if(rows.length!==files.size-1||new Set(rows.map(r=>r.path)).size!==rows.length||rows.some(r=>r.path==='MANIFEST.sha256'||!files.has(r.path)||sha256(read(r.path))!==r.sha256))refuse('candidate files differ from approved manifest');
 if([...files.keys()].some(p=>!isHostedAllowed(p)&&!reviewFiles.includes(p))||!reviewMatches([...files.keys()],read))refuse('file or artwork allowlist');
 if(digestOf(rows)!==pin.digest||sha256(read(DATA_PATH))!==pin.snapshotSha256)refuse('content or data digest differs');
 if(pin.articlesSha256?sha256(read(ARTICLES_PATH))!==pin.articlesSha256:files.has(ARTICLES_PATH)&&!/CENTER_ARTICLES = null;\s*$/.test(read(ARTICLES_PATH).toString()))refuse('UPS Center issues differ from the approved ones');
 if(pin.historySha256?sha256(read(HISTORY_PATH))!==pin.historySha256:files.has(HISTORY_PATH)&&!/PLAYOFF_HISTORY = null;\s*$/.test(read(HISTORY_PATH).toString()))refuse('past playoffs differ from the approved ones');
 if(pin.draftBookSha256?sha256(read(BOOK_PATH))!==pin.draftBookSha256:files.has(BOOK_PATH)&&!/DRAFT_BOOK = null;\s*$/.test(read(BOOK_PATH).toString()))refuse('past drafts differ from the approved ones');
 if(pin.statisticsSha256?sha256(read(STATISTICS_PATH))!==pin.statisticsSha256:files.has(STATISTICS_PATH)&&!/STATISTICS_TEXT = null;\s*$/.test(read(STATISTICS_PATH).toString()))refuse('statistics differ from the approved ones');
 if(pin.primeReplaySha256?sha256(read(PRIME_REPLAY_PATH))!==pin.primeReplaySha256:files.has(PRIME_REPLAY_PATH)&&!/PRIME_REPLAY_TEXT = null;\s*$/.test(read(PRIME_REPLAY_PATH).toString()))refuse('the Prime Time replay differs from the approved one');
 if(pin.leagueHistorySha256?sha256(read(LEAGUE_HISTORY_PATH))!==pin.leagueHistorySha256:files.has(LEAGUE_HISTORY_PATH)&&!/LEAGUE_HISTORY = null;\s*$/.test(read(LEAGUE_HISTORY_PATH).toString()))refuse('past seasons differ from the approved ones');
 if(pin.roomsSha256?sha256(read(ROOMS_PATH))!==pin.roomsSha256:files.has(ROOMS_PATH)&&!/ROOMS_REPLAY = null;\s*$/.test(read(ROOMS_PATH).toString()))refuse('the 2026 replay differs from the approved one');
 if(pin.callupsSha256?sha256(read(CALLUPS_PATH))!==pin.callupsSha256:files.has(CALLUPS_PATH)&&!/CALLUP_HISTORY = null;\s*$/.test(read(CALLUPS_PATH).toString()))refuse('last season’s call-ups differ from the approved ones');
 if(pin.contractHistorySha256?sha256(read(CONTRACT_HISTORY_PATH))!==pin.contractHistorySha256:files.has(CONTRACT_HISTORY_PATH)&&!/CONTRACT_HISTORY_TEXT = null;\s*$/.test(read(CONTRACT_HISTORY_PATH).toString()))refuse('the contract history differs from the approved one');
 if(pin.expectedPointsSha256?sha256(read(EXPECTED_POINTS_PATH))!==pin.expectedPointsSha256:files.has(EXPECTED_POINTS_PATH)&&!/EXPECTED_POINTS_TEXT = null;\s*$/.test(read(EXPECTED_POINTS_PATH).toString()))refuse('expected points differ from the approved ones');
 if(read('_headers').toString()!==candidateHeaders())refuse('security headers differ');
 if(read(ROUTES_PATH).toString()!==ROUTES_TEXT)refuse('the relay must answer /live/ only');
 const stamp=JSON.parse(read('build.json').toString());
 if(['commit','buildId','digest','snapshotSha256','sourceDate'].some(k=>stamp[k]!==pin[k])||stamp.kind!=='snapshot-candidate'||stamp.tier!=='hosted-snapshot-candidate'||stamp.network!=='read-only'||stamp.artwork!=='review'||stamp.tests?.pass!==pin.pass||stamp.tests?.fail!==0||stamp.tests?.skipped!==0||JSON.stringify(stamp.tests?.known??[])!==JSON.stringify(pin.known??[])||stamp.tests?.browser!==true)refuse('build stamp differs');
 return files.size;
}
export function parseArgs(args){
 const a=args.slice();const dir=a.shift();
 if(!dir||dir.startsWith('--'))refuse('candidate directory required');
 if(a.length!==new Set(a).size||a.some(x=>!['--access-confirmed','--execute'].includes(x)))refuse('unexpected argument');
 if(a.includes('--execute')&&!a.includes('--access-confirmed'))refuse('review BOTH Access applications and attest before upload');
 return {dir,execute:a.includes('--execute'),access:a.includes('--access-confirmed')};
}
export async function anonymous(addresses,check=checkLoggedOut){
 let ok=true;
 for(const a of addresses)for(const p of SNAPSHOT_PATHS){
  const r=await check(a,p); console.log((r.ok?'PASS ':'FAIL ')+r.detail);ok=ok&&r.ok;
 }
 return ok;
}
export function command(dir,pin=PIN){return ['--no-install','wrangler','pages','deploy',dir,'--project-name',PROJECT,'--branch','main','--commit-hash',pin.commit,'--commit-message',pin.buildId,'--no-bundle'];}
// The same first read wrangler makes. A refused token or wrong account stops here, before the one attempt is recorded and before any upload.
export async function tokenWorks(env,get=fetch){
 const r=await get('https://api.cloudflare.com/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID+'/pages/projects/'+PROJECT,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+env.CLOUDFLARE_API_TOKEN}});
 if(r.status!==200)refuse('Cloudflare did not accept the token or account ID ('+r.status+'). Nothing was uploaded and no attempt was used.');
}
async function main(args,env=process.env){
 const {dir,execute,access}=parseArgs(args),pin=pinFor(dir);
 const git=(...a)=>execFileSync('git',a,{cwd:ROOT,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const repo=fs.realpathSync(git('rev-parse','--show-toplevel'));
 if(git('status','--porcelain')||git('branch','--show-current')!=='claude/desktop2-chatgpt-m2'||git('rev-parse','HEAD')!==git('rev-parse','origin/claude/desktop2-chatgpt-m2'))refuse('clean pushed approved draft branch required');
 execFileSync('git',['merge-base','--is-ancestor',pin.commit,'HEAD'],{cwd:ROOT,stdio:'ignore'});
 const candidate=assertPrivateCandidate(dir,repo);
 console.log('PASS exact approved candidate: '+pin.buildId+' ('+inspect(candidate,pin)+' files)');
 const decl=JSON.parse(fs.readFileSync(tokenDeclarationPath(env),'utf8'));
 if(!Array.isArray(decl.permissions)||decl.permissions.length!==1||decl.permissions[0]!=='pages_edit'||!(Date.parse(decl.expires_utc)-Date.now()>=MIN_TOKEN_HOURS*36e5))refuse('Pages-only token declaration/expiry');
 const log=logPath(env),marker=path.join(privateDir(env),'t1-'+pin.buildId+'.attempt');
 if(fs.existsSync(marker))refuse('this exact release already attempted; inspect dashboard, do not retry');
 const now=new Date().toISOString(),entries=parseLog(fs.readFileSync(log,'utf8'));
 if(dropsOnDay(entries,now.slice(0,10))>=MAX_DROPS_PER_UTC_DAY)refuse('daily drop limit');
 console.log('PASS token declaration and daily limit');
 if(!await anonymous([MAIN,PREVIOUS]))refuse('logged-out preflight failed');
 if(!execute){console.log('DRY RUN: nothing uploaded. Access membership/aliases and retention must be checked in dashboard.');return;}
 if(!access||env.UPS_DESKTOP2_DEPLOY_APPROVED!=='1'||!env.CLOUDFLARE_API_TOKEN||!/^[a-fA-F0-9]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID||''))refuse('explicit approval flag, local token and correct account ID required');
 await tokenWorks(env);
 console.log('PASS Cloudflare accepts the token for this project');
 // Recheck bytes immediately before upload. No archive or release-note copy.
 inspect(candidate,pin);
 const started=new Date().toISOString();
 if(dropsOnDay(parseLog(fs.readFileSync(log,'utf8')),started.slice(0,10))>=MAX_DROPS_PER_UTC_DAY)refuse('daily drop limit');
 fs.writeFileSync(marker,started+' '+pin.manifest+'\n',{flag:'wx',mode:0o600});
 const append=(kind,note)=>fs.appendFileSync(log,formatLine(new Date().toISOString(),kind,pin.commit,pin.digest,PROJECT,'Commissioner',note)+'\n');
 append('attempt','snapshot candidate; '+pin.buildId);
 const r=spawnSync('npx',command(candidate,pin),{cwd:ROOT,env,encoding:'utf8',maxBuffer:4*1024*1024});
 const hash=((r.stdout||'')+'\n'+(r.stderr||'')).match(/https:\/\/[a-z0-9]+\.ups-desktop2-test\.pages\.dev\b/g)?.at(-1);
 if(r.status!==0||!hash)refuse('upload result uncertain; inspect Pages deployment history immediately. Remove any new data-bearing deployment if not verified. Do not retry.');
 console.log('Uploaded exact candidate: '+hash);
 if(!await anonymous([MAIN,hash]))refuse('POST-UPLOAD PRIVACY FAILURE: restore prior simulated deployment, remove this data-bearing deployment and verify its hash no longer serves data: '+hash);
 append('deployed','snapshot candidate; '+pin.buildId+'; '+hash);
 console.log('Logged-out checks passed. Signed-in verification still required on both addresses. Confirm build ID and direct data-module no-store headers; if any failure restore prior simulated deployment and delete this data-bearing deployment.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main(process.argv.slice(2)).catch(e=>{console.error('Snapshot release STOPPED: '+e.message);process.exitCode=1;});
