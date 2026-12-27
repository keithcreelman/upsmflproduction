// Tags: choose, then lock. Who can be tagged on each side, what a tag would cost and do to the cap, a private choice for each side, and the lock with sending off.
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {DataTable} from '../table/table.js';
import {calendarDay,dayLabel,openingWords,openingNote,EACH_KIND} from '../../data/cap_team.js';
import {tagBoard,tagPriceList,tagBasis} from '../../data/tag_plan.js';
import {TAG_BANDS} from '../../data/tag_prices.js';
import {kindOpen,notOpenYet} from '../../data/cap_season.js';
import {moneyExact} from '../../format/index.js';
import {money,Name,Chip,block,facts} from './parts.js';
import {canStart,startAction,actionNote} from '../kit/act.js';
import {RoomTable,planOf,plansFor} from './deals.js';
import {Choice,H,Tag,say} from './desk.js';
import {keepPlace} from '../../lib/keep_place.js';
import {store} from '../../core/store.js';
import {viewParts,keepView} from '../kit/kit.js';
import {tagChoices} from '../../data/tag_choice.js';
import {tagsOfPlayer} from '../../data/tag_history.js';
import {unsettled,UNSETTLED} from '../../data/tag_tracker.js';
import {notMine} from './plan_panel.js';
import {TagTracker} from './tag_tracker_view.js';
const SIDE_WORDS={offense:'Offense',defense:'Defense'},HAS={offense:'QB, RB, WR and TE',defense:'DL, LB, DB, PK and PN'};
// The rank every page shows. Prices put tied players in name order, so one tied across a price line can be priced a line lower: that is said.
const unranked=r=>['PK','PN'].includes(r.pos);
export const tiedBelow=({tag,rank})=>rank&&tag.rank>rank.rank&&tag.band!=null&&TAG_BANDS[tag.group][tag.band].from>rank.rank?'He is tied on points. The estimate counts him as '+tag.group+' '+tag.rank+'.':null;
const priceOf=t=>t.price===null?h('span',{class:'muted'},'No estimate'):h('strong',null,'Estimate ',t.atLeast?'at least ':'',money(t.price));
const rankWords=r=>unranked(r)?'Points rank isn’t used for him.':r.rank?r.pos+' '+r.rank.rank+' in points.':'No points rank.';
const reasons=r=>unsettled(r)?UNSETTLED:[r.tag.why,tiedBelow(r),...(r.tag.notes??[]),r.kind==='Extension'&&r.joined?.kind==='trade'?'If his last team extended him, he can’t be tagged.':null].filter(Boolean).join(' ');
const SEGS=[['mine','Mine'],['league','League tags']];
/** Tags: this owner's own choices, or the tracker every owner sees. */
export function TagsView(d,{selected,onSelect}){
 const out=h('div'),draw=()=>{const on=viewParts()[1]==='league'?'league':'mine',go=v=>{keepView('front-office','Contract Actions','tags',v==='league'?'league':null);draw();out.querySelector('[data-fk="Whose tags:'+v+'"]')?.focus();};
  keepPlace(out,null,()=>out.replaceChildren(...[h('div',{class:'fo-row fo-planbar'},Choice('Whose tags',SEGS,on,go)),...(on==='league'?TagTracker(d,draw):Mine(d,{selected,onSelect,draw}))].flat(4).filter(Boolean)));};
 draw();return [out];
}
function Mine(d,{selected,onSelect,draw}){
 const {snapshot,team}=d,{season,ahead}=team.off,cycle=team.season+1,board=tagBoard(snapshot,cycle),by=calendarDay(snapshot,cycle,'tagDeadline'),open=kindOpen(team.off,'tag');
 // Once MFL opens the season, last season's ending contracts are over and MFL lists no terms for them.
 if(!ahead)return [block('Tags for '+season,h('p',{class:'muted'},'MFL no longer lists the contracts that ended, so tag prices can’t be shown here yet.'))];
 const list=team.rows.filter(r=>r.actions.some(a=>a.key==='tag')),unsided=list.filter(r=>!r.tag.side),tagged=team.rows.filter(r=>r.kind==='Tag'&&r.finalYear),kept=tagChoices(store,team.franchiseId,cycle);
 const {chosen,dropped}=kept.settle(list),order=(a,b)=>(b.tag.price??-1)-(a.tag.price??-1)||a.name.localeCompare(b.name),sided=side=>list.filter(r=>r.tag.side===side).sort(order),all=[...sided('offense'),...sided('defense')];
 const passed=by&&team.today>by.start,view=d.view.tag??={id:null},asked=viewParts()[1],row=all.find(r=>r.id===asked)??all.find(r=>r.id===(view.id??selected))??Object.values(chosen)[0]??all[0]??null;
 const see=id=>{view.id=id;onSelect(id);keepView('front-office','Contract Actions','tags',id);draw();document.querySelector('.fo-tag-panel h3')?.focus();};
 const line=side=>{const c=chosen[side];return c?c.name+' chosen, not locked':sided(side).length?'none chosen':'nobody to tag';};
 // A link to his panel, not a button: on this page a button that says Review starts something that can be sent.
 const entry=r=>{const c=chosen[r.tag.side]===r,b=h('a',{class:'fo-look',href:'#/front-office/contract-actions/tags/'+r.id,'data-pick':r.id,'aria-label':'Review '+r.name,'aria-current':r===row?'true':null,on:{click:e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();see(r.id);}}},'Review →');
  return h('li',{class:r===row?'is-on':null},Chip(unsettled(r)?'Not settled':SIDE_WORDS[r.tag.side],unsettled(r)?'warn':'act'),h('div',{class:'fo-entry'},h('span',null,Name(r,{pos:true}),c?[' ',Tag('Chosen, not locked','is-soon')]:null),h('span',{class:'muted'},priceOf(r.tag),' ',rankWords(r),' ',reasons(r))),b);};
 const mine=h('div',null,H('Your players for a '+cycle+' tag'),h('p',null,'Optional. One for offense (',HAS.offense,') and one for defense, kickers and punters (',HAS.defense,').'),
  h('p',{class:'fo-tag-lines'},h('strong',null,'Offense: '),line('offense'),h('span',{class:'gd-block'},h('strong',null,'Defense, kickers and punters: '),line('defense'))),
  dropped.length?h('p',{class:'fo-warn'},'Your choice of '+dropped.map(id=>d.nameOf(id)).join(' and ')+' was taken out: he can’t be tagged by your team any more.'):null,
  h('ul',{class:'fo-list fo-taglist'},all.map(entry),tagged.map(r=>h('li',null,Chip('Not eligible','warn'),h('div',{class:'fo-entry'},Name(r,{pos:true}),h('span',{class:'muted'},'Tagged in '+team.season+', so he goes to the auction.')))),
   unsided.length?h('li',null,Chip('Not eligible','warn'),h('span',{class:'muted'},'MFL lists no position for '+unsided.map(r=>r.name).join(', ')+', so no tag price.')):null),
  !all.length?h('p',{class:'muted'},'None of your expiring contracts can be tagged.'):null,
  H('Dates'),facts([['The '+season+' offseason opens',openingWords(team.off),open===true?'Tags are open now.':EACH_KIND],['Choose by',by?dayLabel(by.start):'Not set',by?'From the league calendar. A tag that is locked is final; one still open at the deadline is locked then, with the same checks.':null]]),
  h('p',{class:'muted'},'Locking open choices at the deadline is the league’s job, and it isn’t built yet. Until it is, a choice here stays a note to yourself.'));
 return [h('div',{class:'fo-split is-even fo-tags'},mine,h('div',null,row?Panel(d,{row,chosen,kept,cycle,season,open,passed,draw}):null,
   h('details',{class:'fo-how'},h('summary',null,'Estimated price by position'),DataTable({caption:'Estimated '+cycle+' tag prices by points rank',rows:tagPriceList(board).flatMap(g=>g.rows.map((r,i)=>({...r,group:i?'':g.group==='PK'?'PK/PN':g.group}))),columns:[{key:'group',label:'Position',id0:true,render:r=>r.group||h('span',{class:'sr-only'},'Same position')},{key:'words',label:'Points rank'},{key:'price',label:'Estimate',num:true,render:r=>r.price===null?'His average plus '+moneyExact(1000):money(r.price)}]}),
    h('p',{class:'muted cap'},'A tag costs this price or 110% of his average annual value at the '+(cycle-1)+' contract deadline, whichever is higher.')),h('p',{class:'muted cap'},tagBasis(board))))];
}
/** One player: what a tag would do, then choose him or lock him. */
function Panel(d,{row,chosen,kept,cycle,season,open,passed,draw}){
 const {team}=d,{side,price,atLeast}=row.tag,now=chosen[side]??null,on=now===row,others=team.rows.filter(r=>r!==row&&r.tag?.side===side&&r.actions.some(a=>a.key==='tag')),other=chosen[side==='offense'?'defense':'offense']??null,moves=[row,other].filter(Boolean).map(r=>({id:r.id,kind:'tag'})),past=tagsOfPlayer(row.id);
 const button=(label,o)=>{const b=Button({label,...o});b.dataset.fk='tag-'+label;return b;},choose=()=>{const was=on?null:kept.choose(side,row.id);if(on)kept.clear(side);draw();say(on?row.name+' is no longer chosen.':row.name+' is chosen, not locked.'+(was?' He replaces '+d.nameOf(was)+'.':'')+(kept.kept?'':' It won’t be kept after this visit.'));document.querySelector('[data-fk="tag-choose"]')?.focus();};
 const pick=button(on?'Take back your choice':'Choose',{disabled:passed||price===null||notMine(d),describedBy:'fo-tag-note',onClick:choose});pick.dataset.fk='tag-choose';
 return h('section',{class:'fo-tag-panel','aria-label':'Tag '+row.name},h('h3',{class:'fo-h',tabindex:'-1'},h('span',null,'Tag '+row.name),on?Tag('Chosen, not locked','is-soon'):null),
  facts([['Official tag salary','Not set yet',price===null?reasons(row):[atLeast?'This site’s estimate is at least ':'This site’s estimate is ',h('strong',null,moneyExact(price)),'. ',reasons(row)]],['Contract after','One year, '+cycle+', at the tag salary'],['Uses','Your '+(side==='offense'?'offense':'defense, kicker and punter')+' tag for '+cycle],['After it is locked','Final. He can be traded. He can’t be extended or given a mid-year deal, and he goes to the next auction.'],
   others.length?[others.length===1?others[0].name:'Your '+others.length+' others on this side',others.length===1?'If you lock '+row.name+', he can’t be tagged.':'If you lock '+row.name+', none of them can be tagged.']:null,past.length?['Tagged before',past.map(t=>t.season+': '+moneyExact(t.salary)).join(', ')]:null]),
  price===null?null:RoomTable(planOf(team,moves),'Your cap with '+[row,other].filter(Boolean).map(r=>r.name).join(' and ')+' tagged'),price===null?null:h('p',{class:'muted cap'},'Tag prices are estimates until the league sets them for '+cycle+', so these totals are too.'),price!==null&&other?h('p',{class:'muted cap'},'With your other choice, '+other.name+', counted too.'):null,
  h('div',{class:'fo-tag-steps'},h('div',null,h('b',null,'Choose'),h('p',null,'A private choice you can change until the deadline. Nothing goes to MFL, and no other owner can see it. For now it is kept only on this device.')),h('div',null,h('b',null,'Lock now'),h('p',null,'Puts the tag on MFL, checks that it is there, and makes it final. Locked tags are seen by the whole league.'))),
  h('div',{class:'fo-tools-end'},button('Add to Cap Plan',{disabled:price===null,onClick:()=>say(plansFor(team).put({id:row.id,kind:'tag'}))}),pick,button('Lock now',{variant:'pri',disabled:open!==true||passed||price===null||!canStart(team.franchiseId),describedBy:'fo-tag-note',onClick:e=>startAction({id:'tag',args:{playerId:row.id,season},estimate:tagLines(row,season),opener:e.currentTarget})})),
  h('p',{class:'muted cap',id:'fo-tag-note'},passed?'The tag deadline has passed.':notMine(d)?'Only the owner of this team can choose or lock its tags.':open===true?[actionNote(team.franchiseId),notOpenYet(season)].filter(Boolean).join(' '):'You can choose and plan now. '+openingNote(team.off)));
}
export const tagLines=(r,season)=>({title:'Tag '+r.name,confirm:'Tag him',source:'This price is an estimate.',lines:[season+': '+(r.tag.atLeast?'at least ':'')+(r.tag.price===null?'price not known':moneyExact(r.tag.price)),r.tag.why,...(r.tag.notes??[]),'One-year contract for '+season+'.','Uses your '+r.tag.side+' tag for '+season+'.','It is final once it is locked. He can be traded.','He can’t be extended after this. He goes to the next auction.']});
