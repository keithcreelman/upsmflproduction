// Player stats: the research table, as approved. One position, one period, who is counted, number filters that only hide rows, the columns the position opens with
// (UPS scoring, football use and weekly finishes together), a column menu with the state of every figure, exact ties, and a mark on a score MFL changed later.
// Ranks always compare everyone at the position with an MFL score. Hiding rows never ranks anyone again.
import {viewState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {POSITIONS,plural} from '../../format/index.js';
import {announce} from '../../core/announcer.js';
import {playerName,positionText,matchesPlayer} from '../../data/player_index.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {PlayerButton,TeamMark,freeAgentScores,points,comparison} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {rankNote} from '../player/browse.js';
import {sectionHref} from '../kit/kit.js';
import {weeksText} from '../standings/as_of.js';
import {boxTotals,statColumns,statReader} from '../../data/statistics_model.js';
import {GAME_WORDS,GAME_NOTE} from '../../data/games.js';
import {USE,WAITING,ZONE_COLUMNS,SAME_AS_ZONE,columnName,hasZone,standardGroups,filterChoices,withheldFilters,isDefense,isKicking} from '../../data/statistics_columns.js';
import {redZoneSums,NO_RUSHES,RED_ZONE_NOTE} from '../../data/red_zone.js';
import {NoShare,covered} from '../kit/cover.js';
import {SHARE_NOTE,TEAM_LEAST} from '../../data/shares.js';
import {changesFor} from '../../data/stat_corrections.js';
import {halfUp,halfUpText} from '../../data/half_up.js';
import {none,note,ranked,POSITION_NAMES,boxSource,archiveSource} from './parts.js';
import {RATE_LEAST} from '../../data/minimums.js';
import {QualifyControls,RateMinimum,byMinimum,leftOut,minimumWords,ownMinimum,showEveryone,showing,shownOf} from './qualify.js';
import {listedFor,filters,positionsOf,inPosition,periodWeeks,periodLabel} from './state.js';
import {positionBar,choice,segment,controls,spring,menu,labeled,help,about,box as sectionBox,stateWord,noFigure,freshness} from './ui.js';
import {Grid} from './grid.js';
import {PeriodMenu,periodTitle} from './period.js';
import {FinishBars,FinishNumbers,FinishLegend} from './finishes.js';
import {SavedMenu,ExportMenu,exportRows,csvText,download} from './saved.js';
import {statLine,sortLines,percentiles} from './lines.js';
import {CATEGORIES,SMALL_SAMPLE,SMALL_WORDS,scoringSplit,shareLeast,topTwelveWeeks,usualSplit,weeksIn} from '../../data/starter_level.js';
import {PercentileBar} from './percentile.js';
import {ExpectedCell,XFP_GROUP,expectedColumns} from '../kit/expected.js';
import {XFP_KEYS,XFP_MEANS,XFP_POSITIONS,expectedNotes,expectedReader} from '../../data/expected_points.js';

const PAGE_SIZE=25;
const GROUPS={all:'players','Flex-O':'running backs, receivers and tight ends','Flex-IDP':'defensive linemen, linebackers and defensive backs'};
export const groupWords=pos=>GROUPS[pos]??POSITION_NAMES[pos];
const configs=new Map();
/** What one position shows: column groups in order, single columns left out, the order of rows and the number filters. Kept for each position. */
export function configOf(pos){if(!configs.has(pos))configs.set(pos,standard(pos));return configs.get(pos);}
const standard=pos=>({name:'Standard',groups:standardGroups(pos),hidden:new Set(),sort:{key:'points',dir:'desc'},where:[]});
const steady=()=>({name:'Consistency',groups:['ups','steady'],hidden:new Set(['ppgRank','points','perWeek']),sort:{key:'pointsRank',dir:'asc'},where:[]});
export const showConsistency=()=>{configs.set(filters.pos,steady());};
export const showStandard=()=>{configs.set(filters.pos,standard(filters.pos));};
/** Another position keeps the starting set being read, so Consistency stays Consistency. Columns someone changed or saved for that position stay as they left them. */
export const carrySet=(from,to)=>{const set={Standard:()=>standard(to),Consistency:steady},now=configOf(from).name,there=configs.get(to)?.name;if(Object.hasOwn(set,now)&&there!==now&&(there===undefined||Object.hasOwn(set,there)))configs.set(to,set[now]());};
export const setConfig=(pos,config)=>{configs.set(pos,config);};
const tenths=v=>v===null||v===undefined?null:halfUp(v),one=v=>v===null||v===undefined?none('–'):halfUpText(v);
/** Equal shares have the same place; on the page more games come first, then more booms, then fewer busts. */
const TIES_4=[{key:'n:games',dir:'desc'},{key:'n:boom',dir:'desc'},{key:'n:bust',dir:'asc'}];
const plain=g=>g.replace('his team','the team');
const numeric=(key,label,render,more={})=>({key,label,num:true,sortable:true,render,...more});
const count=v=>v===null||v===undefined?none('–'):String(v);
/** "T-17" when others have exactly the same value. */
const tieReader=index=>{const sizes=new Map();for(const p of index.players)for(const k of ['pointsRank','ppgRank'])if(p[k]){const at=[k,p.pos,p[k].rank].join('|');sizes.set(at,[...(sizes.get(at)??[]),p]);}return (p,k)=>p[k]?sizes.get([k,p.pos,p[k].rank].join('|')):[];};

export function PlayerStats({snapshot,index,full,book,franchiseId,stamp,redraw,applyView}){
 index=byMinimum(index);
 const pos=filters.pos,cfg=configOf(pos),positions=positionsOf(pos),past=index.past===true,who=groupWords(pos),weeks=index.games??index.to-index.from+1,recent=Boolean(index.games);
 const positionOf=id=>index.byId.get(id)?.pos,only=recent?new Map(index.players.map(p=>[p.id,new Set(p.recentWeeks)])):null;
 const box=book&&positions.length?boxTotals(book,index,index.from,index.to,{only}):null,covers=box&&(recent?Math.min(index.games,box.weeks):box.weeks),reader=box?statReader({box,each:filters.each,positionOf,least:index.usualMinimum===undefined&&!recent?null:index.ppgMinimum,weeks:covers,part:filters.part}):null;
 const football=book&&positions.length?statColumns(positions,book):[],families=[...new Set(football.map(c=>c.group))],ties=tieReader(index);
 // Rushing near the goal line is saved apart from the box scores, for the same games. With each player's own latest games, a stretch that holds another game of his isn't those games, so it is left unknown.
 const zoned=Boolean(box&&hasZone(pos)&&book.red_zone),zoneOf=p=>{const w=recent?p.recentWeeks:[index.from,index.to],r=zoned&&w.length?redZoneSums(book,index.season,w[0],Math.min(w.at(-1),box.through))?.get(p.id):null;return r&&r.lines===box.byId.get(p.id)?.lines?r:!r&&w.length&&zoned&&box.byId.get(p.id)?.lines===0?NO_RUSHES:null;};
 const xfp=expectedReader(index),expected=expectedColumns(index,r=>r.p,{pos:positions.length===1?positions[0]:null}),hasXfp=xfp.here&&positions.length>0&&positions.every(p=>XFP_POSITIONS.includes(p));
 const use=positions.length?USE[pos]:[],changes=past?new Map():changesFor(index);
 // Startable, Boom and Bust follow the weeks on show, regular season only. What a week was comes from the season so far (full), so it never changes with the weeks chosen
 const split=(extra=null)=>({from:index.from,to:index.to,...(index.usualMinimum===undefined?{}:{least:index.ppgMinimum}),...extra}),span=split(),regular=recent?index.games:weeksIn(full,span),spanOf=p=>recent?split({weeks:new Set(p.recentWeeks),size:index.games,least:p.games>=index.ppgMinimum?1:index.ppgMinimum}):span;   // each one's own latest games: a playoff game counts for PPG and not here, so whoever has enough for a PPG rank has enough here
 const usual4=!past&&!recent&&regular&&positions.length===1?usualSplit(pos,full,span):null;
 const lines=index.players.filter(p=>inPosition(p.pos,pos)).map(p=>{const b=box?.byId.get(p.id);
  const four=past||!regular?null:scoringSplit(full.byId.get(p.id),full,spanOf(p)),share=four&&{...four.share,top:100*(four.count.boom+four.count.start)/four.games};   // divided once, so equal shares are equal
  const counts=zoneOf(p),red=counts?{...counts,part:b?.chances?.rush_in20??null,share:b?.chances?.rush_in20?.share??null}:null;
  const twelve=past||!regular?null:topTwelveWeeks(full.byId.get(p.id),full,spanOf(p));
  return {...statLine(p),four,twelve,'n:t12':twelve?.top??null,'cat:t12':twelve&&!twelve.few?twelve.share:null,red,...Object.fromEntries(ZONE_COLUMNS.map(c=>[c.key,red?red[c.field]:null])),share4:share,...Object.fromEntries(['top',...CATEGORIES.map(([k])=>k)].map(k=>['cat:'+k,four&&!four.few?share[k]:null])),'n:top':four?four.count.boom+four.count.start:null,'n:boom':four?.count.boom??null,'n:bust':four?.count.bust??null,'n:games':four?.games??null,perWeek:p.points===null?null:p.points/weeks,nfl:b?.lines??null,box:b??null,use:Object.fromEntries(use.map(c=>[c.key,b?c.value(b):null])),stat:key=>reader?.value(p.id,key)??null,
   ...Object.fromEntries(XFP_KEYS.map(k=>[k,xfp.value(p,k)])),expected:{enough:xfp.enough(p),...Object.fromEntries(XFP_KEYS.map(k=>[k,xfp.rank(p,k)]))}};});
 // a place at his own position, for the three that say who did better: the lowest bust share is first
 const place4=(r,k)=>{const v=r['cat:'+k];return v===null||!['top','boom','bust','t12'].includes(k)?null:{rank:1+lines.filter(o=>o.p.pos===r.p.pos&&o['cat:'+k]!==null&&(k==='bust'?o['cat:'+k]<v-1e-9:o['cat:'+k]>v+1e-9)).length,tied:lines.some(o=>o!==r&&o.p.pos===r.p.pos&&o['cat:'+k]!==null&&Math.abs(o['cat:'+k]-v)<=1e-9)};};
 const Place=at=>at?h('small',null,' ',h('span',{class:'sr-only'},at.tied?'tied for rank ':'rank '),at.tied?h('span',null,h('span',{'aria-hidden':'true'},'T-'),String(at.rank)):'#'+at.rank):null;
 const any=lines.filter(r=>r.games),enough=any.filter(r=>r.games>=index.ppgMinimum),mine=r=>r.p.franchiseId===franchiseId,unmatched=box?any.filter(r=>box.missing.has(r.p.id)).length:0;
 const kept=viewState('statistics:players',{shown:PAGE_SIZE});let {shown}=kept.now,matching=[];
 // ---- where each one stands: the share of the position at or below that figure, among those who meet the minimum
 const measured=[['ppg','PPG',r=>r.p.ppg],['points','Points',r=>r.p.points],...use.slice(0,3).map(c=>[c.key,c.name.replace('/G',' per game'),r=>r.use[c.key]])];
 for(const spot of new Set(enough.map(r=>r.p.pos))){const group=enough.filter(r=>r.p.pos===spot);for(const [k,,value] of measured)percentiles(group.map(value)).forEach((v,i)=>{group[i]['pct:'+k]=v;});}
 // ---- players and picks
 const picks=comparison(franchiseId),compare=h('a',{class:'ubtn sm st-go',href:sectionHref('statistics','Compare')});
 function sync(){compare.textContent=picks.size?'Compare ('+picks.size+')':'Compare';document.querySelectorAll('.st-page [data-pick]').forEach(c=>{c.checked=picks.has(c.dataset.pick);c.disabled=picks.full&&!c.checked;});}
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot,onClose:sync});
 const pick=r=>r.p.known===false?none('–'):h('input',{type:'checkbox','data-pick':r.p.id,'aria-label':'Compare '+playerName(r.p),on:{change:e=>{if(e.target.checked)picks.add(r.p.id);else picks.remove(r.p.id);sync();}}});
 const oneSpot=POSITIONS.includes(pos),nameCell=r=>r.p.known===false?h('span',{class:'player-name'},h('b',null,playerName(r.p)),h('span',{class:'player-sub'},[oneSpot?null:r.p.pos,r.p.team].filter(Boolean).join(' · '))):PlayerButton({...r.p,bye:null,injury:null},open,{pos:!oneSpot});
 const rank=(r,k)=>{const at=r.p[k];return at?(ties(r.p,k).length>1?'T-':'')+at.rank:noFigure('Not ranked');};
 // ---- PPG with its exact value, and the mark on a score MFL changed later
 function ppgCell(r,i,of){
  if(r.p.ppg===null)return none('–');
  const same=ties(r.p,'ppgRank').filter(p=>p.id!==r.p.id),at=r.p.ppgRank,id='st-exact-'+r.p.id,names=same.map(playerName);
  const tip=h('span',{class:'st-tip st-exact-tip'+(i>of-4&&of>5?' is-up':''),role:'tooltip',id},h('b',null,playerName(r.p)+' · PPG '+halfUpText(r.p.ppg,4)),h('span',null,r.p.points.toFixed(1)+' points ÷ '+plural(r.games,'MFL score week')+' = '+halfUpText(r.p.ppg,4)+'. '+(!at?'A PPG rank needs '+plural(index.ppgMinimum,'MFL score week')+'.':same.length?'Exactly equal to '+(names.length>3?names.slice(0,3).join(', ')+' and '+(names.length-3)+' more':names.join(' and '))+', so '+(same.length>1?'all':'both')+' are T-'+at.rank+'. The next rank is '+(at.rank+same.length+1)+'.':'Nobody else at the position has exactly this value.')));
  return h('span',{class:'st-exact-host'},changeMark(r.p),h('button',{type:'button',class:'st-exact'+(at?'':' muted'),'aria-describedby':id},halfUpText(r.p.ppg)),tip);
 }
 function changeMark(p){
  const list=changes.get(p.id);if(!list)return null;
  const words=list.map(c=>'Week '+c.week+' '+c.type+': '+(c.original===null?'no score':c.original.toFixed(1))+' → '+c.revised.toFixed(1)).join('; ');
  return h('a',{class:'st-changed',href:sectionHref('statistics','Stat corrections'),title:words+' · Stat corrections','aria-label':words+'. Open Stat corrections'},'c');
 }
 // ---- columns by group
 const statText=(v,label)=>v===null?null:(filters.each==='game'||/rate|per |Average/i.test(label)||!Number.isInteger(v)?halfUpText(v):v.toLocaleString('en-US'));
 const waiting=k=>({key:'x:'+k,label:WAITING[k].label,sub:stateWord(WAITING[k].state),num:true,waits:true,render:()=>noFigure(WAITING[k].why)});
 const useText=c=>r=>{const v=r.use[c.key];return v===null?c.key==='u:share'&&r.box&&!r.box.chances?NoShare():none('–'):covered(c.decimals?halfUpText(v,c.decimals)+(/%|share/.test(c.label)?'%':''):v.toLocaleString('en-US'),r.box);};
 /** A rate under its minimum is gray and says how many chances it comes from, where the others have their rank. */
 const sampled=(r,c)=>{const v=r.stat(c.key),text=statText(v,c.label),s=reader?.sample(r.p.id,c.key);return v!==null&&s&&s.had!==null&&s.had<s.least?h('span',{class:'st-fig muted'},h('span',null,text),h('small',null,s.had.toLocaleString('en-US')+' of '+s.least)):ranked(text,reader?.rank(r.p.id,c.key));};
 const statColumn=c=>numeric(c.key,columnName(c.group,c.label),r=>c.group==='Share of his team'&&r.box&&!r.box.chances?NoShare():covered(sampled(r,c),r.box),{csvColumns:[[c.group+': '+columnName(c.group,c.label),r=>{const v=r.stat(c.key);return v===null?null:halfUp(v,2);}],[c.group+': '+columnName(c.group,c.label)+' rank',r=>reader?.rank(r.p.id,c.key)?.rank??null]]});
 /** A game he played with none is a 0. Nothing on record for him, or for these weeks, is a dash that says so. */
 const zoneColumn=c=>numeric(c.key,c.label,r=>{const z=r.red;if(!z)return noFigure('Not on record');if(c.field!=='share')return String(z[c.field]);
  return !z.part?NoShare():z.part.team?h('span',{class:'mx-proj'},z.share===null?null:h('b',null,Math.round(z.share)+'%'),h('small',null,z.part.his+' of '+z.part.team)):noFigure('His team had none in his games');},
  {sub:c.sub,...(c.field==='share'?{csvColumns:[[c.label+' %',r=>r.red?.share==null?null:halfUp(r.red.share)],['Team rushes in 20',r=>r.red?.part?.team??null]]}:{csv:r=>r.red?.[c.field]??null})});
 const strip={key:'strip',label:recent?'Latest scored weeks':weeksText(index.from,index.to),csvColumns:recent?[]:Array.from({length:weeks},(_,i)=>index.from+i).map(w=>['W'+w+' finish',r=>{const f=r.p.finishes.find(x=>x.week===w);return f.bye?'Bye':f.place;}]),render:r=>r.games?(filters.numbers?FinishNumbers:FinishBars)(r.p):none('No scores in these weeks')};
 const tops=[numeric('top12','Top 12',r=>count(r.top12),{csv:r=>r.top12}),numeric('top24','Top 24',r=>count(r.top24),{csv:r=>r.top24})];
 const flip=()=>h('button',{type:'button',class:'linklike st-flip',on:{click:()=>{filters.numbers=!filters.numbers;draw();out.querySelector('.st-flip')?.focus();}}},filters.numbers?'View as bars':'View as numbers');
 const hisWeeks=r=>{const w=r.p.recentWeeks;return w.length?(w.length===1?'W'+w[0]:'W'+w[0]+'–W'+w.at(-1)):none('–');};
 const BUILD={
  ups:()=>[{key:'pointsRank',label:'Pts rk',csv:r=>r.p.pointsRank?.rank??null,num:true,sortable:true,hold:true,render:r=>rank(r,'pointsRank')},{key:'ppgRank',label:'PPG rk',csv:r=>r.p.ppgRank?.rank??null,num:true,sortable:true,hold:true,render:r=>rank(r,'ppgRank')},
   numeric('games','G',r=>String(r.games),{sub:'MFL wks',csv:r=>r.games}),numeric('points','Pts',r=>points(r.p.points),{csv:r=>r.p.points}),numeric('ppg','PPG',null,{csv:r=>tenths(r.p.ppg)}),numeric('perWeek','Pts/wk',r=>one(r.perWeek),{csv:r=>tenths(r.perWeek)}),
   ...(recent?[{key:'span',label:'Weeks',csv:r=>r.p.recentWeeks.join(' '),render:hisWeeks}]:[])],
  range:()=>[numeric('high','High',r=>one(r.high),{csv:r=>tenths(r.high)}),numeric('low','Low',r=>one(r.low),{csv:r=>tenths(r.low)})],
  use:()=>[...(isDefense(pos)?[]:[numeric('nfl','Stat wks',r=>count(r.nfl),{sub:'NFL box score',csv:r=>r.nfl,csvName:'Weeks with an NFL statistic'})]),...use.map(c=>numeric(c.key,c.label,useText(c),{sub:c.sub,csv:r=>{const v=r.use[c.key];return v===null?null:halfUp(v,2);}})),...(isDefense(pos)||isKicking(pos)?[]:[waiting('snap')])],
  redzone:()=>ZONE_COLUMNS.map(zoneColumn),
  waiting:()=>isDefense(pos)?['pressure','missed','safety','block','snap'].map(waiting):[],
  xfp:()=>XFP_KEYS.map(k=>{const c=expected[k];return {...numeric(k,c.label,r=>r.expected.enough?ranked(ExpectedCell(k,r.p,index,{said:positions.length===1}),r.expected[k]):ExpectedCell(k,r.p,index,{said:positions.length===1}),{sub:c.sub,phoneNote:c.phoneNote}),csvColumns:c.csv.map(([name,read])=>[name,r=>read(r)]).concat([[c.label+' rank',r=>r.expected[k]?.rank??null]])};}),
  weekly:()=>[strip,...tops],
  percentile:()=>measured.map(([k,label])=>numeric('pct:'+k,label,r=>r['pct:'+k]===undefined||r['pct:'+k]===null?noFigure(r.games<index.ppgMinimum?'Under the minimum':'No figure'):PercentileBar(r['pct:'+k]),{csv:r=>tenths(r['pct:'+k]),csvName:label+' percentile'})),
  steady:()=>[...(pos==='QB'&&!past?tops.slice(1):tops),numeric('median','Median',r=>r.median===null?none('Not ranked'):(r.p.pos??'')+Math.round(r.median),{csv:r=>r.median}),numeric('under10','Under 10 pts',r=>count(r.under10),{csv:r=>r.under10}),numeric('low','Low · high',r=>r.low===null?none('–'):r.low.toFixed(1)+' · '+r.high.toFixed(1),{csvColumns:[['Low',r=>tenths(r.low)],['High',r=>tenths(r.high)]]}),numeric('spread','SD',r=>one(r.spread),{csv:r=>tenths(r.spread)})],
 };
 const bandOf=g=>({ups:'UPS scoring · MFL score weeks',range:'High and low week',use:isDefense(pos)||isKicking(pos)?'NFL box score':'Usage · NFL box score · '+GAME_WORDS,redzone:'Red-zone rushing · play-by-play · kneel-downs left out',waiting:'Not shown yet',xfp:'Expected points · a game, over the games that have them',weekly:'Weekly finish',steady:'Weekly finish (descriptive) · MFL score weeks',percentile:'Percentile at the position'})[g]??plain(g.slice(4))+' · NFL box score · '+(filters.each==='game'?GAME_WORDS:'totals');
 function allColumns(){
  const groups=cfg.groups.filter(g=>g.startsWith('box:')?families.includes(g.slice(4)):g==='use'?use.length:g==='redzone'?hasZone(pos)&&Boolean(book?.red_zone):g==='xfp'?hasXfp:true),made=groups.flatMap(g=>{
   const list=(g.startsWith('box:')?football.filter(c=>c.group===g.slice(4)&&!(groups.includes('redzone')&&SAME_AS_ZONE.includes(c.key))).map(statColumn):BUILD[g]()).map(c=>({...c,group:g,band:bandOf(g),bandExtra:g==='weekly'?flip():null}));
   // totals first, which can be sorted and are never ranked; then the shares, ranked at half the weeks. An earlier season has none, because its 0.0 weeks haven't been checked
   if(g==='steady'){const allSmall=regular<SMALL_SAMPLE,why=past?'This season’s 0.0 weeks haven’t been checked':regular?'No games':'Regular season only',usual=k=>usual4&&(k==='top'?usual4.share.boom+usual4.share.start:usual4.share[k]),n=(r,k)=>k==='top'?r['n:top']:r.four.count[k];
    const band='Boom to bust · '+(past?'not checked for '+index.season:!regular?'regular season only':recent?'his last '+index.games+' games, regular season':weeksText(index.from,Math.min(index.to,full.regularThrough))+', '+plural(shareLeast(full,span),'game')+' to be ranked')+(regular&&allSmall&&!past?'. '+SMALL_WORDS:'');
    list.push(...[['top','Startable weeks'],['boom','Boom weeks'],['bust','Bust weeks']].map(([k,name])=>({...numeric('n:'+k,name,r=>r.four?String(r['n:'+k]):noFigure(why),{csv:r=>r['n:'+k]}),sortable:!past,group:g,band})));
    const passers=pos==='QB'&&!past;if(passers)list.push({...numeric('n:t12','Top-12 weeks',r=>r.twelve?String(r.twelve.top):noFigure(why),{csv:r=>r['n:t12']}),group:g,band});
    list.push(...[['top','Startable'],...['boom','bust','start','below'].map(k=>CATEGORIES.find(c=>c[0]===k))].map(([k,name])=>({key:'cat:'+k,label:name+' %',sub:oneSpot&&usual4?'UPS starters '+Math.round(usual(k))+'%':null,num:true,sortable:!past,lowFirst:k==='bust',group:g,band,csvColumns:[[name+' %',r=>r.four?halfUp(r.share4[k]):null],['Games',r=>r.four?.games??null]].slice(0,k==='top'?2:1),
     render:r=>{const t=r.four;if(!t)return noFigure(why);const at=place4(r,k),v=Math.round(r.share4[k])+'%';return h('span',{class:'mx-proj'+(t.few?' muted':''),title:[t.few?'Under '+plural(shareLeast(full,spanOf(r.p)),'game')+', so he isn’t ranked.':null,t.small?SMALL_WORDS:null].filter(Boolean).join(' ')||null},h('span',null,t.few?v:h('b',null,v),Place(at)),h('small',null,n(r,k)+' of '+t.games+(t.small&&!allSmall?', small':'')));}})));
    if(passers)list.push({key:'cat:t12',label:'Top-12 %',sub:'fixed place, any NFL QB',num:true,sortable:true,group:g,band,csvColumns:[['Top-12 %',r=>r.twelve?halfUp(r.twelve.share):null]],
     render:r=>{const t=r.twelve;if(!t)return noFigure(why);const v=Math.round(t.share)+'%';return h('span',{class:'mx-proj'+(t.few?' muted':''),title:[t.few?'Under '+plural(shareLeast(full,spanOf(r.p)),'game')+', so he isn’t ranked.':null,t.small?SMALL_WORDS:null].filter(Boolean).join(' ')||null},h('span',null,t.few?v:h('b',null,v),Place(place4(r,'t12'))),h('small',null,t.top+' of '+t.games+(t.small&&!allSmall?', small':'')));}});}
   return list;});
  const held=made.filter(c=>c.hold).map(c=>({...c,band:''})),rest=made.filter(c=>!c.hold),byAverage=['ppg','ppgRank'].includes(cfg.sort.key);
  if(byAverage)held.reverse();   // the rank that matches the order comes first
  return [{key:'compare',label:h('span',{class:'sr-only'},'Compare'),hold:true,band:'',render:pick},...held,{key:'name',label:'Player',band:'',id0:true,sortable:true,csvColumns:[['Player',r=>playerName(r.p)],['Pos',r=>positionText(r.p)],['NFL team',r=>r.p.team??(r.p.noTeam?'No NFL team':null)]],render:nameCell},
   {key:'team',label:past?'UPS now':'UPS team',band:rest[0]?.band??'',sortable:true,csv:r=>r.p.franchiseId?franchiseById(r.p.franchiseId).name:r.p.known===false?null:'Free agent',render:r=>r.p.known===false?none('–'):r.p.franchiseId?TeamMark(r.p):none('none')},...rest];
 }
 const visible=()=>allColumns().filter(c=>!cfg.hidden.has(c.key)&&(!c.waits||cfg.groups.includes('waiting')));
 const sortLabel=key=>{const c=allColumns().find(x=>x.key===key);return c?(c.key.startsWith('pct:')?c.label+' percentile':c.label):null;};
 // ---- the table
 const out=h('div',{class:'fo-results'}),count_=h('p',{role:'status',class:'st-foot',tabindex:'-1'}),more=h('div',{class:'player-more'}),legend=h('div'),marks=h('div',{class:'st-foot'});
 // The spot MFL lists: this season only, because a past season's saved scores keep the UPS position alone.
 const spots=past?[]:listedFor(pos),listed=spots.includes(filters.listed)?filters.listed:'all',atSpot=r=>listed==='all'||r.p.rawPos===listed;
 const passes=r=>cfg.where.every(w=>{const v=valueFor(w.key)(r);return v!==null&&v>=w.least-1e-9;});
 const byTeam=r=>filters.team==='all'||(filters.team==='free'?!r.p.franchiseId&&r.p.known!==false:r.p.franchiseId===filters.team);
 // sorted by a figure a game, those under the minimum have no place, so they come after everyone who has one
 const ranksLast=(list,key)=>{const has=key==='ppg'?r=>r.games>=index.ppgMinimum:key.startsWith('s:')&&reader?r=>reader.enough(r.p.id,key):use.some(c=>c.key===key&&c.perGame)?r=>r.games>=index.ppgMinimum:null;return has?[...list.filter(has),...list.filter(r=>!has(r))]:list;};
 function draw(){
  const by=orderNow(),columns=visible(),pool=shownOf(any,index),filtered=pool.filter(r=>passes(r)&&atSpot(r)&&byTeam(r)&&matchesPlayer(r.p,filters.query)),list=matching=ranksLast(sortLines(filtered,by.key.startsWith('cat:')?{...by,ties:TIES_4}:by),by.key),rows=list.slice(0,shown);kept.put({shown});
  const sortName=sortLabel(by.key),tiesOn={ppg:'ppgRank',ppgRank:'ppgRank',points:'pointsRank',pointsRank:'pointsRank'}[by.key],shared=tiesOn?[...new Set(list.filter(r=>r.p[tiesOn]&&ties(r.p,tiesOn).length>1).map(r=>'T-'+r.p[tiesOn].rank))]:[],why=[listed!=='all'?'MFL lists as '+listed:null,cfg.where.length?'match '+cfg.where.map(whereText).join(' and '):null,filters.team!=='all'?(filters.team==='free'?'are free agents':'are on '+franchiseById(filters.team).name):null,filters.query?'match “'+filters.query+'”':null].filter(Boolean);
  out.replaceChildren(rows.length?Grid({caption:'Player stats, '+who,tableClass:'st-ledger',columns:columns.map(c=>c.key==='ppg'?{...c,render:r=>ppgCell(r,rows.indexOf(r),rows.length)}:c).map(c=>c.sortable?{...c,sortValue:()=>0}:c),rows,sort:columns.some(c=>c.key===by.key)?by:null,mineKey:mine,
   onSort:s=>{cfg.sort={...s,...(cfg.sort.then&&cfg.sort.then.key!==s.key?{then:cfg.sort.then}:{})};shown=PAGE_SIZE;draw();out.querySelector('.sortbtn[data-k="'+s.key+'"]')?.focus();}}):h('p',{class:'muted'},'No players match.'));
  const showAll=h('button',{type:'button',class:'linklike',on:{click:()=>{showEveryone();cfg.where=[];filters.team='all';filters.query='';filters.listed='all';redraw();}}},'Show all '+any.length);
  count_.replaceChildren(...[h('span',null,h('b',null,rows.length?'Rows 1–'+rows.length+' of '+list.length+' shown':'No players match'),sortName?' · sorted by '+sortName+(by.then?', then '+sortLabel(by.then.key):''):''),why.length?h('span',null,'the '+list.length+' that '+why.join(' and ')+', from the '+pool.length+({yes:' that meet the '+index.ppgMinimum+'-week minimum',under:' under the '+index.ppgMinimum+'-week minimum',all:' with an MFL score'})[showing()]+'; hiding rows never changes a rank'):null,
   leftOut(any,index)?h('span',null,leftOut(any,index)):null,
   shared.length?h('span',null,'Exact ties share a rank ('+shared.slice(0,3).join(', ')+(shared.length>3?' and '+(shared.length-3)+' more':'')+'); equal-looking values don’t'):null].filter(Boolean));
  more.replaceChildren(...[list.length>rows.length?h('button',{type:'button',class:'ubtn sm',on:{click:()=>{const from=shown;shown+=PAGE_SIZE;draw();out.querySelectorAll('tbody tr')[from]?.querySelector('.fo-player')?.focus();}}},'Show '+Math.min(PAGE_SIZE,list.length-rows.length)+' more'):null,list.length<any.length?showAll:null].filter(Boolean));
  legend.replaceChildren(...(columns.some(c=>c.key==='strip')?[FinishLegend(filters.numbers)]:[]),...(columns.some(c=>c.group==='redzone')?[note(RED_ZONE_NOTE+' The share is of the rushes his team started inside the 20. '+SHARE_NOTE+' Under '+TEAM_LEAST+' it is two counts with no percent.')]:[]),...(columns.some(c=>c.group==='xfp')?[note([...XFP_MEANS.map(([k,t])=>k+': '+t),...expectedNotes(positions,index)].join(' '))]:[]));
  const flagged=columns.some(c=>c.key==='ppg')?rows.filter(r=>changes.has(r.p.id)):[];
  marks.replaceChildren(...[h('span',null,'Highlighted rows: '+franchiseById(franchiseId).name),h('span',{class:'st-wide'},'Checkbox, ranks and player stay put when the table scrolls sideways'),flagged.length?h('span',null,h('span',{class:'st-changed is-key','aria-hidden':'true'},'c'),' MFL changed this score after it was first published · ',h('a',{class:'ulink',href:sectionHref('statistics','Stat corrections')},'Stat corrections')):null].filter(Boolean));
  // the least a rate needs, only while a column has one
  const rates=columns.some(c=>c.key.startsWith('s:')&&any.some(r=>{const s=reader?.sample(r.p.id,c.key);return s&&s.field===RATE_LEAST[r.p.pos]?.field;}));if(rates!==Boolean(rateSpot.firstChild))rateSpot.replaceChildren(...(rates?[RateMinimum({weeks:covers,positions,redraw})]:[]));
  filterLine();sync();
 }
 const keep=fn=>{fn();shown=PAGE_SIZE;draw();};
 // ---- number filters: each hides rows and never changes a rank
 const chosen=filterChoices(pos),nameOf=key=>chosen.find(c=>c[0]===key)?.[1]??key,whereText=w=>nameOf(w.key)+' ≥ '+w.least,line=h('div',{class:'st-filters'}),rateSpot=h('span');let asking=null;
 const valueFor=key=>key==='points'||key==='ppg'?r=>r.p[key]:key.startsWith('u:')?r=>r.use[key]??null:r=>r[key]??null;
 const team=h('select',{id:'stats-team',on:{change:e=>keep(()=>{filters.team=e.target.value;})}},[['all','All'],...SIM_FRANCHISES.map(f=>[f.id,f.name]),['free','Free agents']].map(([v,t])=>h('option',{value:v,selected:v===filters.team},t)));
 const search=h('input',{id:'stats-search',type:'search',value:filters.query,placeholder:'Name, team',on:{input:e=>keep(()=>{filters.query=e.target.value;})}}),numbers=h('div',{class:'st-chips',role:'group','aria-label':'Number filters'});
 line.append(numbers,h('span',{class:'st-spring'}),...(spots.length?[choice('stats-listed','Listed by MFL as',[['all','Any'],...spots.map(s=>[s,s])],listed,v=>{filters.listed=v;redraw('stats-listed');})]:[]),h('label',{class:'st-choice',for:'stats-team'},h('small',null,'UPS team'),team),h('label',{class:'st-choice',for:'stats-search'},h('small',null,'Player'),search));
 function filterLine(){
  if(numbers.contains(document.activeElement)&&document.activeElement.matches('input'))return;
  const active=cfg.where.map(w=>h('button',{type:'button',class:'st-filter is-on','aria-label':'Remove '+whereText(w),on:{click:()=>{keep(()=>{cfg.where=cfg.where.filter(x=>x!==w);});numbers.querySelector('button')?.focus();}}},whereText(w)+' ✕'));
  const ask=([key,label])=>{const input=h('input',{type:'number',step:'any',id:'stats-least','aria-label':label+', at least'}),put=()=>{const v=input.value.trim()===''?NaN:Number(input.value);if(!Number.isFinite(v)){input.focus();return;}asking=null;input.blur();keep(()=>{cfg.where=[...cfg.where,{key,least:v}];});numbers.querySelector('.is-on:last-of-type')?.focus();};
   input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();put();}if(e.key==='Escape'){e.stopPropagation();asking=null;input.blur();filterLine();numbers.querySelector('[data-add="'+key+'"]')?.focus();}});
   return h('span',{class:'st-ask'},label+' ≥ ',input,h('button',{type:'button',class:'ubtn sm',on:{click:put}},'Set'));};
  numbers.replaceChildren(h('span',null,h('b',null,active.length?'Filters:':'Filters: none')),...active,h('span',{class:'muted'},'· add:'),...chosen.filter(([k])=>!cfg.where.some(w=>w.key===k)&&(box||!k.startsWith('u:'))).map(c=>asking===c[0]?ask(c):h('button',{type:'button',class:'st-filter',dataset:{add:c[0]},on:{click:()=>{asking=c[0];filterLine();numbers.querySelector('#stats-least')?.focus();}}},c[1])),
   ...withheldFilters(pos).map(t=>h('span',{class:'st-withheld'},h('s',null,t),stateWord('review'))));
 }
 // ---- the column menu
 const wordOf=g=>({ups:'Production',use:isDefense(pos)?'Defense':isKicking(pos)?'Kicking':'Usage',weekly:'Weekly',steady:'Consistency',range:'High and low',percentile:'Percentile',redzone:'Red zone',xfp:'Expected points'})[g]??(g.startsWith('box:')?plain(g.slice(4)):null);
 const columnsLabel=()=>{const words=cfg.groups.map(wordOf).filter(Boolean),list=words.includes('Defense')&&words.length===2||words.includes('Consistency')&&words.length===2?words.slice(1):words;return (list.length>3?list.slice(0,3).join(' · ')+' · +'+(list.length-3):list.join(' · ')||'Names only')+(cfg.hidden.size&&cfg.name!=='Consistency'?' · '+cfg.hidden.size+' hidden':'');};
 const spot={all:'Every position',QB:'Quarterbacks',RB:'Running backs',WR:'Receivers',TE:'Tight ends',PK:'Kickers',PN:'Punters',DL:'Defensive line',LB:'Linebackers',DB:'Defensive backs','Flex-O':'Flex·O','Flex-IDP':'Flex·IDP'}[pos];
 const cols=menu(labeled('Columns',columnsLabel())),panel=cols.querySelector('.fo-menu-box');cols.querySelector('summary').id='stats-columns';cols.classList.add('st-columns');
 let dragged=null;
 /** The order on screen, never by a column nobody can see. A season without that column falls back for as long as it is on screen; the order that was chosen or saved is kept for the others. */
 function orderNow(){
  const seen=new Set(visible().map(c=>c.key)),{then,...first}=cfg.sort;if(seen.has(first.key))return then&&seen.has(then.key)?cfg.sort:first;
  const key=visible().find(x=>['points','ppg','pointsRank'].includes(x.key))?.key;return key?{key,dir:key==='pointsRank'?'asc':'desc'}:{key:'name',dir:'asc'};}
 function changed(focus){cfg.name=cfg.name==='Standard'||cfg.name==='Consistency'?'Changed':cfg.name;cols.querySelector('.st-chosen').textContent=columnsLabel();saved.querySelector('.st-chosen').textContent=cfg.name;cfg.sort=orderNow();
  draw();fill();if(focus)panel.querySelector(focus)?.focus();}
 function move(g,by){const at=cfg.groups.indexOf(g),to=at+by;if(to<0||to>=cfg.groups.length)return;cfg.groups=cfg.groups.toSpliced(at,1).toSpliced(to,0,g);changed('[data-move="'+CSS.escape(g+by)+'"]:not(:disabled),[data-group="'+CSS.escape(g)+'"] input');}
 function item(g,title,sub,state='shown'){
  const at=cfg.groups.indexOf(g),on=at>=0,arrow=(by,sign,word)=>h('button',{type:'button',class:'st-move','data-move':g+by,disabled:at+by<0||at+by>=cfg.groups.length,'aria-label':'Move '+title+' '+word,on:{click:()=>move(g,by)}},sign);
  const node=h('div',{class:'st-item'+(on?' is-on':''),draggable:on?'true':null,dataset:{group:g},on:{dragstart:()=>{dragged=g;},dragover:e=>{if(dragged&&dragged!==g&&on)e.preventDefault();},drop:e=>{e.preventDefault();if(!dragged)return;const list=cfg.groups.filter(x=>x!==dragged);list.splice(cfg.groups.indexOf(g),0,dragged);cfg.groups=list;dragged=null;changed();}}},
   h('label',null,h('input',{type:'checkbox',checked:on,on:{change:e=>{cfg.groups=e.target.checked?[...cfg.groups,g]:cfg.groups.filter(x=>x!==g);changed('[data-group="'+CSS.escape(g)+'"] input');}}}),h('span',null,title,sub?h('small',null,sub):null)),on?h('span',{class:'st-moves'},arrow(-1,'↑','earlier'),arrow(1,'↓','later')):null,stateWord(state));
  return node;
 }
 const off=(title,sub,state)=>h('div',{class:'st-item'},h('label',null,h('input',{type:'checkbox',disabled:true}),h('span',null,title,h('small',null,sub))),stateWord(state));
 function fill(){
  const singles=allColumns().filter(c=>!['compare','name',...XFP_KEYS].includes(c.key)&&!c.waits),opened=panel.querySelector('.st-singles')?.open??false;
  const usePlain=use.map(c=>c.name.toLowerCase().replace(/\/g\b/,'/G').replace(/\btd\b/g,'TD').replace(/\btfl\b/,'TFL').replace(/\bint\b/,'INT').replace(/\bqb\b/,'QB').replace(/\bpd\b/,'PD').replace(/\bff\b/,'FF').replace(/\bfg\b/,'FG').replace(/\bxp\b/,'XP')).join(', ');
  panel.replaceChildren(...[h('p',{class:'st-menu-h'},h('b',null,'Columns'),h('small',null,spot+' · drag, or use the arrows, to reorder')),
   segment('Start from',[['Standard','Standard'],['Consistency','Consistency']],cfg.name,v=>{setConfig(pos,v==='Standard'?standard(pos):steady());redraw('stats-columns');}),
   h('p',{class:'st-menu-g'},'UPS scoring'),item('ups','Ranks, G, points, PPG, points per week'),item('weekly','Weekly finish, top-12 and top-24 weeks'),item('range','High and low week'),...(hasXfp?[item('xfp','Expected points','Comparable PPG, xFP and +/-, always together')]:[]),item('steady','Consistency','Median finish, weeks under 10 points, spread'),item('percentile','Percentile at the position','The share of players who meet the minimum with this figure or less'),
   ...(use.length&&book?[h('p',{class:'st-menu-g'},'NFL box score (nflverse)'),box?item('use',usePlain[0].toUpperCase()+usePlain.slice(1)):h('p',{class:'muted cap'},'Football stats for '+index.season+' cover its whole regular season only. Choose Regular season to see them.'),
     ...(zoned?[item('redzone','Red-zone rushing','Rush in 20, 10 and 5, touchdowns, and his share of the team’s')]:[]),
     ...(box?[...families.map(g=>item('box:'+g,plain(g),'Every figure, each with its rank at the position')),segment('Show those as',[['total','Totals'],['game','Per NFL game']],filters.each,v=>{filters.each=v;redraw('stats-columns');})]:[])]:[]),
   ...(pos==='all'?[h('p',{class:'muted cap'},'Pick a position to see its football stats: targets, rush attempts, tackles and more.')]:
    [h('p',{class:'st-menu-g'},'Held or not stored'),...(isDefense(pos)?[off('Pressures, missed tackles',WAITING.pressure.why,'held'),off('Safeties, blocked kicks',WAITING.safety.why,'stored'),off('Defensive snap share',WAITING.snap.why,'review')]:isKicking(pos)?[]:[off('Snap share',WAITING.snap.why,'review')]),
     isKicking(pos)?null:item('waiting','Show them as empty columns','Until their figures are available','na')]),
   h('details',{class:'st-singles',open:opened},h('summary',null,'Single columns'),h('div',{class:'st-checks',role:'group','aria-label':'Columns to show'},singles.map(c=>h('label',{class:'fo-display-option'},h('input',{type:'checkbox','data-one':c.key,checked:!cfg.hidden.has(c.key),on:{change:e=>{if(e.target.checked)cfg.hidden.delete(c.key);else cfg.hidden.add(c.key);changed('[data-one="'+CSS.escape(c.key)+'"]');}}}),c.label+(c.sub&&typeof c.sub==='string'?' ('+c.sub+')':''))))),
   h('p',{class:'st-menu-g'},'Order'),h('p',{class:'muted cap'},'Select a column heading to sort by it. Equal values then follow a second column.'),
   choice('stats-then','Then by',[['','Name'],...visible().filter(c=>c.sortable&&c.key!==cfg.sort.key&&c.key!=='name').map(c=>[c.key,sortLabel(c.key)])],cfg.sort.then?.key??'',v=>{cfg.sort={key:cfg.sort.key,dir:cfg.sort.dir,...(v?{then:{key:v,dir:/Rank$/.test(v)||v==='team'?'asc':'desc'}}:{})};changed('#stats-then');}),
   cfg.sort.then?segment('Second column',[['desc','High to low'],['asc','Low to high']],cfg.sort.then.dir,v=>{cfg.sort={...cfg.sort,then:{...cfg.sort.then,dir:v}};changed('[aria-label="Second column"] [data-value="'+v+'"]');}):null,
   h('p',{class:'st-menu-g'},'This configuration'),h('div',{class:'st-item'},h('span',null,'Save as my view',h('small',null,'Kept in this browser only, private to you')),h('button',{type:'button',class:'ubtn sm',on:{click:()=>{cols.open=false;saved.ask();}}},'Save'))].filter(Boolean));
 }
 const saved=SavedMenu({franchiseId,current:cfg.name,standard:()=>{filters.period={kind:'regular'};filters.season=null;filters.vs=null;filters.byWeek=false;filters.team='all';filters.query='';filters.minimum=true;filters.under=false;filters.least=null;filters.part=1;showStandard();redraw('stats-views');},use:applyView,
  capture:()=>({section:'Player stats',...captured(),groups:[...cfg.groups],where:cfg.where.map(w=>({...w})),hidden:[...cfg.hidden],sort:structuredClone(cfg.sort)}),describe:describeView(full)});
 const save=ExportMenu(()=>{
  const covers=periodLabel(index,recent?{kind:'games'}:filters.period),filtered=[pos==='all'?null:pos,listed==='all'?null:'MFL lists as '+listed,filters.team==='all'?null:filters.team==='free'?'Free agents':franchiseById(filters.team).name,filters.query?'Search: '+filters.query:null,...cfg.where.map(whereText),minimumWords(index)].filter(Boolean),columns=visible().map(c=>c.csvName?{...c,label:c.csvName}:c);
  const football=book&&columns.some(c=>/^[us]:/.test(c.key)||c.key==='nfl');
  download('ups-statistics-'+(past?index.season+'-':'')+'player-stats-weeks-'+index.from+'-'+index.to+'.csv',csvText(exportRows({title:['UPS Statistics','Player stats',index.season,covers,...filtered].join(' · '),asOf:past?archiveSource(book):[stamp,freeAgentScores(index)].filter(Boolean).join(' · '),columns,rows:matching,...(football?{about:'UPS points from MFL. '+boxSource(book)+(columns.some(c=>c.key.startsWith('s:'))?' Those with a rank are '+(filters.each==='game'?GAME_WORDS:'totals')+'.':'')+' A blank is no score, no stat or no rank, never a zero.'}:{})})));
  announce('stats-export:'+Date.now(),'Exported '+plural(matching.length,'player')+'.');
 },()=>visible().filter(c=>c.waits).map(c=>c.label));
 fill();draw();
 // how many at each position UPS teams really started in a week; lineups are only here for the season being played
 const demand=past||recent?null:POSITIONS.map(k=>k+' '+(index.players.filter(p=>p.pos===k).reduce((n,p)=>n+p.lineups.slice(index.from-1,index.to).filter(l=>l?.started).length,0)/weeks).toFixed(1).replace(/\.0$/,'')).join(' · ');
 const ranksHelp=help('How ranks work',[['Pts rk','Everyone at the position with an MFL score, by total points.'],['PPG rk','Points divided by MFL score weeks, for players with a score in at least half the weeks'+(index.usualMinimum===undefined?': '+index.ppgMinimum+' here.':', or in the '+index.ppgMinimum+' you chose here. A choice changes this page only.')],['Ties','Exactly equal values share a place, written T-17, and the next place is skipped. Values that only look equal don’t tie: select a PPG to see it to four places.'],['Rates','Completion rate, yards a rush, catch rate and the like need enough chances to be ranked: so many a week, up to a ceiling. Under that a rate is gray, comes after the others and shows how many chances he had. “Rates need” lowers it on this page only.'],['Hiding rows','Filters, teams, Qualified and Not qualified hide rows. Nobody is ranked again. Changing the minimum does change who has a PPG rank.'],['What a game is',GAME_NOTE]]);
 return [positionBar(pos,v=>{carrySet(pos,v);filters.pos=v;redraw();},{all:true}),controls(PeriodMenu({index,book,change:redraw}),...QualifyControls({index,lines:any,redraw}),cols,saved,spring(),compare,save),line,
  about(h('span',null,h('b',null,any.length),' '+who+' with an MFL score · ',h('b',null,enough.length),' meet the minimum of '+index.ppgMinimum+' MFL score weeks'),ownMinimum(index)?h('span',null,ownMinimum(index,cfg.groups.includes('steady'))):null,oneSpot?'Pts rk covers all '+any.length+'; PPG rk covers the '+enough.length+'; hiding rows never re-ranks':'Ranks are at each player’s own position; hiding rows never re-ranks',rateSpot,ranksHelp),
  out,h('div',{class:'st-about st-count'},count_,more),h('div',{class:'st-about'},marks),legend,
  ...(cfg.groups.includes('steady')?[h('div',{class:'st-cols'},sectionBox('Boom to bust',note('Every game he played is in exactly one of four parts. Boom: the top quarter of the startable places at the position that week. Startable only: the rest of them. Below starter level: under that line, with at least half the points of the last startable score. Bust: less than half. Startable is those two together. The weeks are totals: they grow with the games he played, so they are never ranked. A share is ranked with games in at least half the regular-season weeks shown, rounded up, or the number you chose; under that it is gray, with no place. A low bust share is the better one. Under seven games it is a small sample: what happened, not a pattern yet. What a week was never changes with the weeks you pick. It isn’t a grade or a forecast.'+(pos==='QB'?' Top-12 is a figure of its own: a week among the top 12 NFL quarterbacks, whoever UPS teams started. One big week can count in Boom, Startable and Top-12, so never add them.':'')))),demand===null?null:about('Observed starting demand, '+index.season+' (a fact, not a tier threshold): starters a week in '+weeksText(index.from,index.to)+' · '+demand)].filter(Boolean):[]),
  h('div',{class:'st-notes'},spots.length?note('MFL lists each player today as an end (DE), tackle (DT), linebacker (LB), cornerback (CB) or safety (S). MFL doesn’t say which linebackers rush from the edge. Choosing one hides rows; ranks still compare every '+(pos==='Flex-IDP'?'player at the UPS position':pos)+'.'):past&&listedFor(pos).length?note('Past seasons keep the UPS position only, so DE, DT, CB and S can’t be picked for '+index.season+'.'):null,recent?note('Each player’s last '+index.games+' scored weeks, whenever they were, so two players’ weeks can differ.'):null,box&&box.through<index.to?note('Football stats run through Week '+box.through+'. Points here run through Week '+index.to+'.'):null,unmatched?note((unmatched===1?'1 player has':unmatched+' players have')+' UPS points in a week whose NFL statistics aren’t saved. Those weeks are left out of figures a game, never read as 0.'):null,cfg.groups.some(g=>g.startsWith('box:'))?note('The small number is the rank at the position. '+(filters.each==='game'?index.usualMinimum===undefined?'Per-game ranks need a game in at least half the weeks.':'Per-game ranks need '+plural(index.ppgMinimum,'game')+', the minimum you chose.':'')+' A gray rate comes from too few chances to be ranked; under it is how many he had, of how many it needs.'):null,
   book&&!box&&positions.length?note('Football stats for '+index.season+' cover its whole regular season only. Choose Regular season to see them.'):null,past?note(archiveSource(book)+' Teams are the ones that have each player now. '+index.season+' used that season’s scoring rules. A dash means MFL doesn’t list the player today.'):null,index.basis!=='everyone'||index.missing?note([rankNote(index),freeAgentScores(index)].filter(Boolean).join(' ')):null),freshness(full,book)];
}
export const captured=()=>({pos:filters.pos,team:filters.team,minimum:filters.minimum,under:filters.under,least:filters.least,part:filters.part,period:filters.period,season:filters.season,vs:filters.vs,byWeek:filters.byWeek,each:filters.each,listed:filters.listed});
export const describeView=full=>v=>[v.season??null,v.byWeek||v.section==='Week by week'?'By week':v.section,periodLabel(full,v.period)].filter(Boolean).join(' · ');
