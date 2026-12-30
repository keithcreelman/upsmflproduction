// Players › Watchlist: one private list in the owner's own order, with tags and notes. It states facts and the owner's words, and does nothing on its own:
// it never adds a player, bids, sends an alert or advises. Kept in this browser (src/data/watch_store.js); the league is never sent any of it.
import {followState} from '../../core/view_state.js';
import {h,uid} from '../../lib/dom.js';
import {keepPlace} from '../../lib/keep_place.js';
import {DataTable} from '../table/table.js';
import {Label} from '../label/label.js';
import {Button} from '../controls/controls.js';
import {openDialog} from '../dialog/dialog.js';
import {toast} from '../toast/toast.js';
import {SavedLine,savedAccount} from '../kit/saved.js';
import {session} from '../kit/act.js';
import {watchAdds} from '../market/add.js';
import {franchise as viewingFranchise} from '../../core/app_state.js';
import {whose} from '../../core/whose.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,playerName} from '../../data/player_index.js';
import {acquisitionOf,rankLabel} from '../../data/browse_model.js';
import {watchlist} from '../../data/watch_store.js';
import * as model from '../../data/watchlist_model.js';
import {plural,snapshotDateLabel} from '../../format/index.js';
import {etDayClock} from '../../live/when.js';
import {Note} from '../../screens/shared.js';
import {openPlayerProfile} from './profile.js';
import {Menu} from './menu.js';
import {PlayerPicker} from './search.js';
import {PlayerButton,TeamMark,SalaryCell,comparison} from './parts.js';
import {PickBox,PickTray,markRows,onResearch} from './research.js';
import {sectionHref} from '../kit/kit.js';
import {dash,saveFile} from './browse.js';
import {halfUpText} from '../../data/half_up.js';

const shown=followState('watchlist',new Map());   // the tag each team's owner last chose, kept for this visit
const shortDay=d=>d?snapshotDateLabel(d).split(',')[0]:null;
const teamName=id=>franchiseById(id)?.name??'another team';
/** What a commissioner, or an owner, sees where another team's list would be. */
const Away=()=>{const own=franchiseById(whose())?.name??'your team';return h('div',{class:'pl-away'},h('strong',null,'Watchlists are private to each owner. Not shown while acting as another franchise.'),h('p',{class:'muted'},'Your own Watchlist stays with '+own+', unchanged. Return to your franchise to see it.'));};

export function WatchlistPage({snapshot,franchiseId}){
 const list=watchlist(franchiseId);if(list.locked)return [Away()];
 list.begin();
 const index=playerIndex(snapshot),season=index.season,team=teamName(franchiseId),root=h('div',{class:'pl-browse pl-watch'}),result=h('div',{class:'fo-results'}),tags=h('div',{class:'research-presets',role:'group','aria-label':'Tags'}),picks=comparison(franchiseId),count=h('p',{role:'status',class:'sr-only'}),form=h('div');
 let adds=null,editing=null,making=false,dragged=null,drawn='';
 const signedIn=()=>session().signedIn&&session().fid===franchiseId&&viewingFranchise().id===franchiseId,later=()=>{if(root.isConnected)keepPlace(root,result.querySelector('.dt-scroll'),refresh);};
 const chosen=()=>shown.get(franchiseId)??'all',nameOf=id=>index.byId.get(id)?.name??null,called=id=>nameOf(id)??list.detail(id).then?.name??'Player '+id;
 const row=(id,i)=>({id,place:i+1,p:index.byId.get(id)??null,d:list.detail(id)});
 const say=text=>{count.textContent=text;};
 const TagTag=t=>h('span',{class:'pl-tag'+(model.TAGS.some(x=>x[0]===t)?'':' is-own')},model.tagName(t));

 // ---------- tags ----------
 function drawTags(ids,details){
  const n=model.tagCounts(ids,details),pick=chosen(),chip=(key,text,total,own)=>h('button',{type:'button',class:'ubtn sm'+(own?' is-own':''),'data-fk':'tag-'+key,'aria-pressed':String(pick===key),on:{click:()=>{shown.set(franchiseId,key);editing=null;refresh();}}},text,' ',h('small',{class:'pl-n'},String(total)));
  // Only tags someone on the list has, and the owner's own: a filter that would show nobody isn't a choice.
  const used=model.TAGS.filter(([k])=>n.get(k)||pick===k);
  tags.replaceChildren(...(used.length||details.own.length?[chip('all','All',ids.length),...used.map(([k,name])=>chip(k,name,n.get(k))),...details.own.map(t=>chip(t,t,n.get(t),true))]:[]));
 }
 function drawForm(){
  if(!making){form.replaceChildren();return;}
  const id=uid('pl-own'),why=h('p',{role:'alert',class:'pl-form-why'}),details=list.details(),input=h('input',{id,class:'field',type:'text',autocomplete:'off',maxlength:String(model.TAG_MOST),'data-no-record':''});
  const save=()=>{const t=model.readTag(input.value),now=list.details();
   if(!t){why.textContent='Write a tag of up to '+model.TAG_MOST+' characters.';input.focus();return;}
   if(model.TAGS.some(x=>x[0]===t)||now.own.some(x=>x.toLowerCase()===t.toLowerCase())){why.textContent='There is already a tag with that name.';input.focus();return;}
   if(now.own.length>=model.OWN_TAGS_MOST){why.textContent='A list can hold '+model.OWN_TAGS_MOST+' tags of your own. Remove one first.';return;}
   list.own([...now.own,t]);making=false;refresh();drawForm();say('Tag “'+t+'” added. Open a player’s tags to use it.');more.button.focus();};
  form.replaceChildren(h('form',{class:'pl-own-form',on:{submit:e=>{e.preventDefault();save();}}},h('label',{class:'fo-field',for:id},'New tag',input),h('button',{type:'submit',class:'ubtn pri'},'Add tag'),Button({label:'Close',onClick:()=>{making=false;drawForm();more.button.focus();}}),
   details.own.map(t=>h('button',{type:'button',class:'ubtn sm is-own','aria-label':'Remove tag '+t,on:{click:()=>{list.own(details.own.filter(x=>x!==t));if(chosen()===t)shown.set(franchiseId,'all');refresh();drawForm();say('Tag “'+t+'” removed from every player.');form.querySelector('input')?.focus();}}},t,' ×')),why));
 }

 // ---------- a row ----------
 function facts(r){
  const p=r.p;if(!p)return {label:null,lines:['Not in MFL’s current player list. He stays here until you take him off.']};
  const s=acquisitionOf(p,{season,read:adds,signedIn:signedIn()}),end=p.contract?.endSeason;
  const line=s.limit?s.why:s.value==='mayEnter'?/^Rookie/.test(p.contract?.contractStatus??'')?'Rookie contract ends after '+season+'; extension window first':'Final contract year; can still be extended or tagged':
   p.franchiseId?teamName(p.franchiseId)+' · '+(end?'under contract through '+end:'contract length not recorded'):p.retired?'Retired':'Free agent · '+(s.value==='notVerified'?'Bid or Add shows when Market answers':s.why||(s.value==='checking'?'asking Market':'Market’s answer'));
  return {label:s.value==='checking'?'notVerified':s.value,lines:[line]};
 }
 const Status=r=>{const f=facts(r),changed=model.changesOf(r.d.then,list.factsFor(r.id),teamName),since=r.d.added&&r.d.added===r.d.since?'added':r.d.since?shortDay(r.d.since):'added';
  return h('span',{class:'pl-two pl-status'},f.label?Label({family:'acquisition',value:f.label}):null,f.lines.map(t=>h('small',null,t)),changed.length?h('small',{class:'pl-changed'},'Changed since '+since+': '+changed.join(' · ')):null);};
 const edit=(r,field)=>{editing=editing?.id===r.id&&editing.field===field?null:{id:r.id,field};refresh();if(editing)result.querySelector('.pl-edit '+({tags:'button',note:'textarea',place:'input'})[field])?.focus();};
 const move=(id,to,key)=>{list.move(id,to);refresh();say(called(id)+' is now priority '+(list.list().indexOf(id)+1)+' of '+list.list().length+'.');if(key)result.querySelector('[data-fk="'+key+'"]')?.focus();};
 const Handle=r=>{const key='move-'+r.id;return h('button',{type:'button',class:'pl-handle',draggable:'true','data-fk':key,'aria-expanded':String(editing?.id===r.id&&editing.field==='place'),'aria-label':'Move '+called(r.id)+'. Priority '+r.place+'. Arrow keys move him; press for other ways.',title:'Drag to reorder, or press to set a number',on:{click:()=>edit(r,'place'),
  keydown:e=>{const by={ArrowUp:-1,ArrowDown:1}[e.key];if(!by)return;e.preventDefault();const seen=rowsNow(),at=seen.findIndex(x=>x.id===r.id),to=seen[at+by];if(to)move(r.id,to.place,key);},
  dragstart:e=>{dragged=r.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','');const tr=e.currentTarget.closest('tr');tr.classList.add('is-dragged');e.dataTransfer.setDragImage?.(tr,0,0);},
  dragend:()=>{dragged=null;result.querySelectorAll('.is-dragged,.is-over').forEach(n=>n.classList.remove('is-dragged','is-over'));}}},h('b',{'aria-hidden':'true'},String(r.place)),h('span',{'aria-hidden':'true'},'⋮⋮'));};
 const spaced=tags=>tags.flatMap((t,i)=>[i?' ':null,TagTag(t)]).filter(Boolean);   // read out, the tags are separate words
 const Tags=r=>h('button',{type:'button',class:'pl-cell-button pl-tags','data-fk':'tags-'+r.id,'aria-expanded':String(editing?.id===r.id&&editing.field==='tags'),'aria-label':(r.d.tags.map(model.tagName).join(' ')||'+ Tag')+', tags for '+called(r.id),on:{click:()=>edit(r,'tags')}},r.d.tags.length?spaced(r.d.tags):h('span',{class:'muted'},'+ Tag'));
 const NoteCell=r=>h('button',{type:'button',class:'pl-cell-button pl-note','data-fk':'note-'+r.id,'data-no-record':'','aria-expanded':String(editing?.id===r.id&&editing.field==='note'),'aria-label':(r.d.note||'+ Note')+', private note for '+called(r.id),on:{click:()=>edit(r,'note')}},r.d.note||h('span',{class:'muted'},'+ Note'));
 function takeOff(id){
  const name=called(id),at=list.list().indexOf(id)+1,after=list.list()[at]??list.list()[at-2];list.toggle(id);editing=null;refresh();
  making=false;form.replaceChildren(h('p',{class:'pl-undo',role:'status'},name+' was taken off your watchlist. ',h('button',{type:'button',class:'ubtn sm',on:{click:()=>{list.toggle(id);list.move(id,at);form.replaceChildren();refresh();say(name+' is back at priority '+at+'.');result.querySelector('[data-fk="move-'+id+'"]')?.focus();}}},'Undo')));form.querySelector('button').focus();
 }
 function Editor(r){
  const note=uid('pl-note'),place=uid('pl-place'),why=h('span',{role:'alert',class:'pl-form-why'}),field=h('textarea',{id:note,class:'field',rows:'3',maxlength:String(model.NOTE_MOST),'data-no-record':''},r.d.note),number=h('input',{id:place,class:'field',type:'number',min:'1',max:String(list.list().length),value:String(r.place),inputmode:'numeric'}),key=editing.field==='place'?'move-'+r.id:editing.field+'-'+r.id;
  const back=()=>{editing=null;refresh();result.querySelector('[data-fk="'+key+'"]')?.focus();};
  const keepNote=()=>{const t=model.readNote(field.value);if(t===null){why.textContent='A note can be up to '+model.NOTE_MOST+' characters.';return false;}if(t!==list.detail(r.id).note)list.write(r.id,{note:t});return true;};
  const to=n=>{if(!keepNote())return;if(!Number.isInteger(n)||n<1||n>list.list().length){why.textContent='Write a number from 1 to '+list.list().length+'.';number.focus();return;}editing=null;move(r.id,n,'move-'+r.id);};
  return h('div',{class:'pl-edit',role:'group','aria-label':'Your tags, note and order for '+called(r.id),on:{keydown:e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();if(keepNote())back();}}}},
   h('div',{class:'pl-edit-tags',role:'group','aria-label':'Tags'},[...model.TAGS.map(t=>t[0]),...list.details().own].map(t=>h('button',{type:'button',class:'ubtn sm'+(model.TAGS.some(x=>x[0]===t)?'':' is-own'),'aria-pressed':String(r.d.tags.includes(t)),on:{click:e=>{const now=list.detail(r.id).tags,on=!now.includes(t);list.write(r.id,{tags:on?[...now,t]:now.filter(x=>x!==t)});e.currentTarget.setAttribute('aria-pressed',String(on));drawTags(list.list(),list.details());repaintRow(r.id);}}},model.tagName(t)))),
   h('label',{class:'fo-field pl-edit-note',for:note},'Private note',field),
   h('div',{class:'pl-edit-place'},h('label',{class:'fo-field',for:place},'Priority',number),Button({label:'Set',onClick:()=>to(Number(number.value))}),Button({label:'Move up',disabled:r.place===1,onClick:()=>to(r.place-1)}),Button({label:'Move down',disabled:r.place===list.list().length,onClick:()=>to(r.place+1)})),
   h('div',{class:'pl-edit-end'},Button({label:'Done',variant:'pri',onClick:()=>{if(keepNote())back();}}),Button({label:'Take off the list',onClick:()=>takeOff(r.id)}),why));
 }
 /** The tags shown on a row while its editor is open, without drawing the editor again under the owner's hands. */
 function repaintRow(id){const at=result.querySelector('[data-fk="tags-'+id+'"]'),t=list.detail(id).tags;at?.replaceChildren(...(t.length?spaced(t):[h('span',{class:'muted'},'+ Tag')]));at?.setAttribute('aria-label',(t.map(model.tagName).join(' ')||'+ Tag')+', tags for '+called(id));}
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot,onClose:()=>{if(!list.has(p.id))refresh();}});
 const asOf=snapshot.live?.rosters?etDayClock(snapshot.live.rosters):snapshotDateLabel(snapshot.rosters.snapshotDate);
 const Star=r=>h('button',{type:'button',class:'research-star','data-fk':'off-'+r.id,'aria-label':'Take '+called(r.id)+' off your watchlist',title:'Take him off the list',on:{click:()=>takeOff(r.id)}},'★');
 const columns=[
  {key:'move',label:h('span',{title:'Your order'},'#'),phone:'lead',render:Handle},{key:'compare',label:'Cmp',render:r=>r.p?PickBox(r.p,playerName(r.p),picks):null},{key:'watch',label:h('span',{role:'img','aria-label':'Watchlist'},'☆'),phone:'lead',phoneLabel:'',render:Star},
  {key:'name',label:'Player',id0:true,phone:'name',render:r=>r.p?PlayerButton({...r.p,bye:null},open,{pos:true}):h('strong',{class:'pl-gone'},called(r.id))},{key:'status',label:'Status',phone:'under',render:Status},
  {key:'salary',label:season+' salary',num:true,phone:'under',phoneLabel:'Salary',render:r=>r.p?.franchiseId?SalaryCell(r.p):dash('No salary')},
  {key:'ppg',label:'PPG',num:true,phone:'figure',render:r=>{const rank=r.p?rankLabel(index,r.p,'ppgRank'):null;return r.p&&r.p.ppg!==null?h('span',{class:'pl-two is-end'},h('span',null,halfUpText(r.p.ppg)),rank?h('small',null,r.p.pos+' '+rank):null):dash('No score');}},
  {key:'tags',label:'Your tags and note',phone:'under',phoneLabel:'',render:r=>h('div',{class:'pl-mine'},Tags(r),NoteCell(r))},
  {key:'dates',label:'Added',render:r=>r.d.added?h('span',{title:r.d.edited?'Edited '+shortDay(r.d.edited):null},shortDay(r.d.added)):dash('Added before dates were kept')}];
 const rowsNow=()=>{const pick=chosen();return list.list().map(row).filter(r=>pick==='all'||r.d.tags.includes(pick));};
 function refresh(){
  const ids=list.list(),details=list.details();if(chosen()!=='all'&&!model.TAGS.some(t=>t[0]===chosen())&&!details.own.includes(chosen()))shown.set(franchiseId,'all');
  drawn=ids.join();drawTags(ids,details);const rows=rowsNow();tray.draw();kept.hidden=!ids.length;
  result.replaceChildren(rows.length?DataTable({caption:'Your watchlist',tableClass:'watch-ledger',rows,columns,expand:r=>editing?.id===r.id?Editor(r):null}):
   ids.length?Note('No players have this tag. Open a player’s tags to give it to him.'):h('div',{class:'pl-empty'},h('strong',null,'No players saved yet.'),h('p',null,'Add one above, or use the star next to a player anywhere on the site.'),h('a',{class:'ubtn',href:sectionHref('players','Browse')},'Browse players')));
  result.querySelectorAll('tbody tr:not(.dt-more)').forEach((tr,i)=>{tr.dataset.watched=rows[i].id;});
 }
 const over=e=>{const tr=e.target.closest?.('tr[data-watched]');result.querySelectorAll('.is-over').forEach(n=>{if(n!==tr)n.classList.remove('is-over');});return tr;};
 result.addEventListener('dragover',e=>{if(!dragged)return;const tr=over(e);if(!tr||tr.dataset.watched===dragged)return;e.preventDefault();tr.classList.add('is-over');});
 result.addEventListener('drop',e=>{if(!dragged)return;const tr=over(e);if(!tr)return;e.preventDefault();const id=dragged,to=list.list().indexOf(tr.dataset.watched)+1;dragged=null;if(to)move(id,to,'move-'+id);});

 // ---------- files ----------
 const save=kind=>{const ids=list.list(),d=list.details();if(!ids.length){say('There is nobody on your list to save.');toast({title:'Nothing to save',body:'There is nobody on your watchlist yet.'});return;}
  saveFile(model.FILE+'.'+kind,kind==='json'?model.toJson(ids,d,nameOf,list.today()):model.toCsv(ids,d,nameOf),kind==='json'?'application/json':'text/csv;charset=utf-8');toast({title:'File saved',body:model.FILE+'.'+kind+' has '+plural(ids.length,'player')+' with your tags and notes. Nothing was sent to anyone.',kind:'ok'});};
 const file=h('input',{type:'file',accept:'.json,.csv,application/json,text/csv',hidden:true,'aria-label':'Watchlist file',on:{change:async()=>{const f=file.files[0];file.value='';if(!f)return;let text='';try{text=await f.text();}catch{/* read as empty below */}
  const read=f.size>2e6?{ok:false,why:'The file is too big to be a watchlist.'}:model.readFile(text,id=>index.byId.has(id)||list.has(id));preview(f.name,read);}}});
 const more=Menu({label:'More',items:()=>[{text:'New custom tag',pick:()=>{making=true;drawForm();form.querySelector('input').focus();}},'Export',{text:'JSON',note:'can be imported again',pick:()=>save('json')},{text:'CSV',note:'for a spreadsheet',pick:()=>save('csv')},'This list',{text:'Import a file',pick:()=>file.click()},{text:'Where the list is kept',note:'and how to delete it',pick:()=>showKept(more.button)}]});
 const tray=PickTray({picks,nameOf:id=>index.byId.get(id)?playerName(index.byId.get(id)):null,onOpen:()=>{location.hash=sectionHref('players','Compare');},onClear:()=>root.querySelector('[data-pick]')?.focus()});
 const windowOf=o=>{const w=openDialog({size:'large',returnFocus:more.button,...o});w.dialog.classList.add('pl-file-window');return w;};
 const keptWhere=()=>h('section',null,h('h3',null,'Where the list is kept'),h('p',null,'In ',h('strong',null,'this browser'),', for ',h('strong',null,team),'. Anyone using this browser profile for this franchise sees it; another browser or phone does not.'),h('p',null,'Clearing site data or switching browser profile removes it; export first.'),h('p',null,savedAccount()?'If you choose to save your work to your account, your players and their order are kept there too. Your tags and notes stay in this browser.':'Nothing from it is sent to UPS, Discord or anyone else.'),h('p',null,'Watchlists are private to each owner: a commissioner acting as another franchise never sees or changes that franchise’s list.'),h('p',null,'Trade-block notes are public and stay in Market.'));
 const about=()=>h('div',{class:'pl-file-about'},h('section',null,h('h3',null,'Export'),h('dl',{class:'ukv'},...[['JSON','Versioned; players by MFL ID; tags, notes, priority, dates'],['CSV','Same fields; notes as plain text; cells starting with = + − @ are escaped'],['Never included','Sign-in details or franchise passwords']].flatMap(([a,b])=>[h('dt',null,a),h('dd',null,b)]))),keptWhere());
 function wipe(opener,after){
  openDialog({title:'Delete all watchlist data in this browser?',returnFocus:opener,body:[h('p',null,'This deletes the '+plural(list.list().length,'player')+' on '+team+'’s watchlist here, with every tag and note. It can’t be undone. Export first to keep a copy.')],
   actions:[{label:'Cancel',reason:'cancel'},{label:'Delete it all',variant:'pri',onClick:()=>{list.clear();shown.delete(franchiseId);editing=null;making=false;after();refresh();drawForm();toast({title:'Watchlist deleted',body:'Nothing is kept in this browser for '+team+' now.',kind:'ok'});}}]});
 }
 /** The delete button stands apart from the two that finish the window. */
 const wipeAction=close=>{const b=h('button',{type:'button',class:'ubtn pl-wipe',disabled:!list.list().length,on:{click:()=>wipe(b,close)}},'Delete all watchlist data in this browser');return b;};
 function showKept(opener){const w=windowOf({title:'Where the list is kept',returnFocus:opener,body:[about()],actions:[{label:'Close',variant:'pri'}]});w.dialog.querySelector('.udlg-f').prepend(wipeAction(()=>w.close('done')));}
 function preview(name,read){
  if(!read.ok){windowOf({title:'This file can’t be imported',size:'small',body:[h('p',null,read.why),h('p',{class:'muted'},'Nothing on your list was changed.')],actions:[{label:'Close',variant:'pri'}]});return;}
  const ids=list.list(),details=list.details(),plan=model.planImport(read,ids,details),pick=new Map(),group=uid('pl-mode');let mode='merge';
  const who=rows=>{const names=rows.map(r=>called(r.id));return names.length<4?names.join(names.length===2?' and ':', '):names.slice(0,3).join(', ')+' and '+(names.length-3)+' more';},why=h('p',{role:'alert',class:'pl-form-why'});
  const line=(kind,label,rows,words)=>rows.length||kind==='ok'?h('tr',null,h('td',null,h('span',{class:'pl-result is-'+kind},label)),h('td',{class:'num'},String(rows.length)),h('td',null,words)):null;
  const choices=h('div',{class:'pl-conflicts'}),drawChoices=()=>choices.replaceChildren(...(mode==='replace'?[]:plan.conflicts.map(r=>{const g=uid('pl-keep');return h('fieldset',null,h('legend',null,called(r.id)),h('dl',{class:'ukv'},h('dt',null,'Yours'),h('dd',{'data-no-record':''},details.players[r.id].note),h('dt',null,'In the file'),h('dd',{'data-no-record':''},r.note)),
   [['mine','Keep mine'],['theirs','Keep imported'],['both','Keep both']].map(([value,text])=>h('label',null,h('input',{type:'radio',name:g,value,checked:(pick.get(r.id)??'mine')===value,on:{change:()=>pick.set(r.id,value)}}),' ',text)));})));
  const radio=(value,...text)=>h('label',null,h('input',{type:'radio',name:group,value,checked:mode===value,on:{change:()=>{mode=value;drawChoices();}}}),' ',text);
  const run=()=>{const out=model.applyImport(plan,ids,details,{mode,choice:id=>pick.get(id)??'mine',on:list.today(),factsFor:list.factsFor});if(out.why){why.textContent=out.why;return false;}
   list.put(out.ids,out.details);shown.set(franchiseId,'all');editing=null;refresh();w.close('done');say(plural(plan.good.length,'player')+' imported.');toast({title:'Watchlist imported',body:(mode==='replace'?'Your list now has ':'Merged. Your list has ')+plural(out.ids.length,'player')+'.',kind:'ok'});return true;};
  const w=windowOf({title:'Import watchlist · preview',body:[h('p',{class:'muted cap pl-file-line'},name+' · format version '+read.version+' · '+plural(read.records.length,'record')+' · nothing changes until you confirm'),
   h('table',{class:'pl-import'},h('caption',{class:'sr-only'},'What the file holds'),h('thead',null,h('tr',null,h('th',{scope:'col'},'Result'),h('th',{scope:'col',class:'num'},'Records'),h('th',{scope:'col'},'What happens'))),h('tbody',null,
    line('ok','Matched by MFL player ID',plan.matched,'Added or merged; names are display only, IDs decide'),line('clash','Conflict',plan.conflicts,who(plan.conflicts)+' already '+(plan.conflicts.length===1?'has a note':'have notes')+' here: keep mine · keep imported · keep both'),
    line('bad','Invalid',plan.invalid,plan.invalid.slice(0,3).map(r=>'Row '+r.row+': '+r.problem).join('; ')+(plan.invalid.length>3?'; and '+(plan.invalid.length-3)+' more':'')+'; flagged, not imported'),line('plain','Neutralized',plan.neutral,'Text starting with = + − or @ is kept as plain text so a spreadsheet can’t run it'))),
   choices,h('div',{class:'pl-mode',role:'radiogroup','aria-label':'How to import'},radio('merge',h('strong',null,'Merge'),' into my '+plural(ids.length,'record')),radio('replace','Replace my list (asks again before deleting)')),why,about()],
   actions:[{label:'Cancel',reason:'cancel'},{label:'Import '+plural(plan.good.length,'record'),variant:'pri',keepOpen:true,disabled:!plan.good.length,onClick:()=>{
    if(mode!=='replace'||!ids.length){run();return;}
    openDialog({title:'Replace your watchlist?',body:[h('p',null,'This deletes the '+plural(ids.length,'player')+' on your list now, with their tags and notes, and puts the '+plural(plan.good.length,'player')+' from the file there. It can’t be undone.')],actions:[{label:'Cancel',reason:'cancel'},{label:'Replace my list',variant:'pri',onClick:()=>{setTimeout(run);}}]});}}]});
  w.dialog.querySelector('.udlg-f').prepend(wipeAction(()=>w.close('done')));drawChoices();
 }

 const kept=h('p',{class:'muted cap pl-kept'},SavedLine('Kept in this browser for '+team+'. Only you can see it.',u=>u.kind==='watchlist'),snapshot.live?.rosters?null:' Status is MFL’s, as of '+asOf+'.');
 const add=PlayerPicker({id:'watch-add',label:'Add a player',index,exclude:p=>list.has(p.id),onPick:p=>{if(!list.has(p.id))list.toggle(p.id);refresh();say(called(p.id)+' is on your watchlist, priority '+list.list().length+'.');}});
 refresh();if(signedIn()&&rowsNow().some(r=>r.p&&!r.p.franchiseId))watchAdds(r=>{adds=r;later();});
 // The profile can star a player or put him in Compare while this page is behind it. A row being edited is left alone.
 onResearch(root,()=>{if(list.list().join()!==drawn&&!editing)later();markRows(result,picks,{has:()=>true});tray.draw();});
 root.append(h('div',{class:'pl-watch-bar'},add,h('div',{class:'pl-bar-end'},more.node,file)),tags,form,count,result,tray.node,kept);
 return [root];
}
