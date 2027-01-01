// UI rehearsal only. No verified identity, authentication, owner records, permissions, audit service or write authority.
import {franchiseById} from './sim_franchises.js';
import {ROUND_SIX} from './sim_rookie.js';
import {rookieContract} from '../format/index.js';
export const COMMISSIONER_SECTIONS=Object.freeze([
 ['Overview','Health summary'],
 ['League administration','MFL Settings · Update League Calendar'],
 ['Transactions and repairs','Contract corrections · Trade exceptions'],
 ['Seasonal events','Auction War Room monitoring · Draft console'],
 ['Rules and compliance','Rule proposals · Missed nominations'],
 ['Communications','Discord routing · Announcements'],
 ['System health','Health · Kill switches'],
 ['Audit history','Access and action records']
]);
export const ACCESS_REASONS=Object.freeze(['Review reported problem','Verify roster display','Investigate failed transaction']);
export const PROTECTED=Object.freeze(['Pending blind bids and amounts','Bid count and projected room after bids','Auction proxy maxima','Watchlists','Private notes','Private draft board']);
export const RULE_TOPICS=Object.freeze([
 {id:'rookie-draft',title:'Rookie Draft eligibility and salary',summary:'Round 6 permits defensive players, kickers and punters. The actual eligible player set needs server verification.',example:'Sample Round 6 positions: '+ROUND_SIX.join(', ')+'.',route:'rookie-draft'},
 {id:'contracts',title:'Contracts, tags and cap',summary:'A preview must show the affected seasons, exact obligations and roster impact before any action; unknown amounts remain unknown.',example:'The approved rookie salary schedule supplies the sample contract below.',route:'front-office'},
 {id:'auctions',title:'Auction proxy bids and nominations',summary:'A confirmed outbid releases the private commitment. Unconfirmed bids are checked, never automatically resent.',example:'Rehearse a private proxy raise in Auctions.',route:'auctions'},
 {id:'roster',title:'Roster and taxi transactions',summary:'A taxi promotion does not automatically start a player. Owner actions execute directly when authorized and eligible.',example:'Review sample roster and lineup actions in Front Office and Game Day.',route:'front-office'},
 {id:'history',title:'League history and championships',summary:'2010 is the inaugural UPS redraft auction season. Its championship counts in league history, separately from the dynasty era.',example:'The historical championship roll must come from verified records.',route:'league'},
 {id:'privacy',title:'Privacy and commissioner access',summary:'Viewing another franchise requires a reason and an access record. Protected owner data is withheld; real authorization remains unverified.',example:'The commissioner rehearsal shows a filtered summary only.',route:'settings-privacy'}
]);
export const rookieRuleExample=()=>rookieContract('1.04');
export const publicHelpIndex=()=>RULE_TOPICS.map(t=>({label:t.title,href:'#/rules-help?topic='+t.id,kind:'Design guidance'}));
let activeActor=null,entries=[],seq=0;
const issued=new Set();
const pending=[{id:'sample-repair',section:'Transactions and repairs',title:'Unconfirmed sample contract transaction'},{id:'sample-nomination',section:'Rules and compliance',title:'Sample missed nomination'}];
export function startCommissioner(actor){if(!franchiseById(actor))return false;activeActor=actor;return true;}
export function commissionerActive(actor){return activeActor===actor&&!!actor;}
export function stopCommissioner(){activeActor=null;}
export function commissionerItems(actor){return commissionerActive(actor)?pending.filter(p=>!issued.has(actor+':'+p.id)).map(p=>({...p})):[];}
function audit(actor,target,reason,action){
 const entry=Object.freeze({id:++seq,actor,target,reason,action,time:new Date()});
 entries.push(entry);return entry;
}
export function openFranchiseSample(actor,target,reason){
 if(!commissionerActive(actor)||!franchiseById(target)||target===actor||!ACCESS_REASONS.includes(reason))return null;
 const entry=audit(actor,target,reason,'Viewed sample franchise');
 // No private model imported or queried. Return only a deliberately constructed allowlist.
 return Object.freeze({franchise:franchiseById(target),entry,protected:PROTECTED.map(label=>({label,status:'Withheld'}))});
}
export function excuseSample(actor,reason){
 if(!commissionerActive(actor)||reason!=='Sample commissioner review'||issued.has(actor+':sample-nomination'))return null;
 issued.add(actor+':sample-nomination');
 return audit(actor,'0006',reason,'Sample nomination excused · no actual fine changed');
}
export function ownerAccessHistory(id){return entries.filter(e=>e.target===id).map(e=>({...e}));}
export function commissionerHistory(actor){return commissionerActive(actor)?entries.filter(e=>e.actor===actor).map(e=>({...e})):[];}
