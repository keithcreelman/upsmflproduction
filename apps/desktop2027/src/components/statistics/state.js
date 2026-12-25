// What the Statistics section remembers while it is open, and the choices every view shares: positions, weeks, saved views and the file it can write.
import {store} from '../../core/store.js';
import {ownPlace} from '../../core/whose.js';
import {SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {weeksText} from '../standings/as_of.js';

// Positions in lineup order, with the two flex spots as groups. A group only filters: ranks stay by position.
export const FLEX=Object.freeze({'Flex-O':['RB','WR','TE'],'Flex-IDP':['DL','LB','DB']});
export const POSITION_FILTERS=Object.freeze(['QB','RB','WR','TE','Flex-O','PK','PN','DL','LB','DB','Flex-IDP']);
export const positionsOf=filter=>FLEX[filter]??(filter==='all'?[]:[filter]);
export const inPosition=(pos,filter)=>filter==='all'||pos===filter||Boolean(FLEX[filter]?.includes(pos));

/** The weeks a period covers here, or null when none of them have been played. Season figures are the regular season unless another period is chosen. */
export function periodWeeks(index,{kind,from,to}){
 const {through,regularThrough:last}=index;
 if(kind==='regular')return last>0?{from:1,to:last}:null;
 if(kind==='last4')return through<1?null:{from:Math.max(1,through-3),to:through};
 if(kind==='playoffs')return through>last?{from:last+1,to:through}:null;
 if(kind==='all')return through>last?{from:1,to:through}:null;
 return Number.isInteger(from)&&Number.isInteger(to)&&from>=1&&from<=to&&to<=through?{from,to}:null;
}
export const PERIODS=Object.freeze([['regular','Regular season'],['last4','Last 4 weeks'],['playoffs','Playoffs'],['all','All weeks'],['range','Choose weeks']]);
/** "Regular season · Weeks 1–14". Every label says which weeks it covers. */
export const periodLabel=(index,period)=>{const w=periodWeeks(index,period);return (period.kind==='range'?'':PERIODS.find(p=>p[0]===period.kind)[1]+' · ')+(w?weeksText(w.from,w.to):'not played yet');};
