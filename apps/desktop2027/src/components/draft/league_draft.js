// The Rookie Draft page with league data. Four areas, each with its own pages: Prepare, Draft Room, Results and History.
// Every page has a plain address (#/rookie-draft/mock-draft); the area's own address opens its first page, so older links still land.
import {h} from '../../lib/dom.js';
import {StatePanel} from '../state/state.js';
import {tabFor} from '../kit/own.js';
import {PageHead,sectionFrom,sectionHref,sectionSlug} from '../kit/kit.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {DRAFT_BOOK} from '../../data/draft_book.js';
import {snapshotDateLabel} from '../../format/index.js';
import {MyPicks,AllPicks,Salaries} from './picks_page.js';
import {Prospects} from './prospects_page.js';
import {prospectAsked} from './prospect_profile.js';
import {MyBoard} from './my_board_page.js';
import {MockDraft} from './mock_page.js';
import {RoundSix} from './round_six_page.js';
import {Results} from './results_page.js';
import {Drafts,Outcomes,Owners,PickTrades} from './history_page.js';
import {DraftRoom,roomStamp} from '../../live_rooms/draft_room.js';

/** [area, [its pages]]. The area opens its first page. */
export const DRAFT_AREAS=Object.freeze([['Prepare',['My picks','All picks','Prospects','My board','Mock draft']],['Draft Room',['Draft Room']],['Results',['Results']],['History',['Drafts','Owner tendencies','Pick trades','Round 6 order','How picks turned out']]].map(Object.freeze));
export const DRAFT_SECTIONS=Object.freeze(DRAFT_AREAS.flatMap(([,pages])=>pages));
/** Names these pages had before, so an address somebody kept still opens. */
const ONCE=Object.freeze({'Past drafts':'Drafts','By owner':'Owner tendencies'});
/** The page an address asks for, with its area. An area's own name opens its first page. */
export function draftPage(hash=location.hash){
 const names=[...new Set([...DRAFT_SECTIONS,...DRAFT_AREAS.map(([a])=>a),...Object.keys(ONCE)])],found=sectionFrom(names,hash),asked=ONCE[found]??found,area=DRAFT_AREAS.find(([a,pages])=>pages.includes(asked)||a===asked);
 return {area:area[0],page:area[1].includes(asked)?asked:area[1][0]};
}
const NEEDS_HISTORY=['Results','Drafts','How picks turned out','Owner tendencies','Pick trades'];
const VIEW={'My picks':(s,id)=>[...MyPicks(s,id),Salaries()],'All picks':(s,id)=>[...AllPicks(s,id),Salaries()],Prospects,'My board':MyBoard,'Mock draft':MockDraft,'Round 6 order':RoundSix,'Draft Room':DraftRoom,Results,Drafts,'How picks turned out':Outcomes,'Owner tendencies':Owners,'Pick trades':PickTrades};
/** A page opened from inside another one, so it isn't in the row of pages: every franchise's picks, from the switch on My picks. */
const UNDER={'All picks':'My picks'};
const link=(name,on,cls,inside=false,words=s=>s)=>h('a',{class:cls,href:sectionHref('rookie-draft',name),'aria-current':on?(inside?'true':'page'):null,'data-fk':'tab:'+sectionSlug(name)},name==='Draft Room'?'Draft room':words(name));
const stampOf=(page,f,snapshot)=>page==='Draft Room'&&roomStamp()||(page==='Prospects'?prospectAsked()?'Shared Players profile · prospect view':DRAFT_BOOK?.rookies?'Prospect file: '+snapshotDateLabel(DRAFT_BOOK.rookies.asOf)+' · MFL player list':'':page==='My board'?'Private to '+f.name:page==='Mock draft'?'Private to '+f.name+' · nothing is sent':'')||'Picks and results as of '+snapshotDateLabel(snapshot.draft.snapshotDate);
const EVENT=(area,snapshot)=>area==='History'?'Every UPS rookie draft':(area==='Results'||area==='Draft Room'&&roomStamp()?snapshot.season:snapshot.season+1)+' Rookie Draft';
export function LeagueDraft({snapshot,franchise}){
 const {area,page}=draftPage(),f=franchiseById(franchise.id),pages=DRAFT_AREAS.find(([a])=>a===area)[1];
 return h('div',{class:'pg research-page dr-page'},PageHead({title:'Rookie Draft',stamp:EVENT(area,snapshot),right:h('span',{class:'sub dr-stamp'},stampOf(page,f,snapshot))}),
  h('nav',{class:'fo-nav kit-tabs','aria-label':'Rookie Draft sections'},DRAFT_AREAS.map(([a])=>link(a,a===area,'ubtn'))),
  pages.length>1?h('nav',{class:'dr-sub is-slide','aria-label':area+' pages'},pages.filter(p=>!UNDER[p]).map(p=>link(p,p===page||UNDER[page]===p,'dr-sub-link',p!==page,tabFor(franchise.id)))):null,
  snapshot.draft.inventory.length?h('div',{class:'dr-view'},!snapshot.draft.history.length&&NEEDS_HISTORY.includes(page)?StatePanel({kind:'empty',title:'No draft results are recorded yet'}):VIEW[page](snapshot,franchise.id)):StatePanel({kind:'unavailable',title:'Draft picks aren’t available right now'}));
}
