// The Front Office page with league data: one cap line over six sections. Each section has its own address (see SectionTabs in the shared kit).
import {h} from '../../lib/dom.js';
import {Page} from '../../screens/shared.js';
import {PageHead,CapLine,SectionTabs,sectionFrom,sectionHref} from '../kit/kit.js';
import {officeTeam,RULES} from '../../data/cap_team.js';
import {snapshotDateLabel,moneyExact} from '../../format/index.js';
import {RosterTab} from './roster_tab.js';
import {PlanTab} from './plan_tab.js';
import {ActionsTab} from './actions_tab.js';
import {PicksTab} from './picks_tab.js';
import {AdjustmentsTab} from './adjustments_tab.js';
import {ActivityTab} from './activity_tab.js';
export const AREA='front-office';
export const SECTIONS=Object.freeze(['Roster & Contracts','Cap Plan','Contract Actions','Draft Picks','Adjustments & Penalties','Activity & History']);
const picked=new Map();   // the player last chosen under Contract Actions, for this visit
export function FrontOffice(snapshot,franchise){
 const team=officeTeam(snapshot,franchise.id),active=sectionFrom(SECTIONS),{counts}=team;
 const choose=id=>picked.set(franchise.id,id),openActions=id=>{choose(id);location.hash=sectionHref(AREA,SECTIONS[2]);};
 const draw={
  [SECTIONS[0]]:()=>RosterTab(team,{openActions}),
  [SECTIONS[1]]:()=>PlanTab(snapshot,team),
  [SECTIONS[2]]:()=>ActionsTab(snapshot,team,{selected:picked.get(franchise.id),onSelect:choose}),
  [SECTIONS[3]]:()=>PicksTab(snapshot,franchise.id),
  [SECTIONS[4]]:()=>AdjustmentsTab(snapshot,team),
  [SECTIONS[5]]:()=>ActivityTab(snapshot,team)};
 const spots=[['Roster',counts.active+' of '+RULES.rosterMax+' · IR '+counts.ir+' · taxi '+counts.taxi],['Floor',moneyExact(RULES.floor)]];
 const page=Page(PageHead({title:franchise.name,stamp:'MFL rosters and contracts, '+snapshotDateLabel(snapshot.contracts.snapshotDate)}),
  CapLine({cap:team.cap,next:team.plan[1],spots}),SectionTabs({area:AREA,label:'Front Office sections',sections:SECTIONS,active}),
  h('section',{class:'fo-panel','aria-labelledby':'fo-panel-title'},h('h2',{id:'fo-panel-title',class:'sr-only'},active),draw[active]()));
 page.classList.add('fo-page','fo-real');
 return page;
}
