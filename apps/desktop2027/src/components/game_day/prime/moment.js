// One moment in words: its heading, who scored what, what it did to the league, and the full scoring behind it. The big spot, the feed and the details all use these.
import {h} from '../../../lib/dom.js';
import {fname} from '../../league/season_model.js';
import {openPlayerProfile} from '../../player/profile.js';
import {Shot,Face,NflLogo} from '../../player/portrait.js';
import {kindOf,milestones} from '../../../plays/moments.js';
import {etDayClock} from '../../../live/when.js';
import {Mark,headshots,one,signed,tone} from '../bits.js';
import {Field,FIELD_KEY} from './field.js';
const pts=n=>(n<0?'−':n?'+':'')+one(Math.abs(n)),wl=r=>r.w+'–'+r.l+(r.t?'–'+r.t:''),QUARTER=q=>q>4?'OT':'Q'+q;
/** His headshot, wherever Game Day shows them. */
export const Pic=(world,id)=>headshots.on?Face({...world.people[id],id}):null;
export const gameName=(world,id)=>{const g=world.games().find(x=>x.id===id);return g?g.away+' at '+g.home:null;};
/** "Q2 7:41 · 1st and goal at the NYG 4" */
export function situation(i){
 const p=i.play,down=p?.down?['1st','2nd','3rd','4th'][p.down-1]+' and '+(p.dist>=p.yl?'goal':p.dist):null,spot=down&&p.yl!=null?' at '+(p.yl===50?'midfield':'the '+(p.yl>50?p.off:p.off===p.away?p.home:p.away)+' '+(p.yl>50?100-p.yl:p.yl)):'';
 return [i.q?QUARTER(i.q)+(i.clock?' '+i.clock:''):i.clock,down?down+spot:null].filter(Boolean).join(' · ');
}
const WHY={review:'Changed on review',after:'Changed after the game',updated:'Play updated'};
/** What the big spot and the feed call it. League news first: that is what an owner is here for. */
export function heading(i){
 const lead=i.impact.pairs.find(p=>p.taken&&p.progress>.4);if(i.kind==='correction')return WHY[i.why];if(lead)return 'Lead change';if(i.impact.high&&i.impact.high.progress>.4)return i.impact.high.level?'Level for the weekly high':'New weekly high score';
 if(i.kind==='change')return i.why==='matched'?'Score matched to MFL':'MFL score change';return {touchdown:'Touchdown',turnover:'Turnover',safety:'Safety',sack:'Sack','field goal':i.play.made?'Field goal':'Missed field goal',punt:'Punt',none:'Scoring play'}[kindOf(i.play)];
}
/** What it did, a sentence for each matchup it touched, the weekly high and All-Play. mine: my team, which comes first. */
export function effects(i,mine=null){
 const out=[],first=x=>(x===mine?0:1);
 for(const p of [...i.impact.pairs].sort((a,b)=>Math.min(first(a.a),first(a.b))-Math.min(first(b.a),first(b.b)))){const up=p.now>=0?p.a:p.b,down=p.now>=0?p.b:p.a,by=one(Math.abs(p.now)),label=p.label?p.label+': ':'';
  out.push({big:Boolean(p.taken||p.tied),text:label+(p.tied?fname(p.a)+' and '+fname(p.b)+' are level':p.taken?fname(up)+' takes the lead from '+fname(down)+', by '+by:p.now===p.was?fname(up)+' still leads '+fname(down)+' by '+by:fname(up)+' leads '+fname(down)+' by '+by+(Math.sign(p.was)===Math.sign(p.now)?', '+(Math.abs(p.now)>Math.abs(p.was)?'up':'down')+' from '+one(Math.abs(p.was)):''))});}
 for(const m of milestones(i))out.push({big:true,text:m.player?null:fname(m.team)+' reaches '+m.points+' points'});
 if(i.impact.high){const x=i.impact.high;out.push({big:true,text:fname(x.id)+(x.level?' is level with '+fname(x.over)+' for the weekly high score, '+one(x.points):' has the weekly high score'+(x.kept?' alone, ':', ')+one(x.points)+(x.kept?'':', passing '+fname(x.over)))});}
 for(const t of [...i.impact.teams].sort((a,b)=>first(a.id)-first(b.id)))if(t.allPlay[0]&&t.allPlay[1]&&(t.allPlay[0].w!==t.allPlay[1].w||t.allPlay[0].l!==t.allPlay[1].l))out.push({big:false,text:fname(t.id)+' All-Play '+wl(t.allPlay[1])+', was '+wl(t.allPlay[0])});
 return out.filter(n=>n.text);
}
/** What a player reached with this one: ' · 30 points for the week'. */
export const reached=(i,id)=>{const m=milestones(i).find(m=>m.player===id);return m?' · past '+m.points+' for the week':'';};
const said=(world,c)=>[world.people[c.id].pos,world.people[c.id].team].join(' ');
export const NameButton=(world,id,cls='pt-name')=>h('button',{type:'button',class:'ubtn fo-player '+cls,'data-player':id,on:{click:e=>openPlayerProfile(id,e.currentTarget)}},world.people[id].name);
/** A correction in numbers: what was first scored, what it was just before when it has changed twice, what it is now, and the difference. A bonus it moved on a later play is said beside it. */
export const Change=x=>h('span',{class:'pt-change'},h('span',null,h('small',null,'First scored'),' ',h('b',null,pts(x.first??x.was))),x.first===undefined?null:h('span',null,h('small',null,'Then'),' ',h('b',null,pts(x.was))),h('span',null,h('small',null,'Now'),' ',h('b',null,pts(x.now))),h('span',null,h('small',null,'Change'),' ',h('b',{class:tone(x.change)},signed(x.change))),x.total===x.change?null:h('span',null,h('small',null,'Yardage bonus on another play'),' ',h('b',{class:tone(x.total-x.change)},signed(Math.round((x.total-x.change)*10)/10))));
/** The big spot. bio: jersey numbers and photos once they are read. */
export function Stage({world,item,mine,bio,quiet}){
 if(!item)return h('div',{class:'pt-stage ondark is-waiting'},h('p',{class:'pt-kick'},'Prime Time'),h('p',{class:'pt-wait'},quiet));
 const on=item.kind==='correction'?item.what.filter(x=>x.starter):item.credits.filter(c=>c.starter),lead=on[0]??(item.what??item.credits)[0],field=item.play?Field(item.play):null,news=effects(item,mine),p=world.people[lead.id],g=gameName(world,item.game);
 return h('div',{class:'pt-stage ondark is-'+(item.play?kindOf(item.play).replaceAll(' ','-'):'change'),'data-key':item.key},h('p',{class:'pt-kick'},h('b',null,heading(item)),h('span',null,[g,situation(item)].filter(Boolean).join(' · '))),
  h('div',{class:'pt-body'},h('div',{class:'pt-who','data-nfl':p.team},Shot({...p,id:lead.id},bio(lead.id)),h('div',null,NameButton(world,lead.id,'pt-name pt-hero'),h('p',{class:'pt-of'},NflLogo(p.team),said(world,lead),' · ',Mark(lead.franchise,'matchupBand'),' ',fname(lead.franchise)),
    item.kind==='correction'?Change(lead):h('p',{class:'pt-big'},h('b',{class:lead.points<0?'gd-down':null},pts(lead.points)),h('span',null,lead.say+reached(item,lead.id))))),
   on.length>1?h('ul',{class:'pt-also'},on.slice(1,4).map(c=>h('li',null,Pic(world,c.id),Mark(c.franchise,'matchupBand'),h('span',null,NameButton(world,c.id),h('small',null,c.say+' · '+fname(c.franchise)+reached(item,c.id))),h('b',{class:(c.change===undefined?c.points:c.total)<0?'gd-down':null},item.kind==='correction'?signed(c.total):pts(c.points))))):null,
   field?h('figure',{class:'pt-figure'},field.node,h('figcaption',null,field.words)):null),
  item.changed?h('p',{class:'pt-wait'},'Scored differently later: see the correction in the list.'):null,news.length?h('ul',{class:'pt-news'},news.slice(0,3).map(n=>h('li',{class:n.big?'is-big':null},n.text))):null);
}
/** Under the big spot: hold it still, step through the big moments, and the play with its scoring. newer: big moments since the one on screen. */
export function StageTools({item,held,older,newer,onHold,onStep,onDetails}){
 const step=(way,words,on)=>h('button',{type:'button',class:'ubtn sm','data-fk':'pt-step-'+way,disabled:!on,on:{click:()=>onStep(way==='on'?1:-1)}},words);
 return h('div',{class:'pt-stage-tools ondark'},h('button',{type:'button',class:'ubtn sm','data-fk':'pt-open',on:{click:()=>onDetails(item)}},'Play and scoring'),h('span',{class:'pt-steps'},step('back','‹ Earlier',older),
  h('button',{type:'button',class:'ubtn sm','data-fk':'pt-hold','aria-pressed':String(held),on:{click:onHold}},held?'Back to the latest':'Hold'),step('on','Later ›',newer)),held?h('small',{role:'status'},newer?'Held. '+newer+(newer===1?' newer big moment':' newer big moments'):'Held. Nothing newer yet'):null);
}
/** Every line behind a moment's points, the drawing, and what it did. bench: show players who don't count too. */
export function Details({world,item,mine,bench,onPoints,delay=null}){
 const field=item.play?Field(item.play):null,list=item.credits.filter(c=>c.starter||bench),news=effects(item,mine);
 return h('div',{class:'pt-detail'},field?h('figure',{class:'pt-figure'},field.node,h('figcaption',null,field.words,field.node?h('small',null,FIELD_KEY):null)):null,
  item.kind==='correction'?h('div',{class:'pt-lines'},item.what.filter(x=>x.starter||bench).map(x=>h('div',null,h('strong',null,NameButton(world,x.id)),Change(x),h('p',{class:'gd-soft'},'First: '+x.wasSay+'. Now: '+x.say+'.')))):null,
  item.changed?h('p',{class:'gd-soft'},'This is the play as it was first scored. It was changed later.'):null,item.explained?.length?h('p',{class:'gd-soft'},'MFL’s number came first. The play behind it is in the list now, and its points are counted once.'):null,
  item.play?h('div',{class:'pt-lines'},list.map(c=>h('table',null,h('caption',null,NameButton(world,c.id)),h('tbody',null,c.lines.map(([w,n])=>h('tr',null,h('th',{scope:'row'},w),h('td',{class:n<0?'gd-down':null},pts(n)))),h('tr',{class:'is-total'},h('th',{scope:'row'},'This play'),h('td',null,pts(c.points))),h('tr',null,h('th',{scope:'row'},'His points now'),h('td',null,h('button',{type:'button',class:'gd-link','data-fk':'pt-pts:'+item.key+':'+c.id,on:{click:e=>onPoints(c.id,e.currentTarget)}},one(world.points(c.id)))))))))
   :item.kind==='change'?h('p',null,'MFL gives points, not the play behind them. ',list.map(c=>[h('button',{type:'button',class:'gd-link','data-fk':'pt-pts:'+item.key+':'+c.id,on:{click:e=>onPoints(c.id,e.currentTarget)}},'How '+world.people[c.id].name+' has scored'),' '])):null,
  news.length?h('ul',{class:'pt-news'},news.map(n=>h('li',{class:n.big?'is-big':null},n.text))):null,item.happened?h('p',{class:'gd-soft'},'Played at '+etDayClock(item.happened*1000)+(delay!==null?', here '+delay+' seconds later':'')+'.'):null);
}
export {pts};
