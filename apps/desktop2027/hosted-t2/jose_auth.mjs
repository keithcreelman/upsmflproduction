// Shared real JOSE boundary, using a local key resolver only in the offline verification.
import {createRemoteJWKSet,jwtVerify} from 'jose';
import {accessAuthorizer} from './adapter.mjs';
export function joseAuthorizer({issuer,audience,keys,clock=Date.now}){
 return accessAuthorizer({issuer,audience,clock,verifySigned:async(jwt,options)=>(await jwtVerify(jwt,keys,{...options,currentDate:new Date(clock())})).payload});
}
export function remoteAccessAuthorizer({issuer,audience}){
 // Validate trusted configuration before constructing the JWKS URL.
 accessAuthorizer({issuer,audience,verifySigned:async()=>{throw Error('not configured');}});
 const keys=createRemoteJWKSet(new URL(issuer+'/cdn-cgi/access/certs'),{timeoutDuration:5000});
 return joseAuthorizer({issuer,audience,keys});
}
