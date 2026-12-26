// Earlier seasons on Adjustments & Penalties: what MFL's list had for this team number, and how well each entry is backed up. The rules for that are in data/adjustments_past.js.
import {h} from '../../lib/dom.js';
import {SAVED_ADJUSTMENTS} from '../../data/adjustments_saved.js';
import {STATUS,STATUS_RULE,PAST_KINDS,pastSeasons,pastList} from '../../data/adjustments_past.js';
import {DRAFT_BOOK} from '../../data/draft_book.js';
import {pastTeamName} from '../../data/past_team_names.js';
import {SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {dayLabel} from '../../data/cap_team.js';
import {H,Tag,button,small,table,usd} from './desk.js';
import {signed} from './parts.js';
export const seasonsOnRecord=season=>SAVED_ADJUSTMENTS?.season===season?pastSeasons(SAVED_ADJUSTMENTS):[];
const TONE={V:'is-open',P:'is-soon',U:'is-off'},statusTag=k=>Tag(STATUS[k],TONE[k]);
/** The team of that number that season: a past season belongs to whoever had the team then. */
const teamThen=(season,id)=>pastTeamName({season,franchiseId:id,name:DRAFT_BOOK?.teams?.[season]?'-':''});
export const statusMeanings=()=>h('dl',{class:'fo-facts fo-status'},[['V','MFL posted it, and the league’s own record of that trade or cut has the same amount.'],['P','MFL posted it, but nothing else here has the same amount, or it is one total for several cuts.'],['U','No reason was recorded, or the same line is posted twice.']].map(([k,words])=>h('div',null,h('dt',null,statusTag(k)),h('dd',null,h('span',null,words)))));
const counts=(c,n)=>[['V','P','U'].map(k=>c[k]?h('span',{class:'gd-block'},c[k]+' '+STATUS[k].toLowerCase()):null),n?null:'No entries in MFL’s list'];
/** One earlier season for one team. */
export function PastSeason(d,season){
 const p=pastList(SAVED_ADJUSTMENTS,season,d.me),name=teamThen(season,d.me);if(!p)return [H('Financial adjustments, '+season+' cap'),h('p',{class:'muted'},season+' isn’t on record here. That doesn’t mean there were none.')];
 return [H('Financial adjustments, '+season+' cap',small(p.items.length?usd(p.total):'')),h('p',{class:'muted'},name?'This team was '+name+' in '+season+'.':'The team’s '+season+' name isn’t on record here.'),
  p.items.length?table(season+' cap adjustments',[['Posted','l'],['Type','l'],['Record','l'],'Amount'],[...p.items.map(r=>[r.posted?dayLabel(r.posted):'Not recorded',[r.player?[h('b',null,r.player),h('small',{class:'gd-block'},PAST_KINDS[r.kind])]:PAST_KINDS[r.kind]],statusTag(r.status),signed(r.amount)]),{class:'fo-total',cells:['Total','','',signed(p.total)]}],{stack:true,cls:'fo-top'}):h('p',null,'MFL’s '+season+' list has no amount for this team.'),
  h('p',{class:'muted cap'},'From MFL’s own list. '+(p.items.some(r=>r.kind==='cuts')?'Some seasons’ cuts were posted as one total, so the players can’t be named here. ':'')+'A credit has a minus sign.')];
}
/** Every earlier season in one list, with a way into each. */
export function HistoricalRecords(d,open){
 const list=seasonsOnRecord(d.team.season);
 return [H('Historical records'),h('p',{class:'muted'},STATUS_RULE),
  list.length?table('Earlier seasons on record',[['Season','l'],['Records','l'],'Total',[h('span',{class:'sr-only'},'Open that season'),'l']],list.map(y=>{const p=pastList(SAVED_ADJUSTMENTS,y,d.me);return [String(y),counts(p.count,p.items.length),p.items.length?signed(p.total):'–',button('Open '+y,()=>open(y),{fk:'past:'+y})];}),{stack:true}):h('p',null,'No earlier season is on record here.'),
  h('p',{class:'muted'},'Lineup rulings from earlier seasons aren’t on record here'+(list.length?', and neither are adjustments before '+list.at(-1):'')+'.')];
}
/** One earlier season for every team, under the name each had then. */
export function PastLeague(d,season){
 const rows=SIM_FRANCHISES.map(f=>{const p=pastList(SAVED_ADJUSTMENTS,season,f.id);return {class:f.id===d.me?'is-mine':null,cells:[teamThen(season,f.id)??'Name not on record',counts(p.count,p.items.length),p.items.length?signed(p.total):'–']};});
 return [H('Every team’s '+season+' adjustments'),table('Every team’s '+season+' adjustments',[['Team that season','l'],['Records','l'],'Total'],rows,{stack:true}),H('What each word means'),statusMeanings()];
}
