// The nomination page inside the auction room: everyone who hasn't been nominated, with last season's figures, whether he fills an open lineup spot, this team's
// own private target, whether it may go after him and why not, and what there is to read about him. Target prices, notes and saved views stay in this browser.
import {h} from '../lib/dom.js';
import {store} from '../core/store.js';
import {placeFor} from '../core/whose.js';
import {DataTable} from '../components/table/table.js';
import {FranchiseCell} from '../components/cell/cell.js';
import {Money} from '../components/money/money.js';
import {StatePanel} from '../components/state/state.js';
import {franchiseById} from '../data/sim_franchises.js';
import {searchKey} from '../data/player_index.js';
import {POSITIONS,plural,moneyExact} from '../format/index.js';
import {sectionHref} from '../components/kit/kit.js';
import {pick} from './room_kit.js';
import {pool,whyNotNominate} from './auction_model.js';
import {eligibility,opensFor,shortSpan} from './auction_facts.js';
import {SectionHead,AtMost,rangeOf,dayAndTime,dayName} from './auction_parts.js';
const FIRST=16,MORE=25,muted=t=>h('span',{class:'muted'},t),dash=text=>h('span',{class:'muted'},h('span',{'aria-hidden':'true'},'–'),h('span',{class:'sr-only'},text));
export const poolState=()=>({pos:'all',star:false,fills:false,query:'',sort:{key:'ppg',dir:'desc'},shown:FIRST,chosen:null,view:''});
/** Views this owner named: {name, pos, star, fills, sort}. Kept beside their target prices, for them alone. */
export function savedViews(team){
 const place=placeFor(store,team),key=place.key('auctionplan.'+team+'.views'),all=()=>{const v=place.store.get(key,[]);return Array.isArray(v)?v.filter(x=>x&&typeof x.name==='string'):[];};
 return {all,save(v){place.store.set(key,[...all().filter(x=>x.name!==v.name),v].slice(-12));},drop(name){place.store.set(key,all().filter(x=>x.name!==name));}};
}
/** One row for each player nobody has nominated, with what the page can say about him. */
export function poolRows(c){
 const m=c.model;return pool(m,{replay:c.data,who:c.who}).map(p=>{const s=c.stats.of(p.id),past=c.faa?null:c.rookie(p.id);return {...p,ppg:s?.ppg??null,games:s?.games??null,rank:s?.rank??null,opens:c.faa?opensFor(m.me.stand,p.pos):'',target:c.plan.get(p.id)?.target??null,may:eligibility(m,c.data,p.id),starred:c.watch.has(p.id),past};});
}
const VALUE={ppg:r=>r.ppg,games:r=>r.games,rank:r=>r.rank?Number(r.rank.replace(/\D/g,'')):null,name:r=>r.name,target:r=>r.target,opens:r=>r.opens||null,may:r=>r.may.state,salary:r=>r.past?.salary??null,slot:r=>r.past?.slot??null,from:r=>r.past?.from?franchiseById(r.past.from).name:null};
export function sortRows(rows,{key,dir}){
 const v=VALUE[key]??VALUE.ppg,sign=dir==='desc'?-1:1;
 return rows.slice().sort((a,b)=>{const x=v(a),y=v(b);return x===y||x===null&&y===null?a.name.localeCompare(b.name):x===null?1:y===null?-1:(typeof x==='string'?x.localeCompare(y):x-y)*sign;});
}
const Eligible=(c,r,closed)=>r.may.state==='yes'?['Eligible',!closed&&c.startText(r.id,true)?h('small',{class:'ar-why'},c.startText(r.id,true)):null]:r.may.state==='no'?h('span',{class:'ar-why'},'Not eligible: you released him'):h('span',{class:'ar-why'},'Ask the commissioner first');
/** Why nobody can be nominated right now, whoever he is. null when the window is open for this team. */
export const closedWhy=c=>c.room.lostAt!==null?'The board isn’t up to date. '+c.staleText:whyNotNominate(c.model,{replay:c.data,player:null,who:c.who});
/** → [the page's main part, its side part] */
export function NominatePage(c){
 const m=c.model,s=c.room.pool,all=poolRows(c),w=m.window,closed=closedWhy(c),views=savedViews(c.team),redraw=()=>c.paint(true),set=x=>{Object.assign(s,x,{shown:FIRST});if(!('view' in x))s.view='';redraw();};
 const list=sortRows(all.filter(r=>(s.pos==='all'||r.pos===s.pos)&&(!s.star||r.starred)&&(!s.fills||!!r.opens)&&(!s.query||searchKey(r.name).includes(s.query))),s.sort);
 const page=list.slice(0,s.shown),chosen=all.find(r=>r.id===s.chosen)??page[0]??null,hidden=c.room.hidden;s.now=chosen?.id??null;
 const last=m.event.lastNominationDay,banner=h('p',{class:'ar-banner'},c.faa?[h('b',null,w.key?'Nominations: '+(w.most===Infinity?m.me.used+' made today.':m.me.used+' of '+w.most+' made today.'):w.phase==='before'?'Nominations haven’t opened.':'Nominations are closed.'),' ',w.phase==='open'?'Your next nomination window opens at midnight ET ('+shortSpan(w.to-m.now)+'). ':w.phase==='before'?'They open '+dayAndTime(w.next)+'. ':'',c.live?'':'Nominations made on Classic MFL count too. ',last&&w.phase!=='over'?'Final nomination day '+dayName(last)+': the maximum is waived.':'']
  :[h('b',null,w.key?'Window '+w.number+' of '+c.rules.windows+': '+(m.me.used?'your nomination is made.':'your nomination is open.'):w.phase==='before'?'Nominations haven’t opened.':'Nominations are closed.'),' ',w.key?'It ends '+dayAndTime(w.to)+' ('+shortSpan(w.to-m.now)+'). ':'','At most one in each window, optional, no fine.']);
 const pill=(name,text,on,change)=>h('button',{type:'button',class:'ubtn sm','data-fk':'pool:'+name,'aria-pressed':String(on),on:{click:change}},text);
 const naming=h('input',{id:'lr-view-name',class:'field',type:'text',maxlength:30,placeholder:'Name this view',autocomplete:'off','data-no-record':'','aria-label':'Name for this view'});
 const saved=h('details',{class:'ar-menu'},h('summary',{class:'ubtn sm','data-fk':'pool:views'},'Saved views'+(s.view?': '+s.view:'')),h('div',{class:'ar-menu-in'},views.all().length?h('ul',null,views.all().map(v=>h('li',null,h('button',{type:'button',class:'linklike','data-fk':'view:'+v.name,on:{click:()=>set({pos:v.pos??'all',star:!!v.star,fills:!!v.fills,sort:v.sort??s.sort,query:'',view:v.name})}},v.name),h('button',{type:'button',class:'ubtn sm','data-fk':'drop:'+v.name,'aria-label':'Delete the view '+v.name,on:{click:()=>{views.drop(v.name);if(s.view===v.name)s.view='';redraw();}}},'Delete')))):h('p',{class:'muted cap'},'Set the filters and the order you like, then save them here.'),
   h('div',{class:'ar-menu-row'},naming,h('button',{type:'button',class:'ubtn','data-fk':'pool:save',on:{click:()=>{const name=naming.value.trim();if(!name)return naming.focus();views.save({name,pos:s.pos,star:s.star,fills:s.fills,sort:{...s.sort}});s.view=name;redraw();}}},'Save')),h('p',{class:'muted cap'},'Kept in this browser only.')));
 const sorts=[['ppg:desc',c.stats.season+' PPG'],['games:desc','Games'],['rank:asc','Position rank'],['name:asc','Name'],['target:desc','Your target'],...(c.faa?[['opens:asc','Fills an open spot first']]:[['salary:desc','Prior rookie salary'],['slot:asc','Original draft']])];
 const act=r=>h('button',{type:'button',class:'ubtn sm','data-fk':'nom:'+r.id,'aria-label':'Nominate '+r.name,disabled:!!closed||!!c.cantStart(r.id,true),on:{click:e=>c.nominate(e.currentTarget,r.id)}},'Nominate');
 const num=(key,label,render)=>({key,label,num:true,sortable:true,sortValue:()=>0,render}),word=(key,label,render)=>({key,label,sortable:true,sortValue:()=>0,render});
 const columns=[{key:'pick',label:h('span',{class:'sr-only'},'Select and watch'),render:r=>h('span',{class:'ar-pickstar'},c.Pick(r.id,'Show the facts on '),c.Star(r.id))},{key:'name',label:'Player',id0:true,sortable:true,sortValue:()=>0,render:r=>c.Name(r.id)},
  ...(c.faa?[]:[word('from','Prior UPS franchise',r=>r.past.from?FranchiseCell({franchise:franchiseById(r.past.from)}):null),word('slot','Original draft',r=>r.past.slot?r.past.year+' '+r.past.slot:muted('Not drafted here')),num('salary','Prior rookie salary',r=>r.past.salary===null?dash('Not available'):Money({value:r.past.salary}))]),
  num('ppg',c.stats.season+' PPG',r=>c.Ppg(r.id)),num('games','Games',r=>r.games??dash(c.stats.known?'No games':'Not available')),num('rank','Rank',r=>r.rank??dash('No rank: too few games')),...(c.faa?[word('opens','Open roster spot',r=>r.opens===null?muted('Not verified'):r.opens?h('b',{class:'ar-done'},r.opens):muted('No'))]:[]),
  num('target','Your target',r=>r.target?Money({value:r.target}):dash('None set')),...(c.faa?[word('may','Eligibility',r=>Eligible(c,r,closed))]:[]),{key:'act',label:h('span',{class:'sr-only'},'Nominate'),render:act}].filter(x=>!hidden.has(x.key));
 const order=sorts.some(([k])=>k===s.sort.key+':'+s.sort.dir)?s.sort.key+':'+s.sort.dir:'';
 const main=h('section',{class:'ar-pool'},SectionHead(c.faa?'Nominate':'Pool',c.faa?'free agents not yet nominated · a nomination is your '+moneyExact(c.rules.opening)+' opening bid':c.data.era.pool.length+' expired rookies in the confirmed pool · '+all.length+' not yet nominated',h('button',{type:'button',class:'linklike','data-fk':'pool:back',on:{click:()=>c.show('open')}},'Back to the active auctions')),banner,
  h('div',{class:'ar-tools'},h('div',{class:'ar-pills',role:'group','aria-label':'Filter'},pill('all','All players',!s.star&&!s.fills&&s.pos==='all',()=>set({star:false,fills:false,pos:'all'})),pill('star','Watchlist',s.star,()=>set({star:!s.star})),c.faa?pill('fills','Fills an open roster spot',s.fills,()=>set({fills:!s.fills})):null),pick('lr-find-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],s.pos,v=>set({pos:v})),saved,
   h('span',{class:'ar-grow'}),c.Columns([['ppg',c.stats.season+' PPG'],['games','Games'],['rank','Rank'],...(c.faa?[['opens','Open roster spot'],['may','Eligibility']]:[['from','Prior UPS franchise'],['slot','Original draft'],['salary','Prior rookie salary']]),['target','Your target']]),
   pick('lr-pool-sort','Sort',[...(order?[]:[['','As in the table']]),...sorts],order,v=>{if(v){const [key,dir]=v.split(':');set({sort:{key,dir}});}})),
  h('div',{class:'ar-tools'},h('p',{role:'status',class:'ar-note'},list.length?plural(list.length,'player')+(list.length>page.length?' · first '+page.length+' shown':''):''),h('span',{class:'ar-grow'}),h('label',{class:'fo-field',for:'lr-find'},'Player',h('input',{id:'lr-find',type:'search',class:'field',autocomplete:'off',value:s.typed??'',on:{input:e=>{s.typed=e.target.value;s.query=searchKey(e.target.value);s.shown=FIRST;redraw();}}}))),
  page.length?DataTable({caption:'Players you could nominate',tableClass:'dt-text dr-wide ar-pool-table',rows:page,sort:s.sort,onSort:sort=>{set({sort});c.focusSort(sort.key);},rowClass:r=>r.id===chosen?.id?'ar-sel':null,columns}):StatePanel({kind:'empty',title:s.star&&!all.some(r=>r.starred)?'Nobody here is on your watchlist':'No players match'}),
  list.length>page.length?h('div',{class:'player-more'},h('button',{type:'button',class:'ubtn','data-fk':'pool:more',on:{click:()=>{s.shown+=MORE;redraw();}}},'Show '+Math.min(MORE,list.length-page.length)+' more')):null,
  h('p',{class:'ar-foot'},'★ is your watchlist, the same one as on Players and Statistics. Target prices are your own, private to this browser and franchise; UPS never suggests one. Eligibility is checked again when you submit.'+(c.stats.known?' A rank needs at least half the regular season.':'')));
 return [main,chosen?Chosen(c,chosen,closed):null];
}
/** The player picked on the page: facts, this team's own plan for him, what there is to read, and whether he can be nominated now. */
function Chosen(c,r,closed){
 const line=(k,v)=>h('div',null,h('dt',null,k),h('dd',null,v)),most=c.faa?c.most(r.id):null,known=!!most?.known&&c.known(),kept=c.plan.get(r.id),step=c.rules.increment,why=closed??(r.may.state==='yes'?null:r.may.why)??(c.faa?c.startText(r.id,true):null),unsure=!closed&&r.may.state==='yes'&&c.starting(r.id,true).state==='unsure';
 const target=h('input',{id:'lr-plan-target',class:'field',type:'number',inputmode:'numeric',min:step,step,value:kept?.target??'',autocomplete:'off','data-no-record':''}),note=h('input',{id:'lr-plan-note',class:'field',type:'text',maxlength:120,value:kept?.note??'',autocomplete:'off','data-no-record':''}),said=h('span',{role:'status',class:'muted cap'});
 const keep=()=>{const t=Number(target.value);if(target.value!==''&&!(t>0&&t%step===0)){said.textContent='Use steps of '+moneyExact(step)+'.';return;}c.plan.set(r.id,{target:t>0?t:null,note:note.value.trim()});c.paint(true);};target.addEventListener('change',keep);note.addEventListener('change',keep);
 return h('div',{class:'ar-chosen'},h('section',null,h('div',{class:'ar-head'},h('h2',null,r.name),h('span',{class:'ar-note'},c.placeOf(r.id))),h('dl',{class:'ar-kv'},line(String(c.stats.season),c.lastText(r.id)),c.faa?line('Roster construction',r.opens===null?'Not verified':r.opens?r.opens+' (information)':'No open spot for him'):line('Expired from',r.past.from?franchiseById(r.past.from).name:'Not available'),
   c.faa?line(h('span',null,'Maximum bid ',known&&!most.code?h('b',{class:'ar-upper'},'upper bound'):null),!known?rangeOf(c,most)??'Not verified':most.code?'None now':AtMost(most.most)):line('Prior rookie salary',r.past.salary===null?'Not available':Money({value:r.past.salary}))),
   h('div',{class:'ar-plan'},h('label',{class:'fo-field',for:'lr-plan-target'},'Your target price',target),h('label',{class:'fo-field',for:'lr-plan-note'},'Note',note),said),h('p',{class:'muted cap'},'Facts and your own plan only: no recommended bid. Your target and note never leave this browser.')),
  h('section',null,SectionHead('Research'),h('dl',{class:'ar-kv'},line('Production, usage, trends, injuries',h('span',{class:'ar-links'},c.Profile(r.id),h('a',{class:'ulink',href:'#/statistics'},'Statistics'),h('a',{class:'ulink',href:sectionHref('players','Compare')},'Compare'))),line('Multi-year money',h('a',{class:'ulink',href:sectionHref('front-office','Decisions & Cap Plan')},'Front Office › Decisions & Cap Plan')),line('Prior auction prices, comparables',muted('Not available yet')),line('Expected points, replacement value',muted('Not available yet')))),
  h('section',null,h('h2',null,r.may.state==='ask'&&!closed?'Ask the commissioner first':unsure?'Nominate · can’t confirm now':why?'Nominate · not available now':'Nominate'),why?h('p',{class:'ar-why'},c.say(why)):h('p',{class:'muted'},'He opens at '+moneyExact(c.rules.opening)+' with you in the lead. You set your private maximum next, with the same checks as a bid.'),h('button',{type:'button',class:'ubtn pri','data-fk':'nom-chosen',disabled:!!closed||!!c.cantStart(r.id,true),on:{click:e=>c.nominate(e.currentTarget,r.id)}},'Nominate '+r.name)));
}
