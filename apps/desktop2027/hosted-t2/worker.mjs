// Inactive candidate; not referenced by the existing Pages publisher.
import {DurableObject} from 'cloudflare:workers';
import {createRemoteJWKSet,jwtVerify} from 'jose';
import {accessAuthorizer,boundedCapture,createGateway,durableService} from './adapter.mjs';
function authorizer(env){
 const issuer=env.ACCESS_ISSUER,audience=env.ACCESS_AUDIENCE;
 // Validate fixed configuration before constructing a remote key-set URL.
 accessAuthorizer({issuer,audience,verifySigned:async()=>{throw Error('not configured');}});
 const keys=createRemoteJWKSet(new URL(issuer+'/cdn-cgi/access/certs'),{timeoutDuration:5000});
 return accessAuthorizer({issuer,audience,verifySigned:async(jwt,options)=>(await jwtVerify(jwt,keys,options)).payload});
}
function gateway(env){
 let authorize=async()=>false,configured=false;try{authorize=authorizer(env);configured=true;}catch{}
 return createGateway({authorize,enabled:configured&&env.OBSERVATION_ENABLED==='yes',lookup:()=>env.OBSERVATION_STORE.get(env.OBSERVATION_STORE.idFromName('regular-season-2026'))});
}
export default {fetch:(request,env)=>gateway(env).fetch(request),scheduled:async(event,env)=>{await gateway(env).scheduled(event);}};
export class LeagueObservation extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.storage=ctx.storage;this.env=env;}
 service(){
  return durableService({storage:this.storage,capture:()=>boundedCapture(fetch)});
 }
 async readObservation(){return this.service().readObservation();}
 async scheduledRefresh(){if(this.env.OBSERVATION_ENABLED!=='yes')return {result:'disabled'};return this.service().scheduledRefresh();}
}
