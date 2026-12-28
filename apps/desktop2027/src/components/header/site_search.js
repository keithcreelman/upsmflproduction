// Search, in the header's own box with its results under it (shell board 7, utilities board 1; R01 N4, UT11, XA-11). Players, the reader's own private work, rules,
// pages and tools, reports, the glossary, franchises, and what things used to be called. Private work is read only from the signed-in owner's own things in this browser,
// and it is listed for nobody else: not as a name, and not as a count. Signed out, a player shows only his NFL team and position.
// Keys: type; Down and Up move through the results; Enter shows every result, or opens the first when they are all here; Escape closes.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {LEAGUE as LOCAL_STANDINGS} from '../../data/league_now.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,searchPlayers,searchKey,playerName,positionText,contractText} from '../../data/player_index.js';
import {snapshotDateLabel,moneyExact,plural} from '../../format/index.js';
import {store} from '../../core/store.js';
import {planBook,untouched} from '../../data/plans.js';
import {savedDrafts} from '../market/trade_drafts.js';
import {searchRules,topicHref} from '../rules/rulebook.js';
import {GLOSSARY} from '../rules/moved.js';
import {searchPastNames} from '../league/past_names.js';
import {askStatistics,findStatistics} from '../../data/statistics_ask.js';
import {LEAGUE_REPORTS,REPORT_STATES} from '../../data/reports.js';
import {OLD_NAMES} from '../../data/old_names.js';
import {sectionHref} from '../kit/kit.js';
import {InjuryTag} from '../player/parts.js';
import {measured,roomUnder} from './measured.js';
import {wireResultKeys} from '../player/search.js';
import {openPlayerProfile} from '../player/profile.js';
import {everyoneInHistory} from '../../data/contract_history.js';
import {FranchiseCell} from '../cell/cell.js';
export const FEW=5,ALL=60,MINIMUM=2;
const wordsOf=q=>q.split(/\s+/).map(searchKey).filter(Boolean),has=(words,...text)=>{const k=searchKey(text.filter(Boolean).join(' '));return words.every(w=>k.includes(w));};
/** The signed-in owner's own named work, from their own things in this browser: [{title, note, href, open?}]. Nobody signed in: nothing. */
export function privateWork(me,season){
 if(!me)return [];
 const book=planBook(store,me,season+1),plan=sectionHref('front-office','Cap Plan'),trade=sectionHref('market','Trade war room');
 return [...book.plans.filter(p=>!untouched(p)).map(p=>({title:'Cap plan “'+p.n+'”',note:'Front Office › Cap Plan',href:plan,open:()=>book.open(p.id)})),
  ...book.saved.map(s=>({title:'Saved scenario “'+s.n+'”',note:'Front Office › Cap Plan',href:plan})),
  ...savedDrafts(me).map(d=>({title:'Trade draft with '+d.draft.teams.filter(t=>t!==me).map(t=>franchiseById(t)?.name).filter(Boolean).join(' and '),note:'Market › Trade war room',href:trade}))];
}
/** Everything found, by group, best first: [{key, title, note, total, rows, empty}]. Pure apart from the owner's own saved work. */
export function findAll(query,{snapshot,index,pages=[],me='',most=FEW}){
 const q=query.trim(),key=searchKey(q),words=wordsOf(q),long=key.length>=MINIMUM,cut=(list)=>({total:list.length,rows:list.slice(0,most)}),group=(k,title,note,got,none)=>({key:k,title,note,none,...got});
 const people=searchPlayers(index,q,most),starts=x=>searchKey(x).startsWith(key);
 const franchises=pages.filter(p=>/ · Franchise$/.test(p.label)&&words.length&&has(words,p.name,p.also)),plain=pages.filter(p=>!/ · Franchise$/.test(p.label)&&!p.label.startsWith('Rules: '));
 const site=plain.filter(p=>words.length?has(words,p.label,p.also):!p.deep).sort((a,b)=>Number(starts(b.name??b.label))-Number(starts(a.name??a.label)));
 const reports=long?LEAGUE_REPORTS.filter(r=>has(words,r.name,r.answers)):[];
 const groups=[group('players','Players',null,{total:people.total,rows:people.players},'player'),
  group('former','Earlier players','with a UPS contract on record',cut(index&&long&&words.length?everyoneInHistory().filter(p=>!index.byId.has(p.id)&&has(words,p.name)).sort((a,b)=>Number(b.name.split(' ').some(starts))-Number(a.name.split(' ').some(starts))||a.name.localeCompare(b.name)):[]),null),
  group('private','Yours, private','only '+(franchiseById(me)?.name??'you')+' sees these',cut(long?privateWork(me,snapshot?.season).filter(x=>has(words,x.title)):[]),null),
  group('rules','Rules','from the one rulebook',cut(long?searchRules(q):[]),'rule'),group('pages','Pages and tools',null,cut(site),'page'),group('reports','Reports','with coverage and availability',cut(reports),'report'),group('statistics','Statistics',null,cut(index&&long?findStatistics(q,Infinity):[]),null),
  group('glossary','Glossary',null,cut(long?GLOSSARY.filter(([k,v])=>has(words,k)||has(words,v)):[]),'glossary word'),group('franchises','Franchises',null,cut(franchises),'franchise'),group('past','Past team names',null,cut(index&&long?searchPastNames(q,undefined,Infinity):[]),null),group('old','Classic MFL names','and what UPS pages used to be called',cut(long?OLD_NAMES.filter(o=>has(words,o.old,o.also)):[]),'Classic MFL name')];
 if(!q)return groups.filter(g=>g.key==='pages');
 // a page, franchise, rule or old name that begins with what was typed comes before a player whose name only has it somewhere
 const firm=g=>g.rows.length&&(g.key==='old'?g.rows.some(o=>starts(o.old)):g.key==='pages'||g.key==='franchises'?g.rows.some(p=>starts(p.name??p.label)):g.key==='rules'?g.rows.some(r=>r.title&&!people.players.some(p=>searchKey(p.name).split(' ').some(w=>w.startsWith(key)))):false);
 const order=['old','franchises','pages','rules'];
 return [...groups.filter(firm).sort((a,b)=>order.indexOf(a.key)-order.indexOf(b.key)),...groups.filter(g=>!firm(g))];
}
/** onClose(returnFocus): closes the box. query: what was typed before, so the box can be drawn again as it was. */
/** League › History › Tags is a page only in a build that has the contract history. */
const TAGS={label:'Tags · History',href:'#/league/history/tags',name:'Tags',also:'tagged franchise transition tag history past seasons',deep:true};
export function SiteSearch({opener,pages:given=[],snapshot=LOCAL_STANDINGS,me='',onClose=()=>{}}){
 const index=playerIndex(snapshot);let all=false;
 const pages=everyoneInHistory().length?[...given,TAGS]:given;
 const input=h('input',{type:'search',id:'srch-q','aria-label':index?'Search players, teams, pages and rules':'Search pages','aria-controls':'srch-res','data-no-record':'',autocomplete:'off',spellcheck:'false',placeholder:index?'Player, team, page or rule':'Page'});
 const field=h('div',{class:'srch-field'},icon('search'),input,h('button',{type:'button',class:'srch-esc','aria-label':'esc, close search',on:{click:()=>onClose(true)}},'esc'));
 const results=h('div',{id:'srch-res',class:'srch-res'}),count=h('p',{role:'status',class:'sr-only'}),keys=h('span',null);
 const leave=()=>onClose(false),hit=(x,{title,tag=null,note=null,where=null})=>h('li',null,h(x.pick?'button':'a',{class:'srch-hit',...(x.pick?{type:'button','data-hit':x.id}:{href:x.href}),on:{click:()=>{x.open?.();leave();x.pick?.();}}},h('span',{class:'srch-main'},h('span',{class:'srch-t'},h('b',null,title),tag?' ':null,tag),note?h('small',null,note):null),where?h('span',{class:'srch-where'},where):null));
 const player=p=>{const mine=me&&p.franchiseId===me,c=p.contract;return hit({id:p.id,pick:()=>openPlayerProfile(p.id,opener,{snapshot})},{title:playerName(p),tag:[h('span',{class:'muted'},[positionText(p),p.team??(p.noTeam?'No NFL team':null)].filter(Boolean).join(' · ')),' ',InjuryTag(p)],where:'Player page',
  note:!me?null:p.franchiseId?[FranchiseCell({franchise:franchiseById(p.franchiseId)}),' ',[mine?'yours':null,contractText(c),c?.currentSalary!=null?moneyExact(c.currentSalary):null,'MFL',snapshot.contracts?'As of '+snapshotDateLabel(snapshot.contracts.snapshotDate):null].filter(Boolean).join(' · ')]:'Free agent · not on a UPS roster · Market shows whether an add is open'});};
 const DRAW={players:player,former:p=>hit({href:'#/player/'+p.id+'/history'},{title:p.name,tag:h('span',{class:'muted'},p.pos??''),note:'Not in MFL’s current player list',where:'UPS history'}),private:x=>hit(x,{title:x.title,note:x.note,where:'Open'}),pages:p=>hit(p,{title:p.name??p.label,note:p.name&&p.label!==p.name?p.label.split(' · ').slice(1).reverse().join(' › ')+' › '+p.name:null,where:p.name?p.label.split(' · ').at(-1):'Page'}),franchises:p=>hit(p,{title:p.name,where:'League › Franchises'}),statistics:x=>hit({href:'#/statistics',open:()=>{askStatistics({pos:x.positions[0],set:x.group});if(location.hash==='#/statistics')dispatchEvent(new HashChangeEvent('hashchange'));}},{title:x.label,note:x.group+' · '+(x.positions.length>4?'every position it applies to':x.positions.join(', ')),where:'Statistics'}),past:x=>hit(x,{title:x.label,note:x.detail,where:'League › History'}),
  rules:({topic,line})=>hit({href:topicHref(topic.id)},{title:topic.title,tag:h('span',{class:'hchip'},'Topic'),note:line&&line!==topic.title?line.length>110?line.slice(0,107)+'…':line:topic.summary,where:'Rulebook'}),
  reports:r=>{const said=[r.answers,r.covers,REPORT_STATES[r.state]].filter(Boolean).join(' · '),tag=h('span',{class:'hchip'},r.category);return r.home?hit({href:'#/'+r.home.href},{title:r.name,tag,note:said,where:r.home.label}):h('li',{class:'srch-hit is-off'},h('span',{class:'srch-main'},h('span',{class:'srch-t'},h('b',null,r.name),' ',tag),h('small',null,said)));},
  glossary:([k,v])=>hit({href:sectionHref('rules-help','Glossary')},{title:k,note:v,where:'Glossary'}),old:o=>hit({href:o.href},{title:o.old,note:'Now '+o.where,where:'Open'})};
 function draw(){
  const q=input.value.trim(),key=searchKey(q),groups=findAll(q,{snapshot,index,pages,me,most:all?ALL:FEW}),full=groups.filter(g=>g.rows.length),none=groups.filter(g=>!g.rows.length&&g.none),more=full.some(g=>g.total>g.rows.length),n=full.reduce((a,g)=>a+g.total,0);
  count.textContent=!q?'':index&&key.length<MINIMUM?'Keep typing to find a player.':n?plural(n,'result'):'No results.';
  results.replaceChildren(...full.map(g=>h('section',null,h('h3',{class:'upn-g upn-t'},g.title,g.note&&q?h('span',null,'· '+g.note):null,g.total>g.rows.length?h('span',{class:'r'},g.rows.length+' of '+g.total):null),h('ul',{class:'srch-list',role:'list'},g.rows.map(DRAW[g.key])))),
   ...(!q?[]:index&&key.length<MINIMUM?[h('p',{class:'upn-msg muted'},'Type at least '+MINIMUM+' letters to find a player.')]:none.length?[h('section',null,h('h3',{class:'upn-g upn-t'},none.map(g=>g.title).join(' · ')),h('p',{class:'upn-msg muted'},'No matches for “'+q+'”.'))]:[]));
  keys.replaceChildren(h('b',null,'Enter'),more&&!all?' all results':' opens the first',' · Up and Down move');
 }
 input.addEventListener('input',()=>{all=false;draw();});
 input.addEventListener('keydown',e=>{if(e.key!=='Enter'||e.isComposing||all)return;const cut=findAll(input.value,{snapshot,index,pages,me}).some(g=>g.total>g.rows.length);if(!cut||!input.value.trim())return;e.preventDefault();e.stopImmediatePropagation();all=true;draw();});
 draw();wireResultKeys(input,results);
 return h('div',{class:'srch',role:'search'},field,h('div',{class:'upn srch-panel'},count,results,h('div',{class:'upn-ft'},keys,h('span',{class:'r'},'Results include only what you’re allowed to see'))));
}
/** Puts the box over the header's own Search button and the results under the bar, whatever the width. */
export function placeSearch(node,host,button,bar){
 const to=host.getBoundingClientRect(),at=button.getBoundingClientRect(),under=bar.getBoundingClientRect().bottom-to.top;
 const least=Math.min(to.width,280),width=Math.max(at.width,least),left=Math.max(0,at.right-to.left-width);   // a folded button opens to its left, so the reader's own name stays clear
 const field={top:at.top-to.top,left,width},panel={top:under,'max-height':roomUnder(bar)};measured('search',{'.srch-field':field,'.srch-panel':panel});
 // the results start under the box; where that would leave the page they move left
 measured('search',{'.srch-field':field,'.srch-panel':{...panel,left:Math.max(0,Math.min(left,to.width-node.querySelector('.srch-panel').getBoundingClientRect().width))}});
}
