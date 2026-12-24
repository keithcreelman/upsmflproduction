// Weeks Ahead: can this roster fill a whole lineup in the weeks to come? The answer looks at all 18 spots together (rules.js), and keeps what is certain apart from
// what depends on something: a return from injured reserve, a promotion, or an injury listing with no end date.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {StatePanel} from '../state/state.js';
import {sectionHref} from '../kit/kit.js';
import {SEASON_LIMIT} from '../../data/roster_limit.js';
import {weeksAhead,CURRENT_RULES} from './rules.js';
import {POSITIONS} from './week_model.js';
import {changesFor} from './draft.js';
import {Section,plural} from './bits.js';
const shortText=list=>'Short '+list.map(s=>s.spots+' '+s.slot).join(', ');
export const coverText=c=>c.state==='covered'?'Covered':c.state==='short'?shortText(c.certainlyShort.length?c.certainlyShort:c.short):'Not certain';
const CODE={injury:'listed as injured with no return date',ir_return:'on injured reserve',promotion:'on the taxi squad',no_nfl_team:'has no NFL team',bye_unknown:'bye week not known',status_unknown:'roster status not known',position_unknown:'position not known'},ABSENT={out:'listed out',designated:'on an injury list',retired:'retired'};
const MANY=6,byReason=list=>[...new Set(list.map(u=>u.code))].map(code=>[code,list.filter(u=>u.code===code).map(u=>u.playerId)]);   // one reason, one line. A reason that covers most of a roster is counted, not listed
/** Every later week's cover, and the one being looked at: the one picked, else the first with a gap, else the next. null when the roster isn't here or no week is left. */
export function laterWeeks({model,id,picked,lastWeek}){
 const t=model.read?.teams?.find(t=>t.id===id),team=model.team(id),now=model.read?.week,from=now+1;if(!t?.players||!(from<=lastWeek))return null;
 const line=x=>team.lines.get(x),players=t.players.map(p=>({id:p.id,pos:line(p.id)?.pos??p.position,status:p.status,nflTeam:p.nflTeam,bye:p.bye}));
 // every week is played after the contract deadline, so the limit for a later week is the season's, whatever today's is
 const weeks=weeksAhead({players,fromWeek:from,toWeek:lastWeek,currentWeek:now,injury:x=>line(x)?.injury??null,injuriesKnown:model.injuriesKnown,activeLimit:SEASON_LIMIT});
 return {weeks,players,line,shown:weeks.find(w=>w.week===picked)??weeks.find(w=>w.state!=='covered')??weeks[0]};
}
export function WeeksAhead({model,id,ui,set,lastWeek,size}){
 const t=model.read?.teams?.find(t=>t.id===id),now=model.read?.week,from=now+1;
 if(!t?.players)return StatePanel({kind:'unavailable',title:'Your roster isn’t available right now, so later weeks can’t be checked.'});
 if(from>lastWeek)return Section({id:'ahead',title:'Weeks Ahead'},h('p',null,'No weeks are left after Week '+now+'.'));
 const {weeks,players,line,shown:c}=laterWeeks({model,id,picked:ui.ahead,lastWeek}),name=x=>{const p=line(x);return p?p.name+(p.pos?' ('+p.pos+')':''):'MFL player '+x;};
 const pick=h('ul',{class:'gd-weeks'},weeks.map(w=>h('li',null,h('button',{type:'button','data-fk':'gd-ahead:'+w.week,'aria-pressed':String(w===c),class:'is-'+w.state,on:{click:()=>set({ahead:w.week},'gd-ahead:'+w.week)}},h('b',null,'Week '+w.week),h('span',{class:'gd-cover'},coverText(w)),h('small',null,w.byes.length?plural(w.byes.length,'player')+' on a bye':'No byes'),changesFor(id,w.week)?h('small',{class:'gd-waits'},plural(changesFor(id,w.week),'change')+' not saved'):null))));
 const count=(pos,w)=>players.filter(p=>p.status==='active'&&p.pos===pos&&p.bye!==w).length,need=pos=>CURRENT_RULES.ranges[pos][0];
 const grid=size==='phone'?null:DataTable({caption:'Active players without a bye, by position and week',tableClass:'gd-ahead-table',rows:POSITIONS.map(pos=>({pos})),columns:[{key:'pos',label:'Position',id0:true},{key:'need',label:'Must start',num:true,render:r=>String(need(r.pos))},...weeks.map(w=>({key:'w'+w.week,label:'Week '+w.week,num:true,render:r=>{const n=count(r.pos,w.week),less=need(r.pos)-n;return less>0?h('b',{class:w.state==='short'&&w.certainlyShort.some(s=>s.allowed.includes(r.pos))?'gd-short':'gd-maybe'},n+' (short '+less+')'):String(n);}}))]});
 const sure=new Map(c.certainlyShort.map(s=>[s.slot,s.spots])),maybe=c.certainlyShort.length?c.short.map(s=>({...s,spots:s.spots-(sure.has(s.slot)?sure.get(s.slot):0)})).filter(s=>s.spots>0):[];   // short only if nothing changes: kept apart from what is certain
 const row=(label,...body)=>body.flat().filter(Boolean).length?h('div',null,h('dt',null,label),h('dd',null,body)):null,spots=l=>l.map(s=>s.text).join(', '),lines=l=>h('ul',null,l.map(x=>h('li',null,x)));
 const taxi=c.options.filter(o=>o.move==='promote'),other=c.uncertain.filter(u=>!taxi.some(o=>o.playerId===u.playerId)),shortPos=(c.certainlyShort[0]??c.short[0])?.slot;
 const detail=Section({id:'ahead-week',title:'Week '+c.week,note:c.fillable+' of '+c.of+' spots filled for certain'},h('dl',{class:'gd-detail'},
  row('Lineup',c.state==='covered'?'Covered. Your active players can fill every spot.':c.state==='short'?h('b',{class:'gd-short'},'Confirmed short: '+spots(c.certainlyShort.length?c.certainlyShort:c.short)+'.'):['Not certain. ',c.short.length?'Without a change or a return you are short '+spots(c.short)+'.':'Something about this week isn’t known.']),
  row('Not certain',c.state==='short'&&maybe.length?'Also short '+maybe.map(s=>s.spots+' '+s.slot+' '+(s.spots===1?'spot':'spots')).join(', ')+' unless someone below can play.':null),
  row('On a bye',c.byes.length?c.byes.map(name).join(', '):'Nobody'),row('Can’t play',c.absent.length?lines(c.absent.map(a=>name(a.playerId)+': '+(ABSENT[a.code]??'not available'))):null),
  row('Not confirmed',other.length?lines(byReason(other).map(([code,ids])=>(ids.length>MANY?plural(ids.length,'player'):ids.map(name).join(', '))+': '+(CODE[code]??'not known')+', so not counted')):null),
  row('On the taxi squad',taxi.length?lines(taxi.map(o=>name(o.playerId)+(o.solves?' would cover it if promoted':' would help if promoted'))):c.state==='covered'?null:'Nobody there fits the open spot'),
  row('Roster room',taxi.length&&c.needsRosterSpot?'Your active roster is full, so a promotion needs an open spot first.':null)),
  h('div',{class:'gd-bar'},taxi.length?h('a',{class:'ubtn',href:sectionHref('front-office','Roster & Contracts')},'Promote in Front Office'):null,c.state!=='covered'&&POSITIONS.includes(shortPos)?h('a',{class:'ubtn pri',href:'#/market'},'Find '+(/^[RL]/.test(shortPos)?'an ':'a ')+shortPos+' in Market'):null));
 return [Section({id:'ahead',title:'Can I fill a full lineup?',note:'Weeks '+from+' to '+lastWeek},h('p',{class:'gd-soft'},'From byes and the roster you have now. Questionable, doubtful and holdout players still count. '+(model.injuriesKnown?'':'MFL’s injury list isn’t available here, so nothing is called covered.')),pick,grid?h('div',null,h('h4',null,'Active players without a bye'),grid):null),detail];
}
