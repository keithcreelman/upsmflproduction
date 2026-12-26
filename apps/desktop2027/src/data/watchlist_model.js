// The watchlist's own rules: tags, notes, order, what changed since a player was added, and the file an owner can save and bring back.
// Pure data, no page code and no storage. The list only records facts and the owner's own words: it never adds, drops, bids or advises.
import {parseCsv,csvText,isFormula} from './table_file.js';

export const TAGS=Object.freeze([['fa','FA Auction'],['era','ERA'],['draft','Rookie Draft'],['trade','Trade target'],['waivers','Waivers'],['monitor','Monitor']]);
export const FORMAT='ups-watchlist',VERSION=1,FILE='ups-watchlist-v1',NOTE_MOST=500,TAG_MOST=24,OWN_TAGS_MOST=12,PLAYERS_MOST=500;
const NAMES=new Map(TAGS),isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v),day=v=>/^\d{4}-\d\d-\d\d$/.test(v??'')?v:null;
export const tagName=t=>NAMES.get(t)??t;
const cleanTag=t=>typeof t==='string'?t.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim():'';
/** A tag as it is kept: a standard one by its key, an owner's own by its words. null when it can't be one. */
export function readTag(t){const s=cleanTag(t);if(!s||[...s].length>TAG_MOST)return null;return TAGS.find(([k,n])=>k===s||n.toLowerCase()===s.toLowerCase())?.[0]??s;}
/** A note with ordinary characters only, or null when it is too long. */
export function readNote(v){const s=typeof v==='string'?v.replace(/\r\n?/g,'\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g,' ').trim():'';return [...s].length>NOTE_MOST?null:s;}
const readTags=v=>[...new Set((Array.isArray(v)?v:[]).map(readTag).filter(Boolean))];

// ---------- what is known about a player on one day ----------
const FACTS=['name','season','team','noTeam','franchiseId','rosterStatus','endSeason'];
export const factsOf=(p,season)=>p?{name:p.name??null,season,team:p.team??null,noTeam:p.noTeam===true,franchiseId:p.franchiseId??null,rosterStatus:p.rosterStatus??null,endSeason:p.contract?.endSeason??null}:null;
const readFacts=v=>isObject(v)?Object.fromEntries(FACTS.map(k=>[k,['string','number','boolean'].includes(typeof v[k])?v[k]:null])):null;
const PLACE={ROSTER:'Back on the active roster',INJURED_RESERVE:'Moved to IR',TAXI_SQUAD:'Moved to the taxi squad'};
/** What is different now, each in a few words. Something not known on either day is never called a change. teamName(id): the UPS team's name today. */
export function changesOf(then,now,teamName){
 if(!then||!now)return [];const out=[],at=(v,s)=>v+(then.season!==now.season?' ('+s+')':'');
 const nfl=f=>f.team??(f.noTeam?'no NFL team':null),a=nfl(then),b=nfl(now);
 if(a&&b&&a!==b)out.push('NFL team changed: '+at(a,then.season)+' → '+at(b,now.season));
 if(then.franchiseId!==now.franchiseId)out.push(!now.franchiseId?'Left '+teamName(then.franchiseId)+'; now a free agent':!then.franchiseId?'Joined '+teamName(now.franchiseId):'Moved from '+teamName(then.franchiseId)+' to '+teamName(now.franchiseId));
 else if(now.franchiseId&&then.rosterStatus&&now.rosterStatus&&then.rosterStatus!==now.rosterStatus)out.push((PLACE[now.rosterStatus]??'Roster place changed')+' (MFL)');
 if(now.franchiseId&&then.endSeason&&now.endSeason&&then.endSeason!==now.endSeason)out.push('Contract now through '+now.endSeason+' (was '+then.endSeason+')');
 return out;
}

// ---------- the private part of the list ----------
/** {own: the owner's own tags, players: {id: {tags, note, added, edited, since, then}}} out of storage. Anything that isn't right is left out, never guessed. */
export function readDetails(v){
 const own=readTags(v?.own).filter(t=>!NAMES.has(t)).slice(0,OWN_TAGS_MOST),players={};
 if(isObject(v?.players))for(const [id,d] of Object.entries(v.players))if(/^\d{1,7}$/.test(id)&&isObject(d))players[id]={tags:readTags(d.tags).filter(t=>NAMES.has(t)||own.includes(t)),note:readNote(d.note)??'',added:day(d.added),edited:day(d.edited),since:day(d.since),then:readFacts(d.then)};
 return {own,players};
}
/** A player's row when nothing is kept about him: starred before notes existed, or on another device. */
export const noDetail=Object.freeze({tags:Object.freeze([]),note:'',added:null,edited:null,since:null,then:null});
/** The list with one player put at another place, counted from 1. */
export function moveTo(ids,id,place){const from=ids.indexOf(id);if(from<0)return ids;const rest=ids.filter(x=>x!==id);rest.splice(Math.max(0,Math.min(rest.length,Math.round(place)-1)),0,id);return rest;}
export const tagCounts=(ids,details)=>new Map([...TAGS.map(t=>t[0]),...details.own].map(t=>[t,ids.filter(id=>details.players[id]?.tags.includes(t)).length]));

// ---------- the file ----------
const rowOf=(id,i,d)=>({id,priority:i+1,name:d?.then?.name??null,tags:(d?.tags??[]).map(tagName),note:d?.note??'',added:d?.added??null,edited:d?.edited??null});
/** Everything about the list as one file. nameOf(id): his name today. No sign-in, team or league detail goes in it. */
export function toJson(ids,details,nameOf,on){
 return JSON.stringify({format:FORMAT,version:VERSION,saved:on,players:ids.map((id,i)=>({...rowOf(id,i,details.players[id]),name:nameOf(id)??details.players[id]?.then?.name??null}))},null,1)+'\n';
}
const HEAD=['Priority','MFL player ID','Player','Tags','Note','Added','Edited'];
export const toCsv=(ids,details,nameOf)=>csvText([HEAD,...ids.map((id,i)=>{const r=rowOf(id,i,details.players[id]);return [r.priority,id,nameOf(id)??r.name??'',r.tags.join('; '),r.note,r.added??'',r.edited??''];})]);
/**
 * A chosen file, read but not used: {ok, version, records: [{row, id, name, tags, note, added, edited, neutral, problem}]} or {ok: false, why}.
 * neutral: text a spreadsheet could run as a formula, kept as plain text. known(id): whether MFL's player list has him.
 */
export function readFile(text,known){
 const bad=why=>({ok:false,why});let raw,version=VERSION;
 if(typeof text!=='string'||!text.trim())return bad('The file is empty.');
 if(/^\s*\ufeff?\s*\{/.test(text)){
  let v;try{v=JSON.parse(text.replace(/^\ufeff/,''));}catch{return bad('The file is damaged and can’t be read.');}
  if(v?.format!==FORMAT||!Array.isArray(v.players))return bad('This isn’t a UPS watchlist file.');
  if(v.version!==VERSION)return bad('The file is format version '+(Number.isInteger(v.version)?v.version:'unknown')+'. This site reads version '+VERSION+'.');
  raw=v.players.map(x=>isObject(x)?x:{});
 }else{
  const rows=parseCsv(text);if(!rows)return bad('The file is damaged and can’t be read.');
  const head=(rows[0]??[]).map(x=>x.trim().toLowerCase()),col=name=>head.indexOf(name.toLowerCase());if(col('MFL player ID')<0)return bad('This isn’t a UPS watchlist file: it has no “MFL player ID” column.');
  const get=(r,name)=>col(name)<0?null:r[col(name)]??null;
  raw=rows.slice(1).map(r=>({id:get(r,'MFL player ID'),name:get(r,'Player'),priority:Number(get(r,'Priority'))||null,tags:String(get(r,'Tags')??'').split(';'),note:get(r,'Note'),added:get(r,'Added'),edited:get(r,'Edited')}));
 }
 if(!raw.length)return bad('The file has no players in it.');if(raw.length>PLAYERS_MOST)return bad('The file has '+raw.length+' players. The most a list can hold is '+PLAYERS_MOST+'.');
 const seen=new Set(),own=new Set();
 const records=raw.map((x,i)=>{
  const id=String(x.id??'').trim(),note=readNote(x.note),given=(Array.isArray(x.tags)?x.tags:[]).filter(t=>cleanTag(t)),tags=readTags(given);tags.forEach(t=>{if(!NAMES.has(t))own.add(t);});
  const problem=!/^\d{1,7}$/.test(id)?'no MFL player ID':seen.has(id)?'player ID '+id+' is in the file twice':!known(id)?'player ID '+id+' isn’t in MFL’s player list':note===null?'the note is longer than '+NOTE_MOST+' characters':tags.length<new Set(given.map(cleanTag)).size?'a tag is longer than '+TAG_MOST+' characters':null;
  if(!problem)seen.add(id);
  return {row:i+1,id,name:typeof x.name==='string'?x.name.slice(0,80):null,priority:Number.isInteger(x.priority)&&x.priority>0?x.priority:i+1,tags,note:note??'',added:day(x.added),edited:day(x.edited),neutral:isFormula(note??'')||tags.some(isFormula),problem};
 });
 if(own.size>OWN_TAGS_MOST)return bad('The file has '+own.size+' tags of its own. The most a list can hold is '+OWN_TAGS_MOST+'.');
 return {ok:true,version,records};
}
/** What bringing the file in would do. A conflict is a player whose note here and note in the file are both written and different. */
export function planImport(file,ids,details){
 const good=file.records.filter(r=>!r.problem),conflicts=good.filter(r=>{const mine=ids.includes(r.id)?details.players[r.id]?.note:'';return mine&&r.note&&mine!==r.note;});
 return {good,matched:good.filter(r=>!conflicts.includes(r)),conflicts,invalid:file.records.filter(r=>r.problem),neutral:good.filter(r=>r.neutral)};
}
/**
 * The list after the import: {ids, details}, or {why} when it doesn't fit. mode: 'merge' adds to what is here, 'replace' starts from nothing.
 * choice(id): 'mine', 'theirs' or 'both' for a conflict. on: today. factsFor(id): what is known about him today.
 */
export function applyImport(plan,ids,details,{mode,choice=()=>'mine',on,factsFor}){
 const list=plan.good.slice().sort((a,b)=>a.priority-b.priority||a.row-b.row),start=mode==='replace'?[]:ids,out={own:mode==='replace'?[]:details.own.slice(),players:mode==='replace'?{}:{...details.players}};
 const next=[...start,...list.map(r=>r.id).filter(id=>!start.includes(id))];if(next.length>PLAYERS_MOST)return {why:'Together that is '+next.length+' players. The most a list can hold is '+PLAYERS_MOST+'.'};
 for(const r of list){
  for(const t of r.tags)if(!NAMES.has(t)&&!out.own.includes(t))out.own.push(t);
  const here=start.includes(r.id)?out.players[r.id]??noDetail:null,facts=here?.then??factsFor(r.id);
  if(!here){out.players[r.id]={tags:r.tags,note:r.note,added:r.added??on,edited:r.edited??on,since:on,then:facts};continue;}
  const clash=plan.conflicts.includes(r),pick=clash?choice(r.id):'both',note=!clash?here.note||r.note:pick==='mine'?here.note:pick==='theirs'?r.note:here.note+'\n'+r.note;
  if([...note].length>NOTE_MOST)return {why:'Both notes for '+(r.name??'player '+r.id)+' together are longer than '+NOTE_MOST+' characters. Keep one of them.'};
  const tags=pick==='mine'?here.tags:pick==='theirs'?r.tags:[...new Set([...here.tags,...r.tags])],same=note===here.note&&tags.length===here.tags.length&&tags.every(t=>here.tags.includes(t));
  out.players[r.id]={...here,tags,note,edited:same?here.edited:on,since:here.since??on,then:facts};
 }
 if(out.own.length>OWN_TAGS_MOST)return {why:'Together that is '+out.own.length+' tags of your own. The most a list can hold is '+OWN_TAGS_MOST+'.'};
 return {ids:next,details:out};
}
