// What the Statistics section remembers while it is open, and the choices every view shares: positions, weeks, saved views and the file it can write.
import {followState} from '../../core/view_state.js';
import {weeksText} from '../standings/as_of.js';

// Positions in lineup order, with the two flex spots as groups. A group only filters: ranks stay by position.
export const FLEX=Object.freeze({'Flex-O':['RB','WR','TE'],'Flex-IDP':['DL','LB','DB']});
export const POSITION_FILTERS=Object.freeze(['QB','RB','WR','TE','Flex-O','PK','PN','DL','LB','DB','Flex-IDP']);
export const positionsOf=filter=>FLEX[filter]??(filter==='all'?[]:[filter]);
/** The narrower spots MFL lists inside a UPS position. A choice here only hides rows: UPS lineups and ranks stay DL and DB. */
export const LISTED=Object.freeze({DL:['DE','DT'],DB:['CB','S']});
export const listedFor=pos=>LISTED[pos]??(pos==='Flex-IDP'?[...LISTED.DL,'LB',...LISTED.DB]:[]);
export const inPosition=(pos,filter)=>filter==='all'||pos===filter||Boolean(FLEX[filter]?.includes(pos));

/** The weeks a period covers here, or null when none of them have been played. Season figures are the regular season unless another period is chosen. */
export function periodWeeks(index,{kind,from,to}){
 const {through,regularThrough:last}=index;
 if(kind==='regular')return last>0?{from:1,to:last}:null;
 if(kind==='last4')return through<1?null:{from:Math.max(1,through-3),to:through};
 if(kind==='playoffs')return through>last?{from:last+1,to:through}:null;
 if(kind==='all')return through>last?{from:1,to:through}:null;
 if(kind==='games')return through<1?null:{from:1,to:through};   // each player's own last scored weeks, somewhere in these
 return Number.isInteger(from)&&Number.isInteger(to)&&from>=1&&from<=to&&to<=through?{from,to}:null;
}
export const PERIODS=Object.freeze([['regular','Regular season'],['last4','Last 4 weeks'],['playoffs','Playoffs'],['all','All weeks'],['games','Last 4 games'],['range','Choose weeks']]);
/** "Regular season · Weeks 1–14". Every label says which weeks it covers. */
export const periodLabel=(index,period)=>{if(period.kind==='games')return 'Last 4 games · each player’s latest scored weeks';const w=periodWeeks(index,period);return (period.kind==='range'?'':PERIODS.find(p=>p[0]===period.kind)[1]+' · ')+(w?weeksText(w.from,w.to):'not played yet');};
/** minimum, under and least: who a table shows. part: how much of a rate's usual minimum it needs (qualify.js). What every view here shares while the page is open, so moving between them keeps the same players in view. season null: the one being played. vs: a second season shown beside it. */
export const filters={pos:'RB',team:'all',query:'',minimum:true,under:false,least:null,part:1,period:{kind:'regular'},season:null,vs:null,byWeek:false,each:'total',numbers:false,listed:'all'};
followState('statistics:filters',filters);
