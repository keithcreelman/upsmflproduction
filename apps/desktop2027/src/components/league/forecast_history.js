// League › Standings › Forecast history: every forecast the league saved this season, as it was, beside what happened. A missing one is named and never rebuilt.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {TIERS} from '../../core/tier.js';
import {dateLabel,dateTimeLabel,EN_DASH} from '../../format/index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {fname} from './season_model.js';
import {Mark,Panel,pairs,Ruled} from './parts.js';
const LAST=14;                                      // the last regular-season week: a forecast can be saved after each one
const share=n=>n==null?EN_DASH:n===1?'1.000':n.toFixed(3).slice(1);
const ord=n=>n+({1:'st',2:'nd',3:'rd'}[n]??'th');
/** One decimal, as it was saved. Only a result that never came up says 0%, and only one that always did says 100%. */
export const chance=v=>v===0?'0%':v===1?'100%':v<.001?'<0.1%':v>.999?'>99.9%':(v*100).toFixed(1)+'%';
export const savedLabel=s=>s.through?'Week '+s.through:'Preseason';
/** The last week a forecast had results for. The preseason one had none. */
export const weeksKnown=s=>s.through?s.through:0;
const at=s=>Date.parse(s.madeAt);
/** How close one saved forecast came: teams called on the right side of 50%, and the average squared miss (a coin flip scores 0.250). */
export function calledRight(saved,made){
 const rows=saved.rows.map(r=>({p:r.playoffs,hit:made.has(r.franchiseId)}));
 return {right:rows.filter(r=>r.hit===(r.p>=.5)).length,of:rows.length,brier:rows.reduce((n,r)=>n+(r.p-(r.hit?1:0))**2,0)/rows.length};
}
/** The saved forecasts whose count was checked independently, with the figures that check found: through is the last week the forecast had, 0 for the preseason one. Every other forecast says it isn't verified. */
export const ACCURACY_CHECKED=Object.freeze([{through:0,right:9,of:12,brier:'0.173'},{through:11,right:12,of:12,brier:'0.014'}].map(Object.freeze));
/** What the count means: which side of 50% each team was on, against who made the playoffs. It says nothing about seeds. null unless this forecast was checked and still gives the checked figures. */
export function accuracyOf(saved,made){
 const checked=ACCURACY_CHECKED.find(c=>c.through===weeksKnown(saved));if(!checked||!made)return null;
 const r=calledRight(saved,made);return r.right===checked.right&&r.of===checked.of&&r.brier.toFixed(3)===checked.brier?{text:r.right+' of '+r.of+' teams on the right side of 50% to make the playoffs',brier:checked.brier}:null;
}
const closeness=(saved,made)=>{const a=accuracyOf(saved,made);return a?[a.text+' ',Mark('calculated'),h('small',null,'Brier score '+a.brier)]:'Not verified';};
/** seeds: [{franchiseId, seed}] once the field is set by MFL, else null. */
export function ForecastHistory({forecasts,state,set,me,seeds=null}){
 const saved=forecasts.saved,first=saved.find(s=>!s.through)??saved[0],later=saved.filter(s=>s!==first),picked=later.find(s=>String(s.through)===String(state.forecast))??saved.at(-1),last=saved.at(-1),have=new Map(saved.map(s=>[s.through,s]));
 const made=seeds&&new Set(seeds.filter(r=>/^\d/.test(String(r.seed))).map(r=>r.franchiseId)),seedOf=id=>String(seeds.find(r=>r.franchiseId===id).seed),scored=[...new Set([first,picked])];
 const row=(s,id)=>s.rows.find(r=>r.franchiseId===id),rows=picked.rows.map(r=>({franchiseId:r.franchiseId,was:row(first,r.franchiseId),now:r,order:seeds?picked.rows.length&&seeds.findIndex(x=>x.franchiseId===r.franchiseId):0}));
 const team={key:'franchiseId',label:'Franchise',id0:true,sortable:true,sortValue:r=>fname(r.franchiseId),render:r=>FranchiseCell({franchise:franchiseById(r.franchiseId)})},mineKey=r=>r.franchiseId===me;
 const weeks=[0,...Array.from({length:LAST},(_,i)=>i+1)];
 const spread=(key,name,caption)=>DataTable({caption,tableClass:'hs-places',rows:picked.rows.slice().sort((a,b)=>b.title-a.title||b.playoffs-a.playoffs),mineKey,columns:[{...team,sortable:false},...Array.from({length:12},(_,i)=>({key:'p'+i,label:name(i),num:true,render:r=>r[key][i]?chance(r[key][i]):EN_DASH}))]});
 return h('div',{class:'hs fh',dataset:{tier:TIERS.verified.id}},
  h('div',{class:'lg-stats'},[['Saved forecasts',saved.length+' of '+(LAST+1),'Preseason and '+(saved.length-1)+' weeks'],['Latest forecast',savedLabel(last)+' · past','Calculated '+dateTimeLabel(at(last))+' · not current'],['Current forecast','None shown','Shown again once a new one is saved and checked'],['Model version','Not recorded','No saved forecast says which version made it']].map(([k,v,sub])=>h('div',null,h('small',null,k),h('strong',null,v),h('span',{class:'muted cap'},sub)))),
  h('h3',{class:'hs-sec'},'Forecasts this season ',Mark('simulated'),h('small',null,'filled = saved original · dashed = none saved; never rebuilt later')),
  h('ol',{class:'fh-line'},weeks.map(w=>{const s=have.get(w),name=w?'Wk '+w:'Pre',on=s&&s===picked;return h('li',{class:s?'is-saved':'is-missing'},s?h('button',{type:'button',id:'fh-'+w,'aria-pressed':String(Boolean(on)),disabled:s===first,on:{click:()=>set({forecast:w},'fh-'+w)}},h('b',null,name),h('small',null,dateLabel(at(s)))):[h('b',null,name),h('small',null,'Missing')]);}),h('li',{class:'is-final'},h('b',null,'Final'),h('small',null,'Week 17'))),
  h('div',{class:'lg-cols'},h('div',null,DataTable({caption:'Forecasts and what happened',tableClass:'fh-compare',sort:seeds?null:{key:'now',dir:'desc'},rows:rows.sort((a,b)=>a.order-b.order),mineKey,columns:[team,{key:'was',label:'Playoffs',sub:savedLabel(first).toLowerCase(),num:true,sortable:true,sortValue:r=>r.was.playoffs,render:r=>chance(r.was.playoffs)},{key:'now',label:'Playoffs',sub:savedLabel(picked),num:true,sortable:true,sortValue:r=>r.now.playoffs,render:r=>chance(r.now.playoffs)},
     ...(seeds?[{key:'happened',label:'What happened',render:r=>made.has(r.franchiseId)?[h('b',null,'Made it'),' · seed '+seedOf(r.franchiseId)]:'Hawktuah Bowl · '+seedOf(r.franchiseId)}]:[]),{key:'title0',label:'Title',sub:savedLabel(first).toLowerCase(),num:true,sortable:true,sortValue:r=>r.was.title,render:r=>chance(r.was.title)},{key:'title1',label:'Title',sub:savedLabel(picked),num:true,sortable:true,sortValue:r=>r.now.title,render:r=>chance(r.now.title)},...(seeds?[{key:'title',label:'Champion',render:r=>h('span',{class:'muted'},made.has(r.franchiseId)?'Decided Week 17':'Not in the title race')}]:[])]}),
    h('p',{class:'lg-legend'},Mark('simulated'),' each percentage is a saved original, shown as it was calculated ',seeds?[Mark('official'),' what happened, from MFL’s bracket']:null)),
   h('aside',{class:'hs-side'},made?Panel('How close it came',pairs([...scored.map(s=>['Playoff field, '+(s.through?savedLabel(s):'preseason'),closeness(s,made)]),['Champion','Decided Week 17']]),h('p',{class:'muted cap'},'A forecast’s count shows here once it has been checked. It covers who made the playoffs, not seeds. A Brier score is the average squared miss: 0 is perfect and calling every team 50% scores 0.250. Saved forecasts are never edited.')):null,
    Panel('About these forecasts',pairs([['Preseason',dateTimeLabel(at(first))],[savedLabel(picked),dateTimeLabel(at(picked))+' · results through '+savedLabel(picked)],['Seasons played out',picked.runs.toLocaleString('en-US')+' ('+savedLabel(picked)+')'],['Model version','Not recorded']])),
    Panel('Earlier seasons',h('p',null,h('b',null,forecasts.replay.from+EN_DASH+forecasts.replay.to+': no original forecasts are on record.'),' They’re listed as missing, not rebuilt. A replay of the preseason method on those seasons is a test of the method, not a forecast anyone saw then. In it, '+forecasts.replay.inRange+' of '+forecasts.replay.teamSeasons+' team seasons landed inside the likely range.')))),
  h('h3',{class:'hs-sec'},savedLabel(picked)+' forecast in full',h('small',null,'saved '+dateLabel(at(picked)))),DataTable({caption:'Forecast '+savedLabel(picked),sort:{key:'title',dir:'desc'},rows:picked.rows,mineKey,columns:[team,{key:'title',label:'Title',num:true,sortable:true,render:r=>h('b',null,chance(r.title))},{key:'playoffs',label:'Top six',num:true,sortable:true,render:r=>chance(r.playoffs)},{key:'division',label:'Division',num:true,sortable:true,render:r=>chance(r.division)},{key:'bye',label:'Round 1 bye',num:true,sortable:true,render:r=>chance(r.bye)},...(picked.through?[{key:'now',label:'All-Play % then',num:true,sortable:true,render:r=>share(r.now)}]:[]),{key:'ending',label:'Expected final All-Play %',num:true,sortable:true,render:r=>share(r.ending)},{key:'low',label:'Likely range',num:true,render:r=>share(r.low)+EN_DASH+share(r.high)}]}),
  picked.rows[0].finishes?h('details',{class:'po-how'},h('summary',null,'Chance of each final place'),spread('finishes',i=>ord(i+1),'Chance of each final place, '+savedLabel(picked)),h('p',{class:'hs-note'},'Final places are after the playoffs. 1st is the title.')):null,
  picked.rows[0].seeds?h('details',{class:'po-how'},h('summary',null,'Chance of each playoff seed'),spread('seeds',i=>i<6?String(i+1):'H'+(i-5),'Chance of each playoff seed, '+savedLabel(picked)),h('p',{class:'hs-note'},'Seeds 1 to 6 are the championship bracket. H1 to H6 are the Hawktuah Bowl. A dash means it never came up in that forecast.')):h('p',{class:'hs-note'},'Chances for each seed and place were saved from Week 7 on.'),
  h('h3',{class:'hs-sec'},fname(me)+', forecast by forecast'),Ruled({caption:fname(me)+' in every saved forecast',head:['Forecast','Saved',{label:'Championship bracket',num:true},{label:'Title',num:true},{label:'Expected final All-Play %',num:true}],rows:saved.map(s=>{const r=row(s,me);return {cells:[{node:savedLabel(s),head:true},dateLabel(at(s)),{node:chance(r.playoffs),num:true},{node:chance(r.title),num:true},{node:share(r.ending),num:true}]};})}),
  h('details',{class:'po-how',id:'fh-about'},h('summary',null,'About the forecast: how it works and how it has been checked'),h('ul',null,['Weeks already played were kept as they happened. The rest of the season was played out thousands of times from each team’s roster, projected points and injuries: '+picked.runs.toLocaleString('en-US')+' times in this one.','Each percentage is how often that result came up. A likely range covers the middle 80 of every 100.','The preseason version was checked against '+forecasts.replay.teamSeasons+' team seasons from '+forecasts.replay.from+EN_DASH+forecasts.replay.to+'. '+forecasts.replay.inRange+' of '+forecasts.replay.teamSeasons+' landed inside the likely range. A typical miss was '+forecasts.replay.miss+' points of All-Play %, against '+forecasts.replay.missEven+' for calling every team even.','The in-season version has not been checked that way.'].map(t=>h('li',null,t)))));
}
/** The latest saved forecast for one team, for its franchise page: [{saved, row}] of the first and the last. */
export const forecastEnds=(forecasts,id)=>[...new Set([forecasts.saved[0],forecasts.saved.at(-1)])].map(saved=>({saved,row:saved.rows.find(r=>r.franchiseId===id)}));
