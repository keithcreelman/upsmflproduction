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
import {Section,plural,one} from './bits.js';
import {byeCost,byeFill,byeKnown} from '../../data/bye_cost.js';
import {openPlayerProfile} from '../player/profile.js';
const shortText=list=>'Short '+list.map(s=>s.spots+' '+s.slot).join(', ');
export const coverText=c=>c.state==='covered'?'Covered':c.state==='short'?shortText(c.certainlyShort.length?c.certainlyShort:c.short):'Not certain';
const CODE={injury:'listed as injured with no return date',ir_return:'on injured reserve',promotion:'on the taxi squad',no_nfl_team:'has no NFL team',bye_unknown:'bye week not known',status_unknown:'roster status not known',position_unknown:'position not known'},ABSENT={out:'listed out',designated:'on an injury list',retired:'retired'};
const MANY=6,byReason=list=>[...new Set(list.map(u=>u.code))].map(code=>[code,list.filter(u=>u.code===code).map(u=>u.playerId)]);   // one reason, one line. A reason that covers most of a roster is counted, not listed
/** Every later week's cover, and the one being looked at: the one picked, else the first with a gap, else the next. null when the roster isn't here or no week is left. */
export function laterWeeks({model,id,picked,lastWeek}){
 const t=model.read?.teams?.find(t=>t.id===id),team=model.team(id),now=model.read?.week,from=now+1;if(!t?.players||!(from<=lastWeek))return null;
 const line=x=>team.lines.get(x),players=t.players.map(p=>({id:p.id,pos:line(p.id)?.pos??p.position,status:p.status,nflTeam:p.nflTeam,bye:p.bye}));
 // every week is played after the contract deadline, so the limit for a later week is the season's, whatever today's is
 const weeks=weeksAhead({players,fromWeek:from,toWeek:lastWeek,currentWeek:now,injury:x=>line(x)?.injury??null,injuriesKnown:model.injuriesRead,activeLimit:SEASON_LIMIT});
 return {weeks,players,line,shown:weeks.find(w=>w.week===picked)??weeks.find(w=>w.state!=='covered')??weeks[0]};
}
/** What each later week's byes cost on season averages: {week: byeCost}, and fill(week) for the free agents who would add points. Null without this season's averages. */
function byePlan(model,players,weeks){
 const all=model.index?.byId;if(!all||model.index.through<1)return null;
 const average=x=>all.get(x)?.ppg??null,gone=c=>[...c.absent.map(a=>a.playerId),...c.uncertain.filter(u=>u.code==='injury').map(u=>u.playerId)],costs=new Map(weeks.map(c=>[c.week,byeCost({players,week:c.week,average,absent:gone(c)})]));
 const free=()=>[...all.values()].filter(p=>!p.franchiseId&&p.team&&p.pos&&!p.injury).map(p=>({id:p.id,pos:p.pos,team:p.team,bye:p.bye,average:p.ppg,ranked:p.ppgRank!==null}));
 return {of:w=>costs.get(w)??null,fill:c=>byeFill({players,week:c.week,average,free:free(),absent:gone(c)}).map(f=>({...f,who:all.get(f.id)}))};
}
const costText=b=>b.cost===null?'Byes cost: not known':'Byes cost '+one(b.cost);
/** One week's byes: what they cost, and free agents as facts, in the order said. No advice. */
function Byes(plan,c,name){
 const b=plan?.of(c.week);if(!b||(!b.off.length&&!b.notKnown.length))return null;
 if(b.notKnown.length)return Section({id:'ahead-byes',title:'What the Week '+c.week+' byes cost'},h('p',null,h('b',null,'Not known.'),' MFL’s data doesn’t say whether '+(b.notKnown.length===1?'this player is':'these players are')+' off that week: '+b.notKnown.map(name).join(', ')+'. Free agents can’t be compared either.'));
 const list=plan.fill(c);
 return Section({id:'ahead-byes',title:'What the Week '+c.week+' byes cost',note:'Season averages, not projections'},
  h('p',null,b.cost===null?'It can’t be worked out: a player who would start has no average this season.':b.cost===0?'Nothing. The players who are off wouldn’t be in your best lineup on season averages.':[h('b',null,one(b.cost)+' points'),': your best lineup averages '+one(b.full)+' with everyone and '+one(b.without)+' without '+(b.off.length===1?'the player who is':'the '+b.off.length+' players who are')+' off.'],b.empty?' '+plural(b.empty,'spot')+' would be empty.':null),
  b.unknown.length?h('p',{class:'gd-soft'},'Not counted, because there is no season average: '+b.unknown.map(name).join(', ')+'.'):null,
  h('h4',null,'Free agents who play that week'),list.length?h('ul',{class:'gd-rows gd-bye-fill'},list.map(f=>h('li',null,h('span',{class:'gd-player'},h('span',{class:'gd-who'},h('span',{class:'gd-nm'},h('button',{type:'button',class:'ubtn fo-player','data-player':f.id,on:{click:e=>openPlayerProfile(f.id,e.currentTarget)}},f.who.name??'MFL player '+f.id)),h('small',null,f.pos+' · '+f.who.team))),
   h('span',{class:'gd-num'},h('b',null,one(f.average)),h('small',null,'a game')),h('small',null,[f.fills?'Fills an empty spot':null,f.adds===null?null:(f.fills?'adds ':'Adds ')+one(f.adds)].filter(Boolean).join(', '))))):h('p',{class:'gd-soft'},'No free agent with a ranked average would add points to that week’s lineup.'),
  h('p',{class:'gd-soft'},'Players who fill an empty spot come first, then highest season average. Adds is the change to that week’s best lineup, on the same averages. Players with too few games, on MFL’s injury list or off that week are left out. ',h('a',{href:'#/market/free-agents'},'All free agents in Market')));
}
/** The last week anyone here is off, when every active player's bye is known. */
const lastBye=players=>players.every(p=>p.status!=='active'||byeKnown(p))?Math.max(0,...players.map(p=>p.bye??0)):0;
/** onSet(week): opens that week's lineup. */
export function WeeksAhead({model,id,ui,set,lastWeek,size,onSet}){
 const t=model.read?.teams?.find(t=>t.id===id),now=model.read?.week,from=now+1;
 if(!t?.players)return StatePanel({kind:'unavailable',title:'Your roster isn’t available right now, so later weeks can’t be checked.'});
 if(from>lastWeek)return Section({id:'ahead',title:'Weeks Ahead'},h('p',null,'No weeks are left after Week '+now+'.'));
 const {weeks,players,line,shown:c}=laterWeeks({model,id,picked:ui.ahead,lastWeek}),plan=byePlan(model,players,weeks),name=x=>{const p=line(x);return p?p.name+(p.pos?' ('+p.pos+')':''):'MFL player '+x;};
 const dark=players.filter(p=>p.status==='active'&&!byeKnown(p));   // whose bye isn't known, or who has no NFL team: never counted as playing
 const pick=h('ul',{class:'gd-weeks'},weeks.map(w=>h('li',null,h('button',{type:'button','data-fk':'gd-ahead:'+w.week,'aria-pressed':String(w===c),class:'is-'+w.state,on:{click:()=>set({ahead:w.week},'gd-ahead:'+w.week)}},h('b',null,'Week '+w.week),h('span',{class:'gd-cover'},coverText(w)),h('small',null,[w.byes.length?plural(w.byes.length,'player')+' on bye':dark.length?null:'No byes',dark.length?'Bye not known for '+plural(dark.length,'player'):null,null].filter(Boolean).join('. '),(w.byes.length||dark.length)&&plan?h('span',{class:'gd-cost'},'. '+costText(plan.of(w.week))):null),changesFor(id,w.week)?h('small',{class:'gd-waits'},plural(changesFor(id,w.week),'change')+' not saved'):null))));
 const count=(pos,w)=>players.filter(p=>p.status==='active'&&p.pos===pos&&byeKnown(p)&&p.bye!==w).length,need=pos=>CURRENT_RULES.ranges[pos][0];
 const grid=size==='phone'?null:DataTable({caption:'Active players without a bye, by position and week',tableClass:'gd-ahead-table',rows:POSITIONS.map(pos=>({pos})),columns:[{key:'pos',label:'Position',id0:true},{key:'need',label:'Need',num:true,render:r=>String(need(r.pos))},...weeks.map(w=>({key:'w'+w.week,label:'Week '+w.week,num:true,render:r=>{const n=count(r.pos,w.week),less=need(r.pos)-n,not=dark.filter(p=>p.pos===r.pos).length,more=not?not+' not known':null;return less>0?h('span',{class:'gd-lack '+(w.state==='short'&&w.certainlyShort.some(s=>s.allowed.includes(r.pos))?'gd-short':'gd-maybe')},n+' ',h('b',null,'short '+less),more?' ('+more+')':null):more?n+' ('+more+')':String(n);}}))]});
 const sure=new Map(c.certainlyShort.map(s=>[s.slot,s.spots])),maybe=c.certainlyShort.length?c.short.map(s=>({...s,spots:s.spots-(sure.has(s.slot)?sure.get(s.slot):0)})).filter(s=>s.spots>0):[];   // short only if nothing changes: kept apart from what is certain
 const row=(label,...body)=>body.flat().filter(Boolean).length?h('div',null,h('dt',null,label),h('dd',null,body)):null,spots=l=>l.map(s=>s.text).join(', '),lines=l=>h('ul',null,l.map(x=>h('li',null,x)));
 const taxi=c.options.filter(o=>o.move==='promote'),said=new Set([...c.uncertain,...c.absent,...taxi].map(u=>u.playerId)),other=[...c.uncertain.filter(u=>!taxi.some(o=>o.playerId===u.playerId)),...players.filter(p=>p.status==='ir'&&!said.has(p.id)).map(p=>({playerId:p.id,code:'ir_return'}))],shortPos=(c.certainlyShort[0]??c.short[0])?.slot;
 const detail=Section({id:'ahead-week',title:'Week '+c.week,note:c.fillable+' of '+c.of+' spots filled for certain'},h('dl',{class:'gd-detail'},
  row('Lineup',c.state==='covered'?'Covered. Your active players can fill every spot.':c.state==='short'?h('b',{class:'gd-short'},'Confirmed short: '+spots(c.certainlyShort.length?c.certainlyShort:c.short)+'.'):['Not certain. ',c.short.length?'Without a change or a return you are short '+spots(c.short)+'.':'Something about this week isn’t known.']),
  row('Not certain',c.state==='short'&&maybe.length?'Also short '+maybe.map(s=>s.spots+' '+s.slot+' '+(s.spots===1?'spot':'spots')).join(', ')+' unless someone below can play.':null),
  row('On bye',c.byes.length?c.byes.map(name).join(', '):'Nobody'),row('Can’t play',c.absent.length?lines(c.absent.map(a=>name(a.playerId)+': '+(ABSENT[a.code]??'not available'))):null),
  row('Not confirmed',other.length?lines(byReason(other).map(([code,ids])=>(ids.length>MANY?plural(ids.length,'player'):ids.map(name).join(', '))+': '+(CODE[code]??'not known')+', so not counted')):null),
  row('On the taxi squad',taxi.length?lines(taxi.map(o=>name(o.playerId)+(o.solves?' would cover it if promoted':' would help if promoted'))):c.state==='covered'?null:'Nobody there fits the open spot'),
  row('Roster room',taxi.length&&c.needsRosterSpot?'Your active roster is full, so a promotion needs an open spot first.':null)),
  h('div',{class:'gd-bar'},onSet?h('button',{type:'button',class:'ubtn pri',id:'gd-set-week',on:{click:()=>onSet(c.week)}},'Set Week '+c.week):null,taxi.length?h('a',{class:'ubtn',href:sectionHref('front-office','Roster & Contracts')},'Promote in Front Office'):null,c.state!=='covered'&&POSITIONS.includes(shortPos)?h('a',{class:'ubtn',href:'#/market'},'Find '+(/^[RL]/.test(shortPos)?'an ':'a ')+shortPos+' in Market'):null));
 return [Section({id:'ahead',title:'Can I field a full lineup?'},h('p',{class:'gd-foot'},'From byes and the roster you have now. Questionable, doubtful and holdout players still count. '+(lastBye(players)&&lastBye(players)<=lastWeek?'No byes remain after Week '+lastBye(players)+'. ':'')+(model.injuriesRead?'':'MFL’s injury list isn’t available here, so nothing is called covered.')),pick,grid),detail,Byes(plan,c,name)].filter(Boolean);
}
