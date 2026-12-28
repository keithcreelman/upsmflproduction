// Tags: choose, then lock. Who can be tagged on each side, what a tag would cost and do to the cap, a private choice for each side, and the lock with sending off.
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {DataTable} from '../table/table.js';
import {calendarDay,canTag,dayLabel,openingWords,openingNote,EACH_KIND} from '../../data/cap_team.js';
import {tagBoard,tagPriceList,tagBasis} from '../../data/tag_plan.js';
import {TAG_BANDS} from '../../data/tag_prices.js';
import {kindOpen,notOpenYet} from '../../data/cap_season.js';
import {moneyExact} from '../../format/index.js';
import {money,Name,block,facts} from './parts.js';
import {canStart,startAction,actionNote} from '../kit/act.js';
import {RoomTable,planOf,plansFor} from './deals.js';
import {Choice,H,Tag,say,small,table} from './desk.js';
import {keepPlace} from '../../lib/keep_place.js';
import {store} from '../../core/store.js';
import {viewParts,keepView,sectionHref} from '../kit/kit.js';
import {tagChoices} from '../../data/tag_choice.js';
import {tagsOfPlayer} from '../../data/tag_history.js';
import {expiringRookie} from '../../data/tag_tracker.js';
import {tagStatus} from '../../data/tag_status.js';
import {ActionTag} from './action_tag.js';
import {ownOr,your} from '../kit/own.js';
import {notMine} from './plan_panel.js';
import {TagTracker} from './tag_tracker_view.js';
import {ANY_HELD,tagHold} from '../../data/tag_holds.js';
// Prices put tied players in name order, so one tied across a price line can be priced a line lower: that is said.
const unranked=r=>['PK','PN'].includes(r.pos);
export const tiedBelow=({tag})=>tag.tied&&tag.band>0&&TAG_BANDS[tag.group][tag.band].from===tag.rank?'He is tied on points with '+tag.group+' '+(tag.rank-1)+', which has the higher price. Ties go in name order.':null;
const toAsk=l=>l.filter(tagHold).length;
const eligibleWords=l=>{const ask=toAsk(l);return (l.length-ask)+' eligible'+(ask?', '+ask+' awaiting review':'');};
const priceOf=t=>t.price===null?h('span',null,'No estimate.'):h('strong',null,'Estimate ',t.atLeast?'at least ':'',money(t.price));
// The rank that sets his price. It counts other weeks than the regular-season rank beside his name on the roster, so the weeks are always said.
const rankWords=r=>expiringRookie(r)?r.rank?r.pos+' '+r.rank.rank+' in points, regular season.':'':unranked(r)?'Points rank isn’t used for kickers and punters.':r.tag.rank?r.tag.group+' '+r.tag.rank+' in points'+(r.tag.through?', Weeks 1 to '+r.tag.through:'')+'.':'No points rank.';
const reasons=r=>[r.tag.why,tiedBelow(r),...(r.tag.notes??[]),tagHold(r)?'Awaiting review: '+tagHold(r):null].filter(Boolean).join(' ');
/** Tags: this owner's own choices, or the tracker every owner sees. */
export function TagsView(d,{selected,onSelect}){
 const out=h('div'),draw=()=>{const on=viewParts()[1]==='league'?'league':'mine',go=v=>{keepView('front-office','Contract Actions','tags',v==='league'?'league':null);draw();out.querySelector('[data-fk="Whose tags:'+v+'"]')?.focus();};
  keepPlace(out,null,()=>out.replaceChildren(...[h('div',{class:'fo-row fo-planbar'},Choice('Whose tags',[['mine',ownOr(d.me,'Mine','This team')],['league','League tags']],on,go)),...(on==='league'?TagTracker(d,draw):Mine(d,{selected,onSelect,draw}))].flat(4).filter(Boolean)));};
 draw();return [out];
}
function Mine(d,{selected,onSelect,draw}){
 const {snapshot,team}=d,{season,ahead}=team.off,cycle=team.season+1,board=tagBoard(snapshot,cycle),by=calendarDay(snapshot,cycle,'tagDeadline'),open=kindOpen(team.off,'tag');
 // Once MFL opens the season, last season's ending contracts are over and MFL lists no terms for them.
 if(!ahead)return [block('Tags for '+season,h('p',{class:'muted'},'MFL no longer lists the contracts that ended, so tag prices can’t be shown here yet.'))];
 const list=team.rows.filter(canTag),unsided=team.rows.filter(r=>r.actions.some(a=>a.key==='tag')&&!r.tag?.side),tagged=team.rows.filter(r=>r.tagLimit&&r.finalYear),kept=tagChoices(store,team.franchiseId,cycle);
 const {chosen,dropped}=kept.settle(list,team.rows.filter(r=>r.tagLimit?.state==='check')),order=(a,b)=>(b.tag.price??-1)-(a.tag.price??-1)||a.name.localeCompare(b.name),sided=side=>list.filter(r=>r.tag.side===side).sort(order),all=[...sided('offense'),...sided('defense')];
 const passed=by&&team.today>by.start,view=d.view.tag??={id:null},asked=viewParts()[1],row=all.find(r=>r.id===asked)??all.find(r=>r.id===(view.id??selected))??Object.values(chosen)[0]??all[0]??null;
 const see=id=>{view.id=id;onSelect(id);keepView('front-office','Contract Actions','tags',id);draw();document.querySelector('.fo-tag-panel h3')?.focus();};
 const planned=notMine(d)?new Set():new Set(d.book.plan.moves.filter(m=>m.k==='tag').map(m=>m.id)),status=tagStatus(team,{planned:[...planned],chosen});
 // A link to his panel, not a button: on this page a button that says Review starts something that can be sent.
 const entry=r=>{const c=chosen[r.tag.side]===r,b=h('a',{class:'fo-look',href:'#/front-office/contract-actions/tags/'+r.id,'data-pick':r.id,'aria-label':'Review '+r.name,'aria-current':r===row?'true':null,on:{click:e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();see(r.id);}}},'Review →');
  return h('li',{class:r===row?'is-on':null},h('div',{class:'fo-entry'},h('span',null,Name(r,{pos:true}),c?[' ',Tag('Chosen, not locked','is-soon')]:null,planned.has(r.id)?[' ',Tag('In your Cap Plan','is-plan')]:null),h('span',{class:'muted'},priceOf(r.tag),' ',rankWords(r),' ',reasons(r))),expiringRookie(r)?h('span',{class:'fo-tag-go'},h('a',{class:'fo-look',href:sectionHref('front-office','Contract Actions')+'/extend','aria-label':'Extend '+r.name},'Extend →'),b):b);};
 const mine=h('div',null,H(cycle+' tags'),h('p',null,'Optional. A team may tag one player on each side, so using a tag on one player rules it out for everyone else on that side. ',h('b',null,status.confirmed===0?'None is final: '+cycle+' tags aren’t open yet.':'Which ones are final isn’t known here.')),Allowed(d,status),
  dropped.length?h('p',{class:'fo-warn'},ownOr(d.me,'Your','A')+' choice of '+dropped.map(id=>d.nameOf(id)).join(' and ')+' was taken out: he can’t be tagged by this team any more.'):null,
  status.sides.map(s=>s.can.length||s.review.length?h('section',{class:'fo-tag-side','aria-label':s.label+', '+cycle+' tag'},h('h4',null,s.label,' ',h('span',{class:'act-row'},ActionTag('tag',open===true?'open':'can',eligibleWords(sided(s.key))),small('one tag'))),h('ul',{class:'fo-list fo-taglist'},sided(s.key).map(entry))):null),
  tagged.length||unsided.length?h('section',{class:'fo-tag-side','aria-label':'Can’t be tagged'},h('h4',null,'Can’t be tagged'),h('ul',{class:'fo-list fo-taglist'},tagged.map(r=>h('li',null,h('div',{class:'fo-entry'},h('span',null,Name(r,{pos:true}),r.tagLimit.tagged?[' ',ActionTag('tag','done','Tagged for '+team.season)]:null),h('span',{class:'muted'},r.tagLimit.tagged?'Tagged for '+team.season+', so he goes to the auction.':r.tagLimit.why)))),
   unsided.length?h('li',null,h('span',{class:'muted'},'MFL lists no position for '+unsided.map(r=>r.name).join(', ')+', so no tag price.')):null)):null,
  !all.length?h('p',{class:'muted'},your(d.me,'None of your expiring contracts can be tagged.')):null,
  H('Dates'),facts([['The '+season+' offseason opens',openingWords(team.off),open===true?'Tags are open now.':EACH_KIND],['Choose by',by?dayLabel(by.start):'Not set',by?'From the league calendar. A tag that is locked is final; one still open at the deadline is locked then, with the same checks.':null]]),
  h('p',{class:'muted'},'Locking open choices at the deadline is the league’s job, and it isn’t built yet. Until it is, a choice here stays a note to yourself.'));
 return [h('div',{class:'fo-split is-even fo-tags'},mine,h('div',null,row?Panel(d,{row,chosen,kept,cycle,season,open,passed,draw}):null,
   h('details',{class:'fo-how'},h('summary',null,'Estimated price by position'),DataTable({caption:'Estimated '+cycle+' tag prices by points rank',rows:tagPriceList(board).flatMap(g=>g.rows.map((r,i)=>({...r,group:i?'':g.group==='PK'?'PK/PN':g.group}))),columns:[{key:'group',label:'Position',id0:true,render:r=>r.group||h('span',{class:'sr-only'},'Same position')},{key:'words',label:'Points rank'},{key:'price',label:'Estimate',num:true,render:r=>r.price===null?'His average plus '+moneyExact(1000):money(r.price)}]}),
    h('p',{class:'muted cap'},'A tag costs this price or 110% of his average annual value at the '+(cycle-1)+' contract deadline, whichever is higher.')),h('p',{class:'muted cap'},tagBasis(board))))];
}
/** One player: what a tag would do, then choose him or lock him. */
function Panel(d,{row,chosen,kept,cycle,season,open,passed,draw}){
 const {team}=d,{side,price,atLeast}=row.tag,now=chosen[side]??null,on=now===row,others=team.rows.filter(r=>r!==row&&canTag(r)&&r.tag.side===side),other=chosen[side==='offense'?'defense':'offense']??null,moves=[row,other].filter(Boolean).map(r=>({id:r.id,kind:'tag'})),past=tagsOfPlayer(row.id);
 const button=(label,o)=>{const b=Button({label,...o});b.dataset.fk='tag-'+label;return b;},choose=()=>{const was=on?null:kept.choose(side,row.id);if(on)kept.clear(side);draw();say(on?row.name+' is no longer chosen.':row.name+' is chosen, not locked.'+(was?' He replaces '+d.nameOf(was)+'.':'')+(kept.kept?'':' It won’t be kept after this visit.'));document.querySelector('[data-fk="tag-choose"]')?.focus();};
 const pick=button(on?'Take back your choice':'Choose',{disabled:passed||price===null||notMine(d),describedBy:'fo-tag-note',onClick:choose});pick.dataset.fk='tag-choose';
 return h('section',{class:'fo-tag-panel','aria-label':'Tag '+row.name},h('h3',{class:'fo-h',tabindex:'-1'},h('span',null,ActionTag('tag',tagHold(row)?'ask':open===true?'open':'can'),' '+row.name),on?Tag('Chosen, not locked','is-soon'):null),
  facts([['Official tag salary','Not set yet',price===null?reasons(row):[atLeast?'This site’s estimate is at least ':'This site’s estimate is ',h('strong',null,moneyExact(price)),'. ',reasons(row)]],['Contract after','One more year, '+cycle+', at the tag salary','Added to the contract he has. It isn’t a separate one.'],['Uses',your(d.me,'Your')+' only '+cycle+' tag for '+(side==='offense'?'offense':'defense, kickers and punters')],['After it is locked','Final. He can be traded. He can’t be extended or given an MYM, and he goes to the next auction.'],
   others.length?[others.length===1?others[0].name:'The '+others.length+' others on this side',others.length===1?'If you lock '+row.name+', he can’t be tagged.':'If you lock '+row.name+', none of them can be tagged.']:null,past.length?['Tagged before',past.map(t=>t.season+': '+moneyExact(t.salary)).join(', ')]:null]),
  price===null?null:RoomTable(planOf(team,moves),your(d.me,'Your')+' cap with '+[row,other].filter(Boolean).map(r=>r.name).join(' and ')+' tagged'),price===null?null:h('p',{class:'muted cap'},'Tag prices are estimates until the league sets them for '+cycle+', so these totals are too.'),price!==null&&other?h('p',{class:'muted cap'},'With your other choice, '+other.name+', counted too.'):null,
  h('div',{class:'fo-tag-steps'},h('div',null,h('b',null,'Choose'),h('p',null,'A private choice you can change until the deadline. Nothing goes to MFL, and no other owner can see it. For now it is kept only on this device.')),h('div',null,h('b',null,'Lock now'),h('p',null,'Puts the tag on MFL, checks that it is there, and makes it final. Locked tags are seen by the whole league.'))),
  h('div',{class:'fo-tools-end'},button('Add to Cap Plan',{disabled:price===null,onClick:()=>say(plansFor(team).put({id:row.id,kind:'tag'}))}),pick,button('Lock now',{variant:'pri',disabled:open!==true||passed||price===null||!canStart(team.franchiseId),describedBy:'fo-tag-note',onClick:e=>startAction({id:'tag',args:{playerId:row.id,season},estimate:tagLines(row,season),opener:e.currentTarget})})),
  h('p',{class:'muted cap',id:'fo-tag-note'},passed?'The tag deadline has passed.':notMine(d)?'Only the owner of this team can choose or lock its tags.':open===true?[actionNote(team.franchiseId),notOpenYet(season)].filter(Boolean).join(' '):'You can choose and plan now. '+openingNote(team.off)));
}
/** What there is to use and what has been done with it: can be tagged, tags allowed, planned here, and final. Four different things, never one number. */
function Allowed(d,status){
 const names=rows=>rows.length?rows.map(r=>r.name).join(', '):'None',own=!notMine(d);
 return table(status.season+' tags: who can be tagged, how many are allowed, and what is planned',[['Side','l'],'Can be tagged',...(ANY_HELD?['Awaiting review']:[]),'Tags allowed',...(own?[['Your choice, not locked','l'],['In your Cap Plan','l']]:[]),['Final','l']],
  status.sides.map(s=>[[h('strong',null,s.label),h('small',{class:'gd-block'},s.covers)],String(s.can.length),...(ANY_HELD?[s.review.length?[String(s.review.length),small(' '+names(s.review))]:'0']:[]),String(s.allowed),...(own?[s.chosen?s.chosen.name:'None',names(s.planned)]:[]),status.confirmed===0?'None':'Not known here']).concat([[h('strong',null,'Both sides'),String(status.total),...(ANY_HELD?[String(status.review)]:[]),'2',...(own?['','']:[]),status.confirmed===0?'None':'Not known here']]),{stack:true,cls:'fo-allowed'});
}
export const tagLines=(r,season)=>({title:'Tag '+r.name,confirm:'Tag him',source:'This price is an estimate.',lines:[season+': '+(r.tag.atLeast?'at least ':'')+(r.tag.price===null?'price not known':moneyExact(r.tag.price)),r.tag.why,...(r.tag.notes??[]),'Adds one year, '+season+', to the contract he has.','Uses your '+r.tag.side+' tag for '+season+'.','It is final once it is locked. He can be traded.','He can’t be extended after this. He goes to the next auction.']});
