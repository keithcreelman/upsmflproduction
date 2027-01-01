// Scoring accuracy, for the commissioner only: how often our own count of a player's points is MFL's final score, by position, by kind of scoring and by size of the
// difference, how long MFL takes, and every player's week that differs. Owners see one number, MFL's or the one on its way there, and never this page.
import {h} from '../../lib/dom.js';
import {StackTable} from '../draft/bits.js';
import {plural,snapshotDateLabel} from '../../format/index.js';
import {one} from '../game_day/bits.js';
import {SCORING_CHECKS,CHECKED,MFL_DELAY} from '../../data/scoring_checks.js';
import {SIZES} from '../../plays/accuracy.js';
import {CONFIRM_BY} from '../../plays/ledger.js';
import {provider} from '../../plays/provider.js';
import {LABEL} from '../../plays/words.js';
import {forgetWith} from './access.js';
import {H} from './parts.js';
const FIRST=12,fresh=()=>({season:SCORING_CHECKS[0].season,pos:'',why:'',all:false,kinds:false});let view=fresh();forgetWith(()=>{view=fresh();});
const num=n=>n.toLocaleString('en-US'),share=(a,b)=>b?(Math.floor(a/b*1000)/10).toFixed(1)+'%':'None',flip=n=>n.split(', ').reverse().join(' '),signed=d=>(d>0?'+':'−')+one(Math.abs(d));
const min=s=>s<60?plural(s,'second'):`${Math.floor(s/60)} min${s%60?` ${s%60} sec`:''}`;
/** Why a week differs, in the groups the filter offers. */
const GROUPS=[['','Every reason'],['read','We read a play differently'],['name','Two players share a short name'],['mfl','Only MFL differs']],groupOf=m=>m[6]===null?'mfl':m[6]==='name'?'name':'read';
const WHY=m=>m[6]===null?'The official play record gives our number too':m[6]==='name'?'A play was left out: two players in the game share his short name':LABEL[m[6]]+', read differently';
const stat=(k,v,sub)=>h('div',null,h('dt',null,k),h('dd',null,h('b',null,v),h('small',null,sub)));
const pick=(id,label,options,value,set)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field','data-no-record':'',on:{change:e=>set(e.target.value)}},options.map(([v,t])=>h('option',{value:v,selected:String(v)===String(value)},t))));
/** The names of the parts, for the rail. */
export const SCORING_PART=['Scoring accuracy','cm-scoring'];
export function ScoringAccuracy(again){
 const s=SCORING_CHECKS.find(x=>x.season===view.season)??SCORING_CHECKS[0],set=k=>v=>{view={...view,[k]:k==='season'?Number(v):v,...(k==='season'?{all:false}:{})};again();},left=s.misses.length,why=n=>s.misses.filter(m=>groupOf(m)===n).length;
 const list=s.misses.filter(m=>(!view.pos||m[3]===view.pos)&&(!view.why||groupOf(m)===view.why)),shown=view.all?list:list.slice(0,FIRST),kinds=Object.entries(s.kinds),off=kinds.filter(([,[n,right]])=>right<n).sort((a,b)=>a[1][1]/a[1][0]-b[1][1]/b[1][0]),kindRows=view.kinds?kinds:off.slice(0,FIRST);
 return [H('Scoring accuracy','cm-scoring'),h('p',null,'How often our own count of a player’s points is MFL’s final score. MFL’s score is always the official one. Showing MFL’s number never counts as a match here.'),
  h('div',{class:'filters'},pick('cm-sc-season','Season',SCORING_CHECKS.map(x=>[x.season,`${x.season}, Weeks 1 to ${x.through}`]),s.season,set('season'))),
  h('dl',{class:'cm-stats'},stat('Exactly right',share(s.all.exact,s.all.n),`${num(s.all.exact)} of ${num(s.all.n)} player weeks`),stat('Within a point',share(s.all.within,s.all.n),`${num(s.all.within)} of ${num(s.all.n)}`),
   stat('Differences',num(left),`${num(why('mfl'))} where only MFL differs`),stat('Official play file',share(s.file.exact,s.file.n),'The same check on the NFL’s official play file')),
  h('p',{class:'muted cap'},s.seen?'These games were also used to correct the count, so 2025 is the fairer test.':'The count had never read this season before the check.',` Counted ${snapshotDateLabel(CHECKED)} from the official play descriptions.`),
  h('h3',null,'By position'),StackTable({caption:`Our count beside MFL’s by position, ${s.season}`,tableClass:'ut-table',rows:Object.entries(s.pos).map(([pos,t])=>({pos,...t})).sort((a,b)=>a.exact/a.n-b.exact/b.n),columns:[{key:'pos',label:'Position',id0:true},{key:'n',label:'Player weeks',render:r=>num(r.n)},{key:'exact',label:'Exactly right',render:r=>`${share(r.exact,r.n)}, ${num(r.n-r.exact)} off`},{key:'within',label:'Within a point',render:r=>share(r.within,r.n)}]}),
  h('h3',null,'By size of the difference'),StackTable({caption:`Size of the difference, ${s.season}`,tableClass:'ut-table',rows:SIZES.map(([name],i)=>({name,n:s.sizes[i]})),columns:[{key:'name',label:'Difference',id0:true},{key:'n',label:'Player weeks',render:r=>num(r.n)},{key:'share',label:'Share',render:r=>r.n&&r.n/s.all.n<0.001?'Under 0.1%':share(r.n,s.all.n)}]}),
  h('h3',null,'By kind of scoring'),h('p',{class:'muted cap'},'Our count beside the official play file, for each kind of scoring in a player’s week. The least accurate come first.'),
  StackTable({caption:`Kinds of scoring, ${s.season}`,tableClass:'ut-table',rows:kindRows.map(([e,[n,right]])=>({name:LABEL[e]??e,n,right})),columns:[{key:'name',label:'Kind',id0:true},{key:'n',label:'Player weeks',render:r=>num(r.n)},{key:'right',label:'The same',render:r=>`${share(r.right,r.n)}, ${num(r.n-r.right)} off`}]}),
  h('button',{type:'button',class:'ubtn','data-fk':'cm-sc-kinds','aria-expanded':String(view.kinds),on:{click:()=>set('kinds')(!view.kinds)}},view.kinds?'Show the least accurate':`Show all ${kinds.length}`),
  h('h3',null,'How long MFL takes'),h('dl',{class:'ukv'},[['Half of plays shown within',min(MFL_DELAY.half)],['95 in 100 within',min(MFL_DELAY.most)],['The slowest',min(MFL_DELAY.last)],['Listed for review after',min(CONFIRM_BY)]].flatMap(([k,v])=>[h('dt',null,k),h('dd',null,v)])),h('p',{class:'muted cap'},`Measured on one game, ${snapshotDateLabel(MFL_DELAY.day)}, ${MFL_DELAY.n} players’ plays. Week 17 will give a fuller measure.`),
  h('h3',null,'Every difference'),h('div',{class:'filters'},pick('cm-sc-pos','Position',[['','Every position'],...Object.keys(s.pos).map(p=>[p,p])],view.pos,set('pos')),pick('cm-sc-why','Reason',GROUPS.map(([v,t])=>[v,v?`${t} (${why(v)})`:t]),view.why,set('why'))),
  list.length?StackTable({caption:`Player weeks that differ, ${s.season}`,tableClass:'ut-table',rows:shown,columns:[{key:'name',label:'Player',id0:true,render:m=>h('span',null,flip(m[2]),h('span',{class:'muted'},` ${m[3]} · Week ${m[0]}`))},{key:'ours',label:'Our count',render:m=>one(m[4])},{key:'mfl',label:'MFL',render:m=>one(m[5])},{key:'by',label:'Ours less MFL’s',render:m=>signed(m[4]-m[5])},{key:'why',label:'Why',render:WHY}]}):h('p',{class:'muted'},'None with these choices.'),
  list.length>shown.length?h('button',{type:'button',class:'ubtn','data-fk':'cm-sc-all',on:{click:()=>set('all')(true)}},`Show all ${list.length}`):null,
  h('h3',null,'This season, as it happens'),h('p',{class:provider()?null:'ut-off'},provider()?'Counted as games are played.':'Not counting. No live play feed is connected, so only MFL’s scores are shown and there is nothing of ours to check during games.'),
  h('p',null,'Once one is, each player’s week is kept three times and never written over: as his game ends, from the official play file after the games, and again after the league’s stat corrections.')];
}
