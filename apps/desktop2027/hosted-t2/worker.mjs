// Inactive candidate; not referenced by the existing Pages publisher.
import {DurableObject} from 'cloudflare:workers';
import {remoteAccessAuthorizer} from './jose_auth.mjs';
import {REFRESH_FAILURES} from '../scripts/lib/observed_league_service.mjs';
import {boundedCapture,createGateway,durableService} from './adapter.mjs';
function gateway(env){
 let authorize=async()=>false,configured=false;try{authorize=remoteAccessAuthorizer({issuer:env.ACCESS_ISSUER,audience:env.ACCESS_AUDIENCE});configured=true;}catch{}
 return createGateway({authorize,enabled:configured&&env.OBSERVATION_ENABLED==='yes',lookup:()=>env.OBSERVATION_STORE.get(env.OBSERVATION_STORE.idFromName('regular-season-2026'))});
}
export default {fetch:(request,env)=>gateway(env).fetch(request),scheduled:async(event,env)=>{const r=await gateway(env).scheduled(event);if(r.result==='failed')console.warn('observation refresh failed',REFRESH_FAILURES.includes(r.failure)?r.failure:'storage');}};
export class LeagueObservation extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.storage=ctx.storage;this.env=env;}
 service(){
  return durableService({storage:this.storage,capture:()=>boundedCapture(fetch)});
 }
 async readObservation(){return this.service().readObservation();}
 async scheduledRefresh(){if(this.env.OBSERVATION_ENABLED!=='yes')return {result:'disabled'};return this.service().scheduledRefresh();}
}
