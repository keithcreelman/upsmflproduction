// Manual local-only runtime verification. Does not run inside the repository safe suite.
// Bundle in a throwaway directory with credentials removed; no upload or account access intended.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdtemp,readdir,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
const require=createRequire(import.meta.url);
const wranglerRequire=createRequire(require.resolve('wrangler'));
const {Miniflare,createFetchMock}=wranglerRequire('miniflare');
const temp=await mkdtemp(join(tmpdir(),'ups-t2-runtime-'));
let mf,fetchMock;
try{
 const home=join(temp,'home'),out=join(temp,'bundle');await mkdir(home);await mkdir(out);
 const wrangler=join(here,'node_modules','.bin','wrangler');
 const result=spawnSync(wrangler,['deploy','--config',join(here,'wrangler.example.jsonc'),'--dry-run','--outdir',out],{cwd:here,env:{PATH:process.env.PATH,HOME:home,USERPROFILE:home,WRANGLER_SEND_METRICS:'false',CI:'true'},stdio:'inherit',timeout:120_000});
 assert.equal(result.error,undefined);assert.equal(result.status,0,'local bundle failed');
 const entries=(await readdir(out)).filter(p=>/\.(?:m?js)$/.test(p));assert.equal(entries.length,1,'expected exactly one Worker module');
 fetchMock=createFetchMock();fetchMock.disableNetConnect();
 mf=new Miniflare({
  modules:true,scriptPath:join(out,entries[0]),compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],
  bindings:{OBSERVATION_ENABLED:'no'},durableObjects:{OBSERVATION_STORE:{className:'LeagueObservation',useSQLite:true}},fetchMock
 });
 const route='https://fixture.invalid/api/t2/league-observation';
 assert.equal((await mf.dispatchFetch(route)).status,403);
 assert.equal((await mf.dispatchFetch(route,{method:'POST'})).status,405);
 assert.equal((await mf.dispatchFetch('https://fixture.invalid/refresh')).status,404);
 const ns=await mf.getDurableObjectNamespace('OBSERVATION_STORE'),stub=ns.get(ns.idFromName('regular-season-2026'));
 const empty=await stub.readObservation();assert.equal(empty.status,503);assert.equal(empty.body.observation,null);
 assert.equal((await stub.scheduledRefresh()).result,'disabled');
 console.log('WORKER LOCAL: bundle loaded, route denied, SQLite-backed DO read and disabled refresh verified; no outbound requests allowed.');
}finally{try{if(mf)await mf.dispose();if(fetchMock)await fetchMock.close();}finally{await rm(temp,{recursive:true,force:true});}}
