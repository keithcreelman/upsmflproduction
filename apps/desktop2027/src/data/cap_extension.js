// The price of a one- or two-year extension. Pure arithmetic: no page code, nothing is sent anywhere.
//
// Copied from worker/src/extension_pricing.js at commit 6180ab9d (priceExtension and resolveCurrentAav, version 2026-09-26.1).
// tests/front_office_real.check.mjs runs the original beside this copy. The recorded contract arrives already read, so this copy takes the
// yearly averages as numbers. A price that can't be worked out is a refusal with a reason, never a guess.
const RAISES=Object.freeze({1:Object.freeze({1:10000,2:20000}),2:Object.freeze({1:3000,2:5000})});
const GROUP=Object.freeze({QB:'QB',RB:'RB',WR:'WR',TE:'TE',LB:'LB',DE:'DL',DT:'DL',DL:'DL',NT:'DL',EDGE:'DL',ED:'DL',CB:'DB',S:'DB',FS:'DB',SS:'DB',DB:'DB',K:'PK',PK:'PK',P:'PN',PN:'PN'});
const roundK=n=>Math.round(n/1000)*1000;
/** Offense: QB, RB, WR, TE. Everyone else, kickers and punters included, is on the other side. */
export const isOffense=pos=>['QB','RB','WR','TE'].includes(GROUP[pos]);
/**
 * i: {position, remainingYears, salary, averages:[current, next?], tcv, term, priorAverages?, years: 1|2}
 * priorAverages: last season's averages for the same contract; its last one is the average the contract has rolled to.
 */
export function priceExtension(i){
 const no=reason=>({ok:false,reason});
 if(i.years!==1&&i.years!==2)return no('An extension is one or two years.');
 const group=GROUP[i.position];
 if(!group)return no('His position isn’t known.');
 if(!Number.isInteger(i.remainingYears)||i.remainingYears<1)return no('His contract has already ended.');
 if(i.remainingYears>1)return no('Only a player in his last contract year can be extended.');
 if(!(i.salary>0))return no('His salary isn’t recorded.');
 const from=i.priorAverages?.length?i.priorAverages.at(-1):i.averages?.length?i.averages[0]:i.tcv>0&&i.term>0?Math.round(i.tcv/i.term):null;
 if(!(from>0))return no('His average salary isn’t recorded.');
 const average=roundK(from),salary=Math.max(1000,roundK(i.salary)),raise=RAISES[isOffense(i.position)?1:2][i.years],next=Math.max(1000,roundK(average+raise));
 const tcv=salary+next*i.years,guaranteed=tcv>4000?Math.round(tcv*0.75):Math.max(0,tcv-salary);
 return {ok:true,years:i.years,average,raise,next,salary,schedule:[salary,...Array(i.years).fill(next)],tcv,guaranteed};
}
/** The least either added year may be when a two-year extension is loaded: 20% of the two together, up to the next $1,000. */
export const loadedLeast=price=>Math.max(1000,Math.ceil(price.next*2*20/100/1000)*1000);
/** A two-year extension with its two added years moved apart. price: a two-year answer from priceExtension. first: dollars for the first added year. */
export function loadExtension(price,first){
 const least=loadedLeast(price),second=price.next*2-first,money=n=>'$'+n.toLocaleString('en-US');
 if(price.years!==2)return {ok:false,reason:'Only a two-year extension can be loaded.'};
 if(!Number.isInteger(first)||first%1000)return {ok:false,reason:'Use whole thousands.'};
 if(first<least||second<least)return {ok:false,reason:'Each added year must be at least '+money(least)+', 20% of the '+money(price.next*2)+' total.'};
 if(first===second)return {ok:false,reason:'Equal years are the even two-year extension.'};
 return {...price,schedule:[price.salary,first,second],added:[first,second],loaded:first>second?'FL':'BL'};
}
