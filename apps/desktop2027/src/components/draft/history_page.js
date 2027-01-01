// History: every recorded draft since 2012, how the picks turned out, how each owner has drafted, and every recorded pick trade.
// Counts and recorded points only. No grades, hit rates or expected values: those need a checked method first.
import {viewState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {PositionChip} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {StatePanel} from '../state/state.js';
import {keepView,sectionHref,viewParts} from '../kit/kit.js';
import {tradedPicks} from '../standings/transactions_verified.js';
import {toggles} from '../player/browse.js';
import {Note} from '../../screens/shared.js';
import {playerIndex,searchKey} from '../../data/player_index.js';
import {DRAFT_BOOK} from '../../data/draft_book.js';
import {ROOKIE_SCHEDULE,plural,POSITIONS,snapshotDateLabel,dateLabel,timeLabel} from '../../format/index.js';
import {seasonLines,slotLabel} from './draft_model.js';
import {pastPicks,byRound,bySlot,ownerRows,ownerByRound,pickTrades,draftsIn,earnedName,earnerOf,GROUPS,sixOrders,matchesTeamNumbers} from './history_model.js';
import {team,fname,fact,spoken,select,search,heading,quiet,button,StackTable,madeByCell,playerName,ownerName,readOn} from './bits.js';
const f1=n=>n==null?null:n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});
const chip=pos=>pos?PositionChip(pos):null;
/** One rookie season: points and position finish, or the plain reason there are none. */
export function seasonCell(p,i){
 const s=p.seasons[i];if(!s)return quiet(i>=p.due?'Not finished yet':'Not recorded');
 const [points,games,starts,finish]=s;
 return h('span',{class:'dr-year'},h('b',null,games?f1(points):'Never scored'),games?h('small',{class:'muted'},[finish&&p.pos?p.pos+finish:null,plural(games,'game')].filter(Boolean).join(' · ')):null,starts?h('small',{class:'muted'},plural(starts,'UPS start')):null);
}
const totalCell=p=>p.total!==null?h('b',null,f1(p.total)):quiet(p.due<3?'Not finished yet':'Not recorded');
const how=()=>h('details',{class:'player-how'},h('summary',null,'How these numbers work'),Note('Points are MFL’s, by UPS scoring, for the player’s first three NFL seasons after the draft, whatever team had the player. They cover the regular season and the UPS playoffs, and add up only the weeks above zero.'),Note('A game is a week above zero. RB6 means only five backs had more points that season. A UPS start is a week any UPS team had the player in its lineup, even with no NFL game played.'),Note('The middle total is the one with half the picks above it and half below. A spot has at most one pick a year, so a few players move it a lot.'));
const spots=p=>slotLabel(p);
/** Who earned a pick, under that season's name, and whether the trades on record explain how it got to the team that used it. */
const earnedCell=p=>p.round===ROOKIE_SCHEDULE.rounds?quiet('Random draw'):!earnerOf(DRAFT_BOOK,p)?quiet('Not recorded'):h('span',{class:'dr-from'},p.earnedBy===p.franchiseId&&!p.ownerChanged?quiet('Same team'):earnedName(DRAFT_BOOK,p),
 p.ownerChanged?h('small',{class:'muted'},'same team, earlier owner'):null,p.untraced?h('small',{class:'muted'},'how it moved isn’t recorded'):null);
const cameFrom=p=>!earnerOf(DRAFT_BOOK,p)?quiet('Not recorded'):h('span',{class:'dr-from'},p.ownerChanged?'Came with the team':p.earnedBy===p.franchiseId?'Their own':'From '+earnedName(DRAFT_BOOK,p),
 p.ownerChanged?h('small',{class:'muted'},'earned as '+earnedName(DRAFT_BOOK,p)):null,p.untraced?h('small',{class:'muted'},'how it moved isn’t recorded'):null);
/** Every rookie draft: the season table and what goes with it, then one season's picks when a season is chosen. */
export function Drafts(snapshot,id){
 const history=pastPicks(snapshot.draft.history,DRAFT_BOOK),lines=seasonLines(snapshot.draft.history),index=playerIndex(snapshot),owners=ownerRows(history,DRAFT_BOOK??{former:{}}),part=viewParts()[0],FRESH={who:'all',pos:'all',query:'',shown:72};
 // season: null is the overview, 'every' searches all of them
 let season=part==='every'?'every':lines.some(l=>String(l.year)===part)?Number(part):null,kept=viewState('draft:history',{...FRESH}),{who,pos,query,shown}=kept.now;
 const root=h('div',{class:'dr-view'}),out=h('div',{class:'fo-results'}),title=h('h2',{class:'dr-h',tabindex:'-1'}),gaps=h('p',{class:'dr-src'}),count=h('p',{role:'status',class:'muted cap'}),everySeason=()=>season==='every'||who!=='all'||query;
 function draw(){
  kept.put({who,pos,query,shown});
  const list=history.filter(p=>(everySeason()||p.year===season)&&(who==='all'||p.owner===who)&&(pos==='all'||p.pos===pos)&&(!query||searchKey(spoken(p.name)).includes(query))).sort((a,b)=>b.year-a.year||a.round-b.round||a.slot-b.slot),first=list.slice(0,shown);
  title.textContent=everySeason()?'Picks that match, every season':season+' draft';const said=everySeason()?'':note(lines.find(l=>l.year===season));gaps.textContent=said;gaps.hidden=!said;count.textContent=list.length?plural(list.length,'pick')+(list.length>first.length?' · first '+first.length+' shown':''):'No picks match.';
  out.replaceChildren(...(list.length?[StackTable({caption:title.textContent,rows:first,mineKey:p=>p.owner===id,columns:[...(everySeason()?[{key:'year',label:'Season'}]:[]),{key:'slot',label:'Pick',id0:true,render:spots},
   {key:'player',label:'Player',render:p=>h('span',{class:'dr-player'},chip(p.pos),playerName(p.playerId,p.name,snapshot,index),p.pos?null:quiet('position not recorded'))},{key:'team',label:'Selected by',render:p=>madeByCell(p)},
   {key:'earned',label:'Earned by',render:earnedCell},
   ...(DRAFT_BOOK?[0,1,2].map(i=>({key:'s'+i,label:'Season '+(i+1),render:p=>seasonCell(p,i)})).concat({key:'total',label:'Three seasons',num:true,render:totalCell}):[])]}),
   list.length>first.length?button('Show more',()=>{shown+=100;draw();}):null].filter(Boolean):[]));
 }
 const pick=(y,focus)=>{season=y;({who,pos,query,shown}=FRESH);keepView('rookie-draft','Drafts',y===null?null:String(y));page();if(focus){title.focus({preventScroll:true});title.scrollIntoView({block:'nearest'});}};
 const season0=()=>select('draft-history-year','Season',[['all','All'],...lines.map(l=>[String(l.year),String(l.year)])],Number.isInteger(season)?String(season):'all',v=>{pick(v==='all'?null:Number(v));root.querySelector('#draft-history-year')?.focus();});
 const rules=()=>h('a',{class:'ubtn dr-end',href:'#/rules-help/contracts'},'Rookie contract rules →');
 function page(){
  if(season===null){root.replaceChildren(h('div',{class:'dr-toolbar'},season0(),button('Search every pick',()=>{pick('every');root.querySelector('#draft-history-search')?.focus();},{fk:'every'}),rules()),h('div',{class:'dr-two dr-picks-two'},seasons(),rail()));return;}
  root.replaceChildren(h('div',{class:'dr-toolbar'},season0(),select('draft-history-team','Picks by',[['all','All owners'],...owners.map(o=>[o.owner,ownerName(o)])],who,v=>{who=v;shown=72;draw();}),select('draft-history-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],pos,v=>{pos=v;draw();}),search('draft-history-search','Player',v=>{query=v;shown=72;draw();},query),rules()),h('section',null,title,gaps,count,out,DRAFT_BOOK?how():null,source(snapshot,DRAFT_BOOK?points():'')));draw();
 }
 const open=l=>h('button',{type:'button',class:'linklike','aria-label':'Show the '+l.year+' draft','data-fk':'season:'+l.year,on:{click:()=>pick(l.year,true)}},String(l.year));
 /** Picks made on a later day than the draft's first, when the times are on record. */
 const late=l=>{const at=(snapshot.transactions?.rows??[]).filter(r=>r.kind==='draft'&&String(r.removed[0]).startsWith('d'+l.year+'-')).map(r=>r.at*1000);if(!at.length)return null;const first=dateLabel(Math.min(...at)),after=at.filter(t=>dateLabel(t)!==first);return after.length?'Last '+plural(after.length,'pick')+' on '+dateLabel(Math.max(...after)):null;};
 const note=l=>[late(l),...shortRounds(l),l.unmatched&&!DRAFT_BOOK?plural(l.unmatched,'pick')+' not matched to a team':null,l.unknown?plural(l.unknown,'position')+' not recorded':null].filter(Boolean).join(' · ');
 const seasons=()=>h('section',null,h('h2',{class:'sr-only'},'Every season'),StackTable({caption:'Rookie drafts by season',tableClass:'dr-tight dr-seasons',rows:lines,mineKey:l=>l===lines[0],columns:[{key:'year',label:'Season',id0:true,render:open},{key:'rounds',label:'Rounds',num:true},{key:'picks',label:'Picks',num:true},
   {key:'offense',label:'Offense',num:true},{key:'defense',label:'Defense',num:true},{key:'kicking',label:'PK/PN',num:true},{key:'source',label:'Source',render:l=>l.year<=BOOK_THROUGH?'League workbook':'MFL draft results'},{key:'note',label:'Note',render:l=>note(l)||h('span',{class:'sr-only'},'Nothing to note')}]}),
   h('p',{class:'dr-src'},'Also at ',h('a',{class:'ulink',href:sectionHref('league','History')},'League › History'),'. MFL draft results, '+readOn(snapshot.draft.snapshotDate)+'. Each pick keeps the team name used that season.'));
 function rail(){
  const year=lines[0].year,traded=(snapshot.transactions?tradedPicks(snapshot.transactions,snapshot.draft):[]).filter(p=>p.ref[0]==='d'&&p.year===year),few=traded.slice(0,8),six=sixOrders(history)[0],me=owners.find(o=>o.owner===id),inOrder=six&&matchesTeamNumbers(six);
  return h('div',{class:'dr-rail'},
   h('section',null,heading('Owner tendencies'),h('p',{class:'dr-src'},DRAFT_BOOK?'Credited to the owner at the time of each pick, across team names. From the league’s ownership record.':'Not available.'),me&&DRAFT_BOOK?h('p',null,'You: '+plural(me.drafts,'draft')+', '+plural(me.picks,'pick')+', '+me.first+' in Round 1. ',h('a',{class:'ulink',href:sectionHref('rookie-draft','Owner tendencies')},'Every owner')):null),
   h('section',null,h('div',{class:'dr-head'},heading(year+' picks that changed hands'),h('p',{class:'dr-src'},few.length<traded.length?few.length+' of '+traded.length:null)),traded.length?h('ul',{class:'dr-moves'},few.map(p=>h('li',null,h('b',{class:'num'},p.ref.slice(6).replace('-','.')),h('span',null,[p.start,...p.moves.map(m=>m.to)].map(fname).join(' → '))))):h('p',{class:'muted'},snapshot.transactions?'None once the order was set.':'Not available.'),
    h('p',{class:'dr-src'},'Trades made after the order was set. ',h('a',{class:'ulink',href:sectionHref('rookie-draft','Pick trades')},'Every pick trade'))),
   six?h('section',null,heading('Round 6 order, '+six.year),h('p',null,six.slots.map((p,i)=>String(i+1).padStart(2,'0')+' '+(p?.teamName??'Not recorded')).join(' · ')),h('p',{class:'dr-src'},inOrder?'The '+six.year+' draw came out in franchise order; it is recorded as it ran. ':'',h('a',{class:'ulink',href:sectionHref('rookie-draft','Round 6 order')},'Every Round 6 order'))):null,
   h('section',null,heading('Hit rates'),h('p',{class:'dr-src'},'In development. Shown once their definitions are approved. What each pick scored is in ',h('a',{class:'ulink',href:sectionHref('rookie-draft','How picks turned out')},'How picks turned out'),'.')));
 }
 page();
 return [root];
}
/** The last season kept in the league's own workbook. MFL has the ones after it. */
const BOOK_THROUGH=2017;
/** A round with fewer picks on record than teams. Which spot is missing isn't said: later picks may have moved up. */
export const shortRounds=l=>Array.from({length:l.rounds},(_,i)=>[i+1,l.missing.filter(x=>x.startsWith(i+1+'.')).length]).filter(([,n])=>n).map(([round,n])=>'Round '+round+' has '+(ROOKIE_SCHEDULE.picksPerRound-n)+' picks on record');
const needsBook=()=>StatePanel({kind:'unavailable',title:'The longer draft record isn’t available here'});
const slotColumns=(first,label)=>[{key:first,label,id0:true,render:r=>first==='round'?'Round '+r.round:r.label},{key:'known',label:'Picks counted',num:true,render:r=>String(r.known)},{key:'middle',label:'Median total',num:true,render:r=>r.middle===null?quiet('–'):h('b',null,f1(r.middle))},{key:'none',label:'Never scored',num:true,render:r=>String(r.none)},{key:'best',label:'Most points',render:r=>r.best?h('span',{class:'dr-from'},spoken(r.best.name),h('small',{class:'muted'},f1(r.best.total)+', drafted '+r.best.year)):quiet('–')}];
/** Where these pages' numbers come from, and when they were read. */
const source=(snapshot,more='')=>h('p',{class:'dr-src dr-foot'},'MFL draft results, '+readOn(snapshot.draft.snapshotDate)+'; the league’s workbook for drafts through '+BOOK_THROUGH+'.'+more);
const points=()=>' MFL player scores through the '+DRAFT_BOOK.through+' season.';
export function Outcomes(snapshot,id){
 if(!DRAFT_BOOK)return [needsBook()];
 const all=pastPicks(snapshot.draft.history,DRAFT_BOOK),index=playerIndex(snapshot);const kept=viewState('draft:outcomes',{pos:'all',round:1,shown:15});let {pos,round,shown}=kept.now;const out=h('div',{class:'dr-view'}),last=DRAFT_BOOK.through-2;
 function draw(){
  kept.put({pos,round,shown});
  const picks=all.filter(p=>pos==='all'||p.pos===pos),slots=bySlot(picks,round),top=picks.filter(p=>p.total!==null).sort((a,b)=>b.total-a.total),part=top.slice(0,shown);
  out.replaceChildren(h('section',null,heading('By round'),StackTable({caption:'Points by round',tableClass:'dr-tight',rows:byRound(picks),columns:slotColumns('round','Round')})),
   h('section',null,heading('By spot'),toggles('Round',Array.from({length:ROOKIE_SCHEDULE.rounds},(_,i)=>[String(i+1),String(i+1)]),String(round),v=>{round=Number(v);draw();out.querySelector('[aria-label=Round] [data-value="'+v+'"]')?.focus();}).node,slots.some(s=>s.known)?StackTable({caption:'Points by spot in Round '+round,tableClass:'dr-tight',rows:slots,columns:slotColumns('slot','Pick')}):h('p',{class:'muted'},'No picks here have three finished seasons.')),
   h('section',null,heading('Most points over three seasons'),part.length?StackTable({caption:'Most points over three seasons',rows:part,mineKey:p=>p.owner===id,columns:[{key:'player',label:'Player',id0:true,render:p=>h('span',{class:'dr-player'},chip(p.pos),playerName(p.playerId,p.name,snapshot,index))},{key:'total',label:'Points',num:true,render:p=>f1(p.total)},{key:'pick',label:'Pick',render:p=>p.year+' · '+p.label},{key:'team',label:'Selected by',render:p=>madeByCell(p)}]}):null,part.length<top.length?button('Show more',()=>{shown+=25;draw();}):null));
 }
 draw();
 return [h('p',{class:'dr-lede'},'What picks scored in their first three seasons, 2012 to '+last+' drafts. Later drafts join when their third season is over. Round 6 is for defense, kickers and punters, so its totals don’t compare with earlier rounds.'),toggles('Position',[['all','All'],...POSITIONS.map(p=>[p,p])],pos,v=>{pos=v;shown=15;draw();}).node,out,how(),source(snapshot,points())];
}
export function Owners(snapshot,id){
 if(!DRAFT_BOOK)return [needsBook()];
 const all=pastPicks(snapshot.draft.history,DRAFT_BOOK),rows=ownerRows(all,DRAFT_BOOK),index=playerIndex(snapshot);const kept=viewState('draft:owners',{who:rows.some(r=>r.owner===id)?id:rows[0].owner});let {who}=kept.now;
 const out=h('div',{class:'dr-view'}),share=(n,of)=>of?h('span',{class:'dr-share'},n+' of '+of):quiet('–');
 function draw(){
  kept.put({who});
  const o=rows.find(r=>r.owner===who),rounds=ownerByRound(all,who),firsts=o.list.filter(p=>p.round===1).sort((a,b)=>b.year-a.year||a.slot-b.slot),names=[...new Set(o.list.map(p=>p.teamName))].filter(n=>n!==(o.former?null:fname(who)));
  out.replaceChildren(h('section',null,heading(ownerName(o)),names.length&&!o.former?h('p',{class:'muted'},'Also drafted as '+names.join(', ')+'.'):null,h('dl',{class:'dr-facts'},fact('Drafts',String(o.drafts)),fact('Picks made',String(o.picks),(o.picks/o.drafts).toFixed(1)+' a draft'),fact('First-round picks',String(o.first)),fact('Picks from other teams',o.byTrade+' of '+o.traceable,'Where the record shows who earned the pick. Round 6 picks can’t be traded.'),fact('Median three-season total',o.middle===null?'None finished yet':f1(o.middle),o.known?'Over '+plural(o.known,'pick'):null))),
   h('section',null,heading('What they take, by round'),StackTable({caption:'Positions by round, with the league beside it',tableClass:'dr-tight',rows:rounds,columns:[{key:'round',label:'Round',id0:true,render:r=>'Round '+r.round},{key:'picks',label:'Picks',num:true,render:r=>String(r.picks)},...GROUPS.map(g=>({key:g,label:g,num:true,render:r=>h('span',{class:'dr-year'},r.picks?h('b',null,String(r.mine[g])):quiet('–'),h('small',{class:'muted'},'league '+Math.round(r.league[g]/r.leaguePicks*100)+'%'))}))]}),Note('Bold is this owner’s picks. The small line is the share of all UPS picks in that round. With only a few picks a round, a difference may mean nothing.')),
   firsts.length?h('section',null,heading('Every first-round pick'),StackTable({caption:'First-round picks',rows:firsts,columns:[{key:'pick',label:'Pick',id0:true,render:p=>p.year+' · '+p.label},{key:'player',label:'Player',render:p=>h('span',{class:'dr-player'},chip(p.pos),playerName(p.playerId,p.name,snapshot,index))},{key:'how',label:'How they got it',render:cameFrom},{key:'total',label:'Three seasons',num:true,render:totalCell}]})):null);
 }
 draw();
 return [h('div',{class:'fo-controls'},select('draft-owner','Owner',rows.map(r=>[r.owner,ownerName(r)]),who,v=>{who=v;draw();})),out,
  h('section',null,heading('Every owner'),StackTable({caption:'How each owner has drafted',tableClass:'dr-tight',rows,mineKey:r=>r.owner===id,columns:[{key:'owner',label:'Owner',id0:true,render:r=>r.former?r.label:team(r.owner)},{key:'drafts',label:'Drafts',num:true,sortable:true},{key:'picks',label:'Picks',num:true,sortable:true},{key:'first',label:'Round 1',num:true,sortable:true},{key:'byTrade',label:'From others',num:true,render:r=>share(r.byTrade,r.traceable)},...GROUPS.map(g=>({key:g,label:g,num:true,sortable:true,sortValue:r=>r.groups[g],render:r=>String(r.groups[g])})),{key:'middle',label:'Median total',num:true,sortable:true,render:r=>r.middle===null?quiet('–'):f1(r.middle)}]})),
  Note('Each pick counts for the owner who made it. Six picks from 2017 aren’t matched to an owner and count for nobody.'),how(),source(snapshot,' Owners come from the league’s ownership record.'+points())];
}
const itemText=(i,snapshot,index)=>i.kind==='money'?h('span',null,Money({value:i.amount}),' in traded salary'):i.kind==='player'?h('span',null,i.name?playerName(i.id,i.name,snapshot,index):'Name not listed',i.position?' '+i.position:''):i.kind==='pick'?h('span',null,h('b',null,'Pick '+slotLabel(i)),i.made?h('small',{class:'muted'},' became '+spoken(snapshot.draft.history.find(p=>p.year===i.year&&p.round===i.round&&p.slot===i.slot)?.name??'a player not on record')):null)
 :h('span',null,h('b',null,i.year+' Round '+i.round),h('small',{class:'muted'},' '+(i.originalName??'A team not on record')+'’s own'));
export function PickTrades(snapshot,id){
 if(!DRAFT_BOOK)return [needsBook()];
 const all=pickTrades(DRAFT_BOOK),index=playerIndex(snapshot),years=[...new Set(all.flatMap(draftsIn))].sort((a,b)=>b-a),rows=ownerRows(pastPicks(snapshot.draft.history,DRAFT_BOOK),DRAFT_BOOK);const kept=viewState('draft:pick-trades',{year:String(snapshot.season),who:'all',day:true,shown:25});let {year,who,day,shown}=kept.now;
 const out=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap'});
 const side=(t,s)=>h('div',{class:'dr-side'},h('b',null,s.name??'Team not on record'),h('span',{class:'muted cap'},'gave up'),s.gave.length?h('ul',null,s.gave.map(i=>h('li',null,itemText(i,snapshot,index)))):h('p',{class:'muted'},'Nothing listed'));
 function draw(){
  kept.put({year,who,day,shown});
  const list=all.filter(t=>(year==='all'||(day?t.year===Number(year):draftsIn(t).includes(Number(year))))&&(!day||t.draftDay)&&(who==='all'||t.sides.some(s=>s.owner===who))),part=list.slice(0,shown);
  count.textContent=list.length?plural(list.length,'trade')+(list.length>part.length?' · first '+part.length+' shown':''):'No trades match.';
  out.replaceChildren(h('ol',{class:'dr-trades'},part.map(t=>h('li',null,h('p',{class:'cap'},h('b',null,snapshotDateLabel(t.date)),' ',quiet(timeLabel(t.at*1000)+(t.draftDay?' · draft day':''))),h('div',{class:'dr-sides'},t.sides.map(s=>side(t,s)))))),...(list.length>part.length?[button('Show more',()=>{shown+=25;draw();})]:[]));
 }
 draw();
 return [heading('Pick trades'),toggles('Show',[['day','Draft day'],['all','All year']],day?'day':'all',v=>{day=v==='day';shown=25;draw();}).node,h('div',{class:'fo-controls'},select('pt-year','Draft',[['all','Every draft'],...years.map(y=>[String(y),String(y)])],year,v=>{year=v;shown=25;draw();}),select('pt-owner','Owner',[['all','All owners'],...rows.map(r=>[r.owner,ownerName(r)])],who,v=>{who=v;shown=25;draw();})),count,out,
  Note('Every recorded trade that moved a rookie pick, through '+snapshotDateLabel(new Date(DRAFT_BOOK.trades.through*1000).toISOString().slice(0,10))+'. Draft day is the date of that season’s Rookie Draft.'),
  Note('Each side is the owner who had the team that day. An owner who took over during a season is shown under the first team name on record for that owner. When the day of a change isn’t recorded, both names are shown and the trade counts for neither.'),h('p',{class:'dr-src dr-foot'},'MFL trade records and draft results.')];
}
