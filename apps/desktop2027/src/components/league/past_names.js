// Past team names in the site search: each leads to the career of the owner who used it. A name still under review is never matched and never shown.
import {PAST_SEASONS} from '../../data/past_seasons.js';
import {LEAGUE_HISTORY} from '../../data/league_history.js';
import {careers} from './history_model.js';
import {searchKey,holds} from '../../data/player_index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {sectionHref} from '../kit/kit.js';
import {EN_DASH} from '../../format/index.js';
/** A former name's initials, so its old abbreviation finds it too. */
const lettersOf=name=>searchKey(name).split(' ').map(w=>w[0]).join('');
const span=(a,b)=>a===b?String(a):a+EN_DASH+b;
/** -> [{label, detail, href}], the names that hold every word typed, newest first. Today's own names are left to the Franchises pages. */
export function searchPastNames(text,history=LEAGUE_HISTORY??PAST_SEASONS,most=6){
 const words=String(text).split(/\s+/).map(searchKey).filter(Boolean);if(!words.length||words.join('').length<2)return [];
 return careers(history).flatMap(c=>c.names.filter(n=>n.team&&n.team!==franchiseById(c.owner.now)?.name&&(holds(words,n.team)||words.length===1&&lettersOf(n.team)===words[0])).map(n=>({label:n.team,to:n.to,
  detail:span(n.from,n.to)+' · '+(c.owner.now?'same owner as '+franchiseById(c.owner.now).name+' today':'former owner'),href:sectionHref('league','History')+'/owner-careers/'+c.owner.id}))).sort((a,b)=>b.to-a.to||(a.label<b.label?-1:1)).slice(0,most);
}
