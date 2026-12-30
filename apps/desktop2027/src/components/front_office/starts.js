// What each contract action sends: its name for startAction (kit/act.js), what goes with it, and what the review says when the league's own terms can't be read here.
// Every page that offers one uses these, so the same choice can never be sent two ways. Nothing is sent from here.
import {moneyExact,contractType} from '../../format/index.js';
import {extensionPrice,loadedPrice,RULES} from '../../data/cap_team.js';
import {restructure} from '../../data/restructure.js';
const UNSETTLED='The league hasn’t settled what is guaranteed once an option is used.',RAISE=moneyExact(RULES.optionRaise);
export const typeWords=status=>{const t=contractType(status);return [t.label,...t.modifiers.map(m=>m.toLowerCase())].join(' · ');};
/** What the review of a rookie option says. */
export function optionLines(r){
 const o=r.actions.find(a=>a.key==='option')?.option;
 return {title:'Rookie option: '+r.name,confirm:'Use the option',lines:[o.year+': '+moneyExact(o.salary)+', his '+o.last+' salary of '+moneyExact(o.third)+' plus '+RAISE+'.','Decided '+o.when+'.','He can be extended after the '+o.year+' season, not in the same summer as the option.',UNSETTLED]};
}
export const tagLines=(r,season)=>({title:'Tag '+r.name,confirm:'Tag him',source:'This price is an estimate.',lines:[season+': '+(r.tag.atLeast?'at least ':'')+(r.tag.price===null?'price not known':moneyExact(r.tag.price)),r.tag.why,...(r.tag.notes??[]),'Adds one year, '+season+', to the contract he has.','Uses your '+r.tag.side+' tag for '+season+'.','It is final once it is locked. He can be traded.','He can’t be extended after this. He goes to the next auction.']});
/** What one action offers: [{label,id,args,estimate}]. An extension or MYM asks for its length, so it gets one for each length. */
export function starts(r,a,season){
 const move=(label,move,confirm=label,more={})=>[{label,id:'roster_move',args:{playerId:r.id,move,...more},estimate:{title:label+': '+r.name,lines:a.lines??[a.detail],confirm}}];
 if(a.key==='cut')return move('Cut','drop','Cut',{estimate:r.cut.own??r.cut.cost});   // this site's own figure, so the review can say when the league's differs
 if(a.key==='toir')return move('Place on IR','to_ir');
 if(a.key==='activate')return move('Activate','from_ir');
 if(a.key==='callup')return move('Call up','from_taxi');
 if(a.key==='totaxi')return move('Send to taxi','to_taxi');
 if(a.key==='option')return [{label:'Use the option',id:'rookie_option',args:{playerId:r.id,season:r.end},estimate:optionLines(r)}];
 if(a.key==='tag')return r.tag?.ok?[{label:'Tag',id:'tag',args:{playerId:r.id,season:season+1},estimate:tagLines(r,season+1)}]:[];
 if(a.key==='extend'||a.key==='extendLater')return [1,2].map(years=>{const p=extensionPrice(r,years,season);return p.ok&&{label:(a.key==='extend'?'':'Extend ')+years+(years===1?' year':' years'),id:'extension',args:{playerId:r.id,years,...(a.key==='extend'?{estimate:p.league?p.own:p.next}:{forSeason:season+1})},estimate:{title:'Extend '+r.name,confirm:'Extend him',lines:Array.from({length:years},(_,i)=>(p.from+i)+': '+moneyExact(p.next))}};}).filter(Boolean);
 if(a.key==='mym')return [2,3].map(years=>({label:years+' years',id:'mym',args:{playerId:r.id,years},estimate:{title:'MYM: '+r.name,confirm:'Make the contract',lines:Array.from({length:years},(_,i)=>(season+i)+': '+moneyExact(r.contract.currentSalary))}}));
 return [];
}
/** A two-year extension with its years moved apart. -> what to send, or null when the rules don't allow it. */
export function splitStart(r,a,season,first){
 const p=loadedPrice(r,first,season);if(!p.ok)return null;const added=p.added??[p.next,p.next];
 return {id:'extension',args:{playerId:r.id,years:2,nextSeason:first,...(a.key==='extendLater'?{forSeason:season+1}:{})},estimate:{title:'Extend '+r.name,confirm:'Extend him',lines:[...added.map((v,i)=>(p.from+i)+': '+moneyExact(v)),'Total '+moneyExact(p.tcv)+', guaranteed '+moneyExact(p.guaranteed)]}};
}
/** The same total over the years left, moved between them. to: whole dollars, one for each year from `season` on. */
export function restructureStart(r,season,to){
 const from=r.nextYears,x=restructure({contractStatus:r.contract.contractStatus,from,to});if(!x.ok)return null;
 return {id:'restructure',args:{playerId:r.id,season,to:to.slice()},estimate:{title:'Restructure '+r.name,confirm:'Restructure him',lines:[...to.map((v,i)=>(season+i)+': '+moneyExact(v)+(v===from[i]?'':', was '+moneyExact(from[i]))),'Total '+moneyExact(to.reduce((a,b)=>a+b,0))+', guaranteed '+moneyExact(x.guaranteed),'Contract: '+typeWords(x.status)]}};
}
