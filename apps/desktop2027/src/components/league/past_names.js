// Owners and past team names in the site search: each leads to the career of the owner who used it. A name still under review is never matched and never shown.
import {pastSeasons} from './preview.js';
import {hasNames} from './people.js';
import {careers,franchiseOwners,yearsText} from './history_model.js';
import {searchKey,holds} from '../../data/player_index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {sectionHref} from '../kit/kit.js';
import {EN_DASH} from '../../format/index.js';
/** A former name's initials, so its old abbreviation finds it too. */
const lettersOf=name=>searchKey(name).split(' ').map(w=>w[0]).join('');
const span=(a,b)=>a===b?String(a):a+EN_DASH+b;
/** -> [{label, detail, href}], the names that hold every word typed, newest first. Today's own names are left to the Franchises pages. */
export function searchPastNames(text,history=pastSeasons(),most=6){
 const words=String(text).split(/\s+/).map(searchKey).filter(Boolean);if(!words.length||words.join('').length<2)return [];
 return careers(history).flatMap(c=>c.names.filter(n=>n.team&&n.team!==franchiseById(c.owner.now)?.name&&(holds(words,n.team)||words.length===1&&lettersOf(n.team)===words[0])).map(n=>({label:n.team,to:n.to,
  detail:span(n.from,n.to)+' · '+(c.owner.now?'same owner as '+franchiseById(c.owner.now).name+' today':'former owner'),href:sectionHref('league','History')+'/owner-careers/'+c.owner.id}))).sort((a,b)=>b.to-a.to||(a.label<b.label?-1:1)).slice(0,most);
}
/**
 * Owners, today's and earlier ones, by any recorded name: [{title, note, href, exact, starts}]. Only while this copy has names (a signed-in league member); otherwise none, and nothing says so.
 * exact: a whole name of theirs, or a whole word of one, was typed.
 */
export function searchPeople(text,history=pastSeasons()){
 const key=searchKey(text),words=key.split(' ').filter(Boolean);if(key.length<2||!hasNames(history))return [];
 return careers(history).map(c=>{
  const {owner}=c,names=[owner.name,...(owner.search??[])],said=names.map(searchKey);if(!names.some(n=>holds(words,n)))return null;
  const exact=said.includes(key)||words.length===1&&said.some(n=>n.split(' ').includes(key)),run=owner.now?franchiseOwners(history).find(f=>f.id===owner.now)?.runs.at(-1):null,since=run?.owner===owner.id?run.from:history.season;
  return {title:owner.name,exact,whole:said.includes(key),starts:said.some(n=>n.split(' ').some(w=>w.startsWith(words[0]))),to:c.to,now:Boolean(owner.now),
   note:owner.now?'Owner of '+franchiseById(owner.now).name+' since '+since:(owner.joint?'Joint owners, ':'Former owner, ')+yearsText(c.rows.map(r=>r.season))+' · '+c.names.map(n=>n.label).filter((n,i,a)=>a.indexOf(n)===i).join(', '),
   href:sectionHref('league','History')+(owner.joint?'/season-archive/'+c.to:'/owner-careers/'+owner.id)};
 }).filter(Boolean).sort((a,b)=>b.whole-a.whole||b.exact-a.exact||b.starts-a.starts||b.now-a.now||b.to-a.to||(a.title<b.title?-1:1));
}
