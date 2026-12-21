// Local synthetic proof using the identical JOSE verification function as the Worker.
// No remote JWKS, Access credentials, MFL requests, or provider resources.
import assert from 'node:assert/strict';
import {generateKeyPair,exportJWK,createLocalJWKSet,SignJWT} from 'jose';
import {joseAuthorizer} from './jose_auth.mjs';
const issuer='https://fixture.cloudflareaccess.com',audience='a'.repeat(64),now=Date.parse('2026-12-21T19:00:00Z'),epoch=now/1000;
const pair=await generateKeyPair('RS256',{extractable:true}),wrong=await generateKeyPair('RS256');
const jwk={...await exportJWK(pair.publicKey),kid:'fixture',alg:'RS256',use:'sig'};
const auth=joseAuthorizer({issuer,audience,keys:createLocalJWKSet({keys:[jwk]}),clock:()=>now});
const claims={iss:issuer,aud:[audience],sub:'synthetic-reviewer',exp:epoch+60,nbf:epoch-1};
const sign=(payload,key=pair.privateKey)=>new SignJWT(payload).setProtectedHeader({alg:'RS256',kid:'fixture'}).sign(key);
const request=value=>new Request('https://fixture.invalid/api/t2/league-observation',{headers:value?{'cf-access-jwt-assertion':value}:{}});
const good=await sign(claims);
const [header,payload,signature]=good.split('.');
const encoded=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const {sub,...missingSubject}=claims;
const cases=[
 ['valid signature',good,true],
 ['wrong signing key',await sign(claims,wrong.privateKey),false],
 ['expired',await sign({...claims,exp:epoch}),false],
 ['future not-before',await sign({...claims,nbf:epoch+1}),false],
 ['wrong audience',await sign({...claims,aud:['b'.repeat(64)]}),false],
 ['wrong issuer',await sign({...claims,iss:'https://wrong.cloudflareaccess.com'}),false],
 ['missing subject',await sign(missingSubject),false],
 ['tampered payload',[header,encoded({...claims,sub:'other'}),signature].join('.'),false],
 ['unsigned algorithm none',encoded({alg:'none'})+'.'+payload+'.',false],
 ['malformed','fixture',false],
 ['missing',null,false]
];
for(const [label,value,expected] of cases){assert.equal(await auth(request(value)),expected,label);console.log('PASS',label);}
console.log('REAL JOSE: '+cases.length+'/'+cases.length+' synthetic JWT checks; no external key lookup.');
