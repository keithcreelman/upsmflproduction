// The bid panel: one side panel with who he is, what the bid does to this team's money and spots, every check, the exact words of what will be sent, and one button.
// It opens on the room's one action window (finalStep), so a press sends once and the same panel turns into the receipt. Submitting is not winning, and it says so.
import {h} from '../lib/dom.js';
import {Money} from '../components/money/money.js';
import {FranchiseCell} from '../components/cell/cell.js';
import {franchiseById} from '../data/sim_franchises.js';
import {moneyExact,plural} from '../format/index.js';
import {MFL_PAGES} from '../data/league_links.js';
import {cutBlock} from './replay.js';
import {whyNotBid,whyNotNominate,takesBids} from './auction_model.js';
import {finalStep,practiceTag} from './room_kit.js';
import {MaximumLines,rangeOf,HOLD_RULE,SectionHead,AtMost,ERA_WIN,mostBasis,isMflTime,CLOSING} from './auction_parts.js';
import {shortSpan,opensFor} from './auction_facts.js';
const fname=id=>franchiseById(id).name,row=(k,v,note)=>h('div',null,h('dt',null,k,note?h('small',null,note):null),h('dd',null,v));
/** ask: only the commissioner can say. It is its own state, never a pass and never a plain no. */
const MARK={ask:['?','Ask the commissioner first'],ok:['✓','Passed'],no:['✕','Not allowed'],open:['!','Not verified'],info:['i','For your information']};
const check=([state,title,note])=>h('li',{class:'is-'+state},h('span',{class:'ar-check-mark','aria-hidden':'true'},MARK[state][0]),h('span',null,h('span',{class:'sr-only'},MARK[state][1]+': '),h('b',null,title),note?h('small',null,note):null));
/** The reasons that are about players, not money. */
const ROSTER=['roster_full','over_if_all_won','spots_needed'];
/** Every check, for the amount in the box now. A check this copy can't make says so; it never counts as passed. */
export function checksFor(c,id,amount,{nominate=false,why=null}={}){
 const m=c.model,p=m.board.byPlayer.get(id),step=moneyExact(c.rules.increment),bidding=nominate?[m.window.phase==='open'||m.window.phase==='final'?'ok':'no','Nominations are open; whole steps of '+step]:p?.state==='closing'&&takesBids(m,p)?['open',CLOSING,'His '+(isMflTime(p)?'time':'estimated time')+' has passed and MFL hasn’t recorded a result yet. The server asks MFL when you submit.']:[takesBids(m,p)?'ok':'no','Bidding is open; whole steps of '+step,'MFL runs the clock and has the last word on when it closes.'];
 if(!c.faa){const more=amount-(m.status(p??{bidders:new Set()})==='Leading'?p.price:0);return [['ok','In the confirmed pool of expired rookies'],bidding,['info','No cap ceiling, roster limit or reserve applies in this auction','For planning: your bids here would come to at least '+moneyExact(m.me.leadingFor+Math.max(0,more))+'. A shortfall later never blocks a bid now.']];}
 const cut=cutBlock(c.data,c.team,id),most=c.most(id),known=most?.known&&c.known(),s=m.me.stand,leads=p&&p.wonAt===null&&m.status(p)==='Leading',after=s?s.withLeads+(leads?0:1):null;
 const full=ROSTER.includes(most?.code),count=after===null?null:'Roster: '+after+' of '+c.rules.rosterMost+' if you win him and everyone you lead';
 return [cut.ok?['ok','Eligible: you didn’t release him this offseason while he was under contract']:cut.code==='own_cut'?['no','Not eligible: you released him',cut.why]:['ask','Ask the commissioner first',cut.why],
  !known?['open','Affordability: Not verified',most?.why??'A figure is missing.']:most.code==='own_cut'?['open','Affordability: not worked out','The eligibility check comes first.']:full?['open','Affordability: not worked out','The roster check comes first.']:most.code?['no','Affordability',most.why]:amount>most.most?['no','Affordability','That’s more than your maximum of '+moneyExact(most.most)+' for him.']:c.live?['info','Within the maximum this board shows','The server checks the bid against MFL when you submit. Only that check counts.']:['open','Affordability: Not verified','The amount is within this estimate, but the '+c.season+' record can’t prove what you could afford. In a live auction the server’s own check decides.'],
  after===null?['open','Roster limit: Not verified']:full?['no',count,most.why]:['ok',count,c.rules.rosterLeast+' when the auction closes.'],bidding];
}
/**
 * c: the room (auction_room.js). nominate: his first bid opens at the opening price. held: this team's own maximum on him now.
 * send(amount): one request to the practice stand-in or the room server; without practice the last step says that nothing was sent.
 */
export function openBidPanel(c,{id,least,held=null,leads=false,nominate=false,opener,send,after,onClose}){
 const p=c.model.board.byPlayer.get(id),kept=c.plan.get(id),practice=c.room.practice,verb=nominate?'nomination':'bid';let amount=least,closed=false;
 const input=h('input',{id:'lr-amount',class:'field',type:'number',inputmode:'numeric',min:least,step:c.rules.increment,value:least,autocomplete:'off','aria-describedby':'lr-amount-why','data-no-record':''}),error=h('p',{id:'lr-amount-why',role:'status',class:'lr-why'}),figure=h('span',{class:'ar-input-figure'}),checks=h('ul',{class:'ar-checks'}),exact=h('ul',{class:'kit-lines ar-exact'});
 const target=h('input',{id:'lr-target',class:'field',type:'number',inputmode:'numeric',min:c.rules.increment,step:c.rules.increment,value:kept?.target??'',autocomplete:'off','data-no-record':''}),note=h('input',{id:'lr-note',class:'field',type:'text',maxlength:120,value:kept?.note??'',autocomplete:'off','data-no-record':''});
 const keep=()=>{const t=Number(target.value);c.plan.set(id,{target:t>0&&t%c.rules.increment===0?t:null,note:note.value.trim()});};target.addEventListener('change',keep);note.addEventListener('change',keep);
 const why=()=>c.room.lostAt!==null?'The board isn’t up to date. '+c.staleText:input.value.trim()===''?'Enter your maximum.':nominate?whyNotNominate(c.model,{replay:c.data,player:id,who:c.who,amount}):whyNotBid(c.model,{replay:c.data,player:id,amount,who:c.who});
 const lines=()=>[nominate?'You nominate '+c.nameOf(id)+'. He opens at '+moneyExact(c.rules.opening)+' with you in the lead.':(leads?'You raise your maximum on ':'You bid on ')+c.nameOf(id)+'.','Your maximum: '+moneyExact(amount)+'. Only you see it.',nominate?(c.model.me.left===Infinity?'Last day to nominate: there is no limit today.':'You have '+plural(c.model.me.left,'nomination')+' left '+(c.faa?'today':'in this window')+'.'):'Price now: '+moneyExact(p.price)+'. '+(leads?'You lead.':'Leader: '+fname(p.leader)+'.'),held!==null?'This replaces your '+(practice?'practice ':'')+'maximum of '+moneyExact(held)+'.':null,
  nominate?'He stays open for '+c.rules.clock/3600000+' hours after the last change of leader.':'If someone else’s maximum is the same or higher, you’re outbid right away.',c.faa?null:'If you win him you must keep him until the Free Agent Auction closes. His salary counts this season.'].filter(Boolean);
 const label=()=>'Submit '+(practice?'practice ':'')+verb+' · '+moneyExact(amount);
 const most=c.faa?c.most(id):null,known=!!most?.known&&!most.code&&c.known(),open=c.faa?opensFor(c.model.me.stand,c.posOf(id)):'';
 const panel=[practice?practiceTag('Practice. Nothing goes to MFL.'):null,h('p',{class:'ar-sheet-sub'},[c.placeOf(id),c.faa?null:c.pastOf(id),nominate?'not nominated yet':(p.nominatedBy?'nominated by '+fname(p.nominatedBy)+' · ':'')+(p.state==='closing'?CLOSING.toLowerCase().replace('mfl','MFL'):'bidding closes in '+shortSpan(p.closesAt-c.model.now)+(isMflTime(p)?' (MFL’s time)':' (league estimate; MFL runs the clock)'))].filter(Boolean).join(' · ')),
  h('dl',{class:'ar-kv'},c.stats.known?row(c.stats.season+' season',c.lastText(id)):null,nominate?row('Opening price',Money({value:c.rules.opening})):[row('Current bid (public)',Money({value:p.price})),row('High bidder',[FranchiseCell({franchise:franchiseById(p.leader)}),!c.faa&&c.expiredFrom(id)===p.leader?h('small',null,'original franchise, equal terms'):null]),row('Their maximum',h('span',{class:'muted'},leads?'that’s you':'private · never shown'))],held!==null?row('Your '+(practice?'practice ':'')+'maximum now',Money({value:held}),'Only you see it'):null,row('Lowest maximum you can enter',Money({value:least}))),
  h('section',null,SectionHead('Your maximum','private to you · MFL bids in steps of '+moneyExact(c.rules.increment)+' up to it'),h('div',{class:'ar-input'},h('label',{for:'lr-amount'},'Bid up to'),input,figure),error),
  c.faa?h('section',null,SectionHead('Maximum bid for '+c.nameOf(id)),h('div',{class:'ar-sheet-most'},known?[h('strong',null,AtMost(most.most)),h('b',{class:'ar-upper'},'upper bound'),h('span',{class:'muted cap'},mostBasis(c))]:h('strong',null,rangeOf(c,most)??(most?.known&&most.code?'None now':'Not verified'))),known?h('details',{class:'ar-parts',open:true},h('summary',null,'Details: how this maximum is built'),MaximumLines(c,id),h('p',{class:'muted cap'},HOLD_RULE)):h('p',{class:'ar-why'},most?.why??''),open?h('p',{class:'muted cap'},'He plays a position you still need: '+open+'.'):null,most?.warn?h('p',{class:'ar-why'},most.warn):null):null,
  h('section',null,SectionHead('Checks before you submit'),checks),c.faa?null:h('section',null,SectionHead('If you win'),h('dl',{class:'ar-kv'},ERA_WIN(c).map(([k,v])=>row(k,v)))),
  h('section',null,SectionHead('Exactly what you’re submitting'),exact),
  h('details',{class:'lr-plan'},h('summary',null,'My private notes'),h('div',{class:'au-bid-field'},h('label',{for:'lr-target'},'My target price'),target),h('div',{class:'au-bid-field'},h('label',{for:'lr-note'},'Note'),note),h('p',{class:'muted cap'},'Kept in this browser only. They’re never sent.')),
  h('p',{class:'ar-not-win'},h('b',null,'Submitting is not winning.'),' You’ll see Bid placed once MFL reads the bid back, Leading or Outbid as MFL shows it, and Won only when bidding closes and MFL records the win. No answer reads Not confirmed, and it’s never sent again by itself.'),
  h('p',null,h('a',{class:'ulink',href:MFL_PAGES.auction.href,target:'_blank',rel:'noopener noreferrer'},'Classic MFL auction page (backup)'))].filter(Boolean);
 const step=finalStep({title:(nominate?'Nominate · ':leads?'Raise your maximum · ':'Bid · ')+c.nameOf(id),lines:[],confirm:label(),opener,after,practice:practice?()=>send(amount):null});
 step.layer.classList.add('ar-sheet-layer');step.dialog.querySelector('.kit-action').replaceChildren(...panel);
 const go=step.dialog.querySelector('.udlg-f .ubtn.pri');step.dialog.querySelector('.udlg-h').append(h('button',{type:'button',class:'ar-x','aria-label':'Close',on:{click:()=>{if(!step.busy)step.close('cancel');}}},'×'));
 const tell=()=>{
  if(closed||step.busy||!go.isConnected)return;amount=Number(input.value);const no=why(),bad=!!no,typed=input.value!=='';
  error.textContent=bad?c.say(no):'';if(bad)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');go.disabled=bad;go.textContent=bad?'Submit '+(practice?'practice ':'')+verb:label();
  figure.textContent=typed&&Number.isFinite(amount)?moneyExact(amount):'';checks.replaceChildren(...checksFor(c,id,amount,{nominate}).map(check));exact.replaceChildren(...(bad?[h('li',null,'Nothing can be submitted yet. The reason is under your maximum.')]:lines().map(t=>h('li',null,t))));
 };
 const close=step.close;step.close=reason=>{closed=true;close(reason);onClose?.();};
 input.addEventListener('input',tell);tell();input.focus();input.select();
 return {tell,id};
}
