// One player's contracts, season by season and deal by deal, from the kept book (contract_history_book.js) joined to what the league's record says now.
// The kind of contract (auction, extension, tag) and how its money is spread (front- or back-loaded) are two facts here, never one. What the records don't
// show is null and said to be missing. Pure.
import {CONTRACT_HISTORY} from './contract_history_interim_book.js';
import {contractType} from '../../src/format/format.js';
export const TYPES=Object.freeze({a:'Auction',e:'Extension',m:'MYM',t:'Tag',r:'Rookie',w:'WW',o:null});
const LOADS={F:'Front-loaded',B:'Back-loaded'},id4=t=>t==='00'?null:'00'+t,K=v=>Number(v)*1000;
/** 'yymmdd' -> {season, date: 'yyyy-mm-dd' or null when only the season is known}. January and February finish the season before. */
const when=t=>({season:2000+Number(t.slice(0,2))-(/^(01|02)/.test(t.slice(2))?1:0),date:t.slice(2)==='0000'?null:'20'+t.slice(0,2)+'-'+t.slice(2,4)+'-'+t.slice(4)});
const refuse=t=>{throw new Error('contract history: '+t);};
/** One season: mode 'k' the contract he had on that team, 'b' the contract of a team that picked him up during the season, 'c' released during the season (MFL then holds only a placeholder), 'n' on no team in Week 1. */
function season(t){
 let m=/^(\d\d)n$/.exec(t);if(m)return {season:2000+Number(m[1]),mode:'none'};
 m=/^(\d\d)c(\d\d)([aemtrwo])(\d{6})$/.exec(t);if(m)return {season:2000+Number(m[1]),mode:'released',franchiseId:id4(m[2]),type:TYPES[m[3]],load:null,salary:null,through:null,released:when(m[4]).date};
 m=/^(\d\d)([kb])(\d\d)([aemtrwo])([FB-])([lfmn])(\d+)\.(\d)$/.exec(t);if(!m)refuse(t);
 const y=2000+Number(m[1]);return {season:y,mode:m[2]==='b'?'joined':'kept',franchiseId:id4(m[3]),type:TYPES[m[4]],load:LOADS[m[5]]??null,basis:m[6],salary:K(m[7]),years:Number(m[8]),through:y+Number(m[8])-1};
}
const STARTS={a:'auction',p:'expiredRookie',q:'springAuction',s:'springBids',w:'waiver',d:'draft',t:'tag'},CHANGES={e:'extension',m:'mym',r:'restructure',y:'length'};
/** One deal: how it began, then every change to it on record, oldest first. began null: the records don't show how it started. */
function deal(t){
 const [head,...rest]=t.split('/'),m=/^(\d\d)(\d\d)(?:\?|([apqswdt])(\d{6})(\d\d)(\d*))(?:!(\d{6}))?$/.exec(head);if(!m)refuse(t);
 return {from:2000+Number(m[1]),to:2000+Number(m[2]),began:m[3]?{kind:STARTS[m[3]],...when(m[4]),franchiseId:id4(m[5]),amount:m[6]?K(m[6]):null}:null,released:m[7]?when(m[7]).date:null,
  changes:rest.map(c=>{const x=/^([emry])(\+?)(\d{6})(\d\d)([lfmru])([-\d])([\d.]*)$/.exec(c);if(!x)refuse(c);return {kind:CHANGES[x[1]],restructured:x[2]==='+',...when(x[3]),franchiseId:id4(x[4]),basis:x[5],years:x[6]==='-'?null:Number(x[6]),salaries:x[7]?x[7].split('.').map(K):[]};})};
}
let lines=null;
const lineOf=(id,book)=>{if(book!==CONTRACT_HISTORY)return book.text.split('\n').find(l=>l.startsWith(id+'|'))??null;lines??=new Map(book.text.split('\n').map(l=>[l.slice(0,l.indexOf('|')),l]));return lines.get(id)??null;};
/** {seasons, deals} for one player, both newest first, or null when the book has nothing about him. */
export function keptHistory(playerId,book=CONTRACT_HISTORY){
 const line=lineOf(String(playerId).replace(/^0+/,''),book);if(!line)return null;const [,s,d]=line.split('|');
 return {seasons:s.split(',').map(season).reverse(),deals:d?d.split(';').map(deal).reverse():[]};
}
/** What MFL's own word for a contract says: its type, or null when the word is only how the money is spread, or "Veteran", which covers several types. */
export function spokenType(status){const t=contractType(status);return {type:t.recognized&&t.label!=='Restructure'?t.label:null,load:t.modifiers.find(m=>/loaded/.test(m))??null,word:/^(veteran|standard)\b/i.test(status??'')?'Veteran':null};}
/** Does the league's record for that season still read as it did when the book was checked? If not, the record on screen is the league's own. */
/** MFL's 2011 and 2012 records had already moved on to the next year, so what they say about years left isn't what was played. */
const ROLLED=2012;
const same=(k,r)=>k.mode==='none'?!r.salary:k.mode==='released'?r.salary===1000&&r.through===k.season:(r.salary===k.salary&&r.through===k.through)||!r.salary;
/**
 * The seasons to show, newest first. live: contractsFrom()'s seasons, or null while they aren't here. A season the book checked is shown from the book; one it
 * doesn't have, or that the league has changed since, is shown as the league records it. Seasons in a row on no team are one line.
 */
export function historyRows(playerId,live=null,book=CONTRACT_HISTORY){
 const kept=keptHistory(playerId,book),by=new Map((live??[]).map(r=>[r.season,r])),out=[];
 for(const k of kept?.seasons??[]){const r=by.get(k.season);if(r&&!same(k,r))continue;by.delete(k.season);out.push({...k,team:r?.team??null});}
 for(const r of by.values()){const s=spokenType(r.status),changed=Boolean(kept?.seasons.some(k=>k.season===r.season));
  out.push(!r.status&&!r.salary?{season:r.season,mode:'none'}:{season:r.season,mode:'league',franchiseId:null,team:r.team,type:s.type,load:s.load,word:s.word,salary:r.salary,through:r.season<=ROLLED?null:r.through,rolled:r.season<=ROLLED,changed});}
 out.sort((a,b)=>b.season-a.season);const rows=[];
 for(const r of out){const last=rows.at(-1);if(r.mode==='none'&&last?.mode==='none'&&last.first===r.season+1)last.first=r.season;else rows.push(r.mode==='none'?{...r,first:r.season}:r);}
 while(rows.at(-1)?.mode==='none')rows.pop();
 return {rows,deals:(kept?.deals??[])};
}
