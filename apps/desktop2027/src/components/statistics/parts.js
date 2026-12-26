// Small pieces the Statistics views share: the season choice, a figure with its rank, a player in any season, and the line that names the source.
import {h} from '../../lib/dom.js';
import {StatePanel} from '../state/state.js';
import {snapshotDateLabel} from '../../format/index.js';
import {PlayerButton} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {toggles} from '../player/browse.js';
import {bookSeasons} from '../../data/statistics_model.js';
export const FULL_POSITIONS=Object.freeze(['QB','RB','WR','TE','PK','PN','DL','LB','DB']);
export const POSITION_NAMES=Object.freeze({QB:'quarterbacks',RB:'running backs',WR:'receivers',TE:'tight ends',PK:'kickers',PN:'punters',DL:'defensive linemen',LB:'linebackers',DB:'defensive backs'});
export const none=(text='None')=>h('span',{class:'muted'},text);
export const note=(...text)=>h('p',{class:'muted cap'},...text);
/** 24.3 with #5 under it. The rank is read as "ranked 5th" would be: a word, not only a sign. */
export const ranked=(text,r)=>text===null?none('–'):h('span',{class:'st-fig'},h('span',null,text),r?h('small',null,h('span',{class:'sr-only'},'rank '),'#'+r.rank):null);
export const pick=(id,label,options,value,change)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>change(e.target.value)}},options.map(([v,t])=>h('option',{value:v,selected:String(v)===String(value)},t))));
export const seasonPick=(book,value,change,{id='stats-season',seasons=bookSeasons(book)}={})=>pick(id,'Season',seasons.map(y=>[y,y===book.season?y+' (this season)':String(y)]),value,v=>change(Number(v)));
export const positionPick=(value,change,{all=false,label='Position'}={})=>toggles(label,[...(all?[['all','All']]:[]),...FULL_POSITIONS.map(p=>[p,p])],value,change).node;
const day=at=>snapshotDateLabel(at.slice(0,10));
/** One line naming where the football figures come from and how far they go. */
export const boxSource=book=>'Data: nflverse (CC BY 4.0). NFL box scores through Week '+book.seasons[book.season].through+', copied '+day(book.read.box)+'.';
export const archiveSource=book=>'Seasons before '+book.season+' are the league’s saved MFL scores, copied '+day(book.read.archive)+'.';
export const draftSource=book=>'Average draft position from MFL, copied '+day(book.read.adp)+'.';
/** A player as a link to his page, or plain text when he isn't in the league's list today. */
export function playerIn(snapshot,index){
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot});
 return r=>{const p=index.byId.get(r.id);return p?PlayerButton({...p,team:r.team??(r.season&&r.season!==index.season?null:p.team),noTeam:r.season&&r.season!==index.season?false:p.noTeam,bye:null,pos:r.pos??p.pos,injury:null},open,{pos:true}):h('span',{class:'player-name'},h('b',null,r.name??'MFL player '+r.id),h('span',{class:'player-sub'},r.pos));};
}
export const notHere=what=>[StatePanel({kind:'unavailable',title:what+' aren’t available here',body:'The data behind them hasn’t been loaded.'})];
