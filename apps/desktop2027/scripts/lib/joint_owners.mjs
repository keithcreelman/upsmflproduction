// Seasons two people owned a team together, by ruling. Such a season is the pair's own: it is one owner entry of its own and is in neither person's career.
// No owner names here. Each person is looked up in the ownership register by the first season they had a team alone.
import {shownOwnerName} from './owner_names.mjs';
export const JOINT=Object.freeze([
 Object.freeze({ruling:'DR-OWNER2018REC-02',season:2018,franchiseId:'0002',alone:Object.freeze([Object.freeze([2019,'0002']),Object.freeze([2019,'0005'])])})]);
const refuse=why=>{throw Error('Joint owners refused: '+why);};
/** "Pat Example & Sam Example" is said "Pat & Sam Example". */
const together=([a,b])=>{const [x,y]=[a,b].map(n=>n.split(' '));return x.length>1&&x.at(-1)===y.at(-1)?x.slice(0,-1).join(' ')+' & '+b:a+' & '+b;};
/**
 * The joint owner of that season's team, or null: {id, name, now, joint}. The register may hold the season in one of two ways: under the first of the two alone,
 * as it does today, or corrected, with the pair as its owner and both people listed in joint_owners. Each gives the same answer. Anything else disagrees with the
 * ruling, and so does a joint season in the register that isn't listed here. Either stops the build, so the two can't drift apart.
 */
export function jointOwner(register,season,franchiseId,list=JOINT){
 const alias=register.owner_aliases??{},person=n=>Object.hasOwn(alias,n)?alias[n]:n,row=(y,id)=>{const found=register.rows.filter(r=>r.season===y&&r.franchise_id===id);if(found.length!==1||!found[0].owner)refuse('no owner on record for '+y+' '+id);return found[0];};
 const entry=list.find(j=>j.season===season&&j.franchiseId===franchiseId),then=row(season,franchiseId);
 if(!entry){if(then.joint_owners!==undefined)refuse('the ownership register has a joint season with no ruling listed here, '+season+' '+franchiseId);return null;}
 const pair=entry.alone.map(([y,id])=>{const r=row(y,id);if(r.joint_owners!==undefined)refuse(y+' '+id+' isn’t one person’s season');return person(r.owner);});
 if(pair[0]===pair[1])refuse('one person twice in '+entry.ruling);
 const listed=then.joint_owners,agrees=listed===undefined?person(then.owner)===pair[0]:Array.isArray(listed)&&listed.length===2&&pair.every(p=>listed.map(person).includes(p))&&then.owner===together(pair);
 if(!agrees)refuse('the ownership register and '+entry.ruling+' disagree about '+season+' '+franchiseId);
 return {id:'j'+franchiseId+'-'+season,name:together(pair.map(n=>shownOwnerName(n,alias))),now:null,joint:true};
}
