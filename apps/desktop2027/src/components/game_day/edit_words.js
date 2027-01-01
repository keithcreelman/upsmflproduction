// The words every lineup window shares: a spot's name, a list of names, when the next one locks, and whether a change's worth is known.
import {SPOTS,kickoffText} from './week_model.js';
import {dateTimeLabel} from '../../format/index.js';
import {announce,releaseAnnouncement} from '../../core/announcer.js';
export const say=text=>{releaseAnnouncement('gd-draft');announce('gd-draft',text);};
export const spotName=key=>SPOTS.find(s=>s.key===key)?.slot??'';
/** The earliest kickoff among these players that hasn't passed. */
export const lockAt=(edit,ids)=>{const t=ids.map(id=>edit.line(id)).filter(p=>p?.kickoff&&edit.lock(p.id).state==='open').map(p=>p.kickoff);return t.length?Math.min(...t):null;};
export const nextLock=edit=>lockAt(edit,edit.ids);
/** A kickoff in words. In a later week it carries its date, so it can't be taken for this Sunday. */
export const kickText=(edit,at)=>edit.later?dateTimeLabel(at):kickoffText(at);
export const nameOf=(edit,id)=>edit.line(id)?.name??edit.ctx.players.find(p=>p.id===id)?.name??'MFL player '+id;
export const names=(edit,ids)=>ids.map(id=>nameOf(edit,id)).join(', ');
/** The first few names, and how many more: the review has them all. */
export const few=(edit,ids)=>ids.length>6?names(edit,ids.slice(0,4))+' and '+(ids.length-4)+' more':names(edit,ids);
/** A change brings in or takes out someone without a projection or a live score, so what it adds isn't known. */
export const unsureOf=(ids,...finishes)=>{const seen=new Set(finishes.flatMap(f=>f?[...f.unprojected,...f.unknown]:[]));return ids.some(x=>seen.has(x));};
export const vague=edit=>unsureOf([...edit.change.start,...edit.change.sit],edit.before,edit.finish);
