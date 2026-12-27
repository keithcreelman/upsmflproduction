// One bracket: three rounds with lines that follow the winning teams, then the placement games. A game opens its details.
import {ownOr} from '../../kit/own.js';
import {h,clear} from '../../../lib/dom.js';
import {s} from '../../../lib/svg.js';
import {openWindow} from '../window.js';
import {matchupHref} from '../../standings/scores_verified.js';
import {openPlayerProfile} from '../../player/profile.js';
import {playerIndex,playerName} from '../../../data/player_index.js';
import {lineupsOf} from '../../league/season_model.js';
import {HeadToHead} from '../matchup.js';
import {PICKS,SIDES} from '../../../data/playoffs_rules.js';
import {seedText,inGame,ifResult,currentHolder,firstRoundPlaces,pickLabel,draftRows,bracketsOf} from './model.js';
import {Mark,Yours,Status,Section,Note,nameOf,isYou,f1,money,gameName,placesText,standingLine,standingLines,NOT_SAVED} from './words.js';
const terminal=g=>Boolean(PICKS[g.side]?.[g.id]);
/** The prize each result of a last game pays, by the season's own list. */
const prizes=(view,g)=>g.side==='championship'&&view.payouts?.[g.id]?view.payouts[g.id]:[null,null];
function Row(view,side,g,x){
 if(!x.id)return h('span',{class:'po-row po-open'},h('span',{class:'po-seed'}),h('span',{class:'po-name'},x.text,x.hint?h('small',null,'Now '+nameOf(view,x.hint)):null));
 const won=g.winner===x.id,tied=g.tied,you=isYou(view,x.id),live=g.status==='live';
 return h('span',{class:'po-row'+(won?' is-won':g.winner?' is-lost':'')+(you?' is-you':''),'data-team':x.id},h('span',{class:'po-seed'},seedText(side,x.id)),Mark(view,x.id),
  h('span',{class:'po-id'},h('span',{class:'po-name'},nameOf(view,x.id),you?Yours(view):null,live?h('small',null,!x.started?'Not started':[x.playing!=null?x.playing+' playing':null,x.toPlay!=null?x.toPlay+' to play':null,x.projected!=null?'proj '+f1(x.projected):null].filter(Boolean).join(' · ')):null),
   won?h('span',{class:'po-won'},g.id==='final'&&g.official==='official'?(g.side==='championship'?'Champion':'Winner'):'Won'):tied?h('span',{class:'po-won po-tied'},'Tied'):null),
  g.status==='noScores'?h('span',{class:'po-none'},'Not available'):x.points!=null?h('b',{class:'po-score'},f1(x.points)):null);
}
function Foot(view,g){
 if(!terminal(g)||!view.format?.draft)return null;
 const [w,l]=PICKS[g.side][g.id],[a,b]=prizes(view,g),say=(n,m)=>'earns '+pickLabel(n)+(m?' and '+money(m):'');
 return h('span',{class:'po-foot'},g.tied?'Tied. The league has no rule yet for who takes '+pickLabel(w)+'.':'Winner '+say(w,a)+' · loser '+say(l,b));
}
function Game(view,side,g){
 const mine=inGame(g,view.me);
 return h('button',{type:'button',class:'po-game po-g-'+g.status+(g.status==='final'?' po-is-'+g.official:'')+(mine?' is-mine':'')+(g.id==='final'?' po-title':''),'data-game':g.side+'-'+g.id,'data-fk':'po:'+g.side+'-'+g.id,on:{click:e=>openGame(view,side,g,e.currentTarget)}},
  h('span',{class:'po-game-h'},h('span',null,gameName(g)),Status(view,g)),g.slots.map(x=>Row(view,side,g,x)),Foot(view,g));
}
const Bye=(view,side,id)=>h('div',{class:'po-game po-bye'+(isYou(view,id)?' is-mine':''),'data-game':'bye-'+id},h('span',{class:'po-row'+(isYou(view,id)?' is-you':''),'data-team':id},h('span',{class:'po-seed'},seedText(side,id)),Mark(view,id),h('span',{class:'po-name'},nameOf(view,id),isYou(view,id)?Yours(view):null),h('span',{class:'po-byes'},'Bye')));
const Missing=(view,title)=>h('div',{class:'po-game po-nogame'},h('span',{class:'po-game-h'},h('span',null,title)),h('span',{class:'po-row po-open'},h('span',{class:'po-name'},'No game is saved for '+view.season)));

/** Lines follow a team from the game it won, or its bye, to its next game. Drawn from where the cards are, so they always meet. */
function draw(box,svg,side,me,semis){
 clear(svg);const B=box.getBoundingClientRect();if(!B.width||getComputedStyle(svg).display==='none')return;
 svg.setAttribute('viewBox','0 0 '+B.width+' '+B.height);
 const row=(game,team)=>box.querySelector('[data-game="'+game+'"] [data-team="'+team+'"]'),lines=[],{g1,g2,g3,g4,final}=side.games;
 const link=(from,to,team,turn)=>{const a=row(from,team),b=row(to,team);if(!a||!b)return;const p=a.closest('.po-game').getBoundingClientRect(),q=b.closest('.po-game').getBoundingClientRect(),r=a.getBoundingClientRect(),t=b.getBoundingClientRect();
  const x1=p.right-B.left,x2=q.left-B.left,y1=r.top+r.height/2-B.top,y2=t.top+t.height/2-B.top,mid=x1+(x2-x1)*turn;lines.push([team===me,s('path',{class:'po-line'+(team===me?' is-mine':''),d:`M${x1} ${y1}H${mid}V${y2}H${x2}`})]);};
 for(const [semi,turn] of [[semis[0],1/3],[semis[1],2/3]])for(const x of semi?.slots??[])if(x.id){const from=[g1,g2].find(g=>g.winner===x.id);link(from?side.key+'-'+from.id:'bye-'+x.id,side.key+'-'+semi.id,x.id,turn);}
 for(const x of final?.slots??[])if(x.id){const from=[g3,g4].find(g=>g?.winner===x.id);if(from)link(side.key+'-'+from.id,side.key+'-final',x.id,1/2);}
 svg.append(...lines.sort((a,b)=>a[0]-b[0]).map(([,p])=>p));
}
/** Top to bottom: {byes, first, semis}. A past season without seeds is ordered by the semifinal each team reached, so its lines never cross. */
function columnOrder(view,side){
 const g=side.games,byes=side.byes;if(view.current||side.seeds?.length||!g.g3||!g.g4)return {byes,first:[g.g2,g.g1],semis:[g.g4,g.g3]};
 const semis=inGame(g.g4,byes[0])?[g.g4,g.g3]:[g.g3,g.g4],up=[g.g2,g.g1].find(x=>x?.winner&&inGame(semis[0],x.winner))??g.g2;
 return {byes,first:[up,up===g.g2?g.g1:g.g2],semis};
}
function Rounds(view,side){
 const g=side.games,svg=s('svg',{class:'po-lines','aria-hidden':'true',preserveAspectRatio:'none'}),{byes:[top,low],first:[first,second],semis}=columnOrder(view,side),card=x=>x?Game(view,side,x):null;
 const round=(i,title,cards,more='')=>h('div',{class:('po-round '+more).trim()},h('h4',null,h('span',null,title),' ',h('small',null,'Week '+view.weeks[i])),h('div',{class:'po-cards'},cards));
 const box=h('div',{class:'po-rounds'},svg,round(0,'Round 1',[top&&Bye(view,side,top),card(first),card(second),low&&Bye(view,side,low)],'po-r1'),round(1,'Semifinals',semis.map(card),'po-r2'),round(2,'Final',[card(g.final)],'po-r3'));
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>draw(box,svg,side,view.me,semis)).observe(box);
 return box;
}
const byWeek=(view,side)=>h('div',{class:'po-weeks'},view.weeks.map(w=>{const list=side.list.filter(g=>g.week===w);return h('div',null,h('h4',null,h('span',null,'Week '+w)),list.length?list.map(g=>h('div',{class:'po-game'},g.slots.map(x=>Row(view,side,g,x)))):Note('No games'));}));
export function Bracket(view,key,shown){
 const side=bracketsOf(view)[key],rule=SIDES[key],final=side.games?.final,title=side.list?'Outside the playoffs':rule.name;
 const aside=side.list?null:final?.winner?[final.official==='official'?'Winner: ':'Provisional winner: ',h('b',null,nameOf(view,final.winner))]:final?.tied?'The final is tied, and the league has no rule for that yet':rule.aim;
 const played=view.current?view.weeks.filter(w=>[...Object.values(side.games)].some(g=>g.week===w&&g.status==='final')):[];
 return Section({id:'po-'+key,title,side:aside,more:'po-side'+(shown?'':' po-away'),children:side.list?[Note(view.format.other),byWeek(view,side)]:[
  Rounds(view,side),view.current&&!side.games.g3.slots.every(x=>x.id)?Note('After Round 1 the teams are reseeded: seed '+rule.mark+'1 plays the lowest seed left.'):null,side.offRule?Note('These semifinals are the pairings MFL lists. Reseeding would pair them the other way.'):null,
  h('div',{class:'po-placing'},h('h4',null,h('span',null,'Placement games')),h('div',null,side.games.placement?Game(view,side,side.games.placement):Missing(view,'5th-place game')),h('div',null,side.games.third?Game(view,side,side.games.third):Missing(view,'3rd-place game'))),
  played.length?Note(standingLines(view,played)):null]});
}

// ---------- one game ----------
const Fact=(label,value)=>h('div',null,h('dt',null,label),h('dd',null,value));
function scorers(view,g){
 if(!view.current||!['final','live'].includes(g.status))return null;
 const rows=lineupsOf(view.snapshot,g.week),index=playerIndex(view.snapshot),teams=g.slots.map(x=>({x,best:(rows.find(r=>r.franchiseId===x.id)?.players??[]).filter(p=>p.status==='starter'&&Number.isFinite(p.points)&&index?.byId.get(p.playerId)).sort((a,b)=>b.points-a.points).slice(0,3)}));
 if(teams.some(t=>!t.best.length))return null;
 return h('div',{class:'po-best'},teams.map(({x,best})=>h('div',null,h('h3',null,'Top starters, '+nameOf(view,x.id)),h('ul',null,best.map(p=>h('li',null,h('button',{type:'button',class:'ubtn fo-player','data-player':p.playerId,on:{click:e=>openPlayerProfile(p.playerId,e.currentTarget,{snapshot:view.snapshot})}},playerName(index.byId.get(p.playerId))),' ',h('b',null,f1(p.points))))))));
}
function openGame(view,side,g,opener){
 const facts=[],known=g.slots.every(x=>x.id),pay=prizes(view,g),next=g.week+1,past=g.status==='final';
 if(['g1','g2'].includes(g.id))facts.push([past?'Winner went to':'Winner goes to','Semifinals, Week '+next],[past?'Loser went to':'Loser goes to','5th-place game, Week '+next]);
 else if(['g3','g4'].includes(g.id))facts.push([past?'Winner went to':'Winner goes to',SIDES[g.side].final+', Week '+next],[past?'Loser went to':'Loser goes to','3rd-place game, Week '+next]);
 else if(view.format?.draft&&PICKS[g.side][g.id])['Winner','Loser'].forEach((who,i)=>facts.push([who,'Earns pick '+pickLabel(PICKS[g.side][g.id][i])+(pay[i]?' and '+money(pay[i]):'')]));
 if(!past)facts.push(terminal(g)?['If it’s tied','The league has no rule yet for a tie in this game']:['If it’s tied',known&&seedText(side,g.slots[0].id)?nameOf(view,g.slots[0].id)+' goes through as the higher seed':'The higher seed goes through']);
 else if(g.tied)facts.push(['Tied',g.winner?nameOf(view,g.winner)+' went through as the higher seed':'The league has no rule yet for a tie in this game']);
 if(view.current){
  const places=firstRoundPlaces(view),year=view.season+1;
  if(known)for(const x of g.slots){const holder=currentHolder(view.snapshot,x.id),open=view.sides&&!g.winner&&!g.tied?ifResult(side,g,x.id):null,who=holder===null?NOT_SAVED.toLowerCase():isYou(view,holder)?ownOr(view.me,'you','this team'):nameOf(view,holder);
   facts.push([nameOf(view,x.id)+'’s '+year+' first',[!view.sides?placesText(places.get(x.id).places):open?'Win: '+placesText(open.win)+'. Lose: '+placesText(open.lose)+'.':'Lands at '+placesText(places.get(x.id).places)+'.',h('small',null,holder===x.id?'Own pick':'Held by '+who)]]);}
 }else if(terminal(g))for(const x of g.slots){const r=draftRows(view).find(r=>r.team===x.id);if(r)facts.push([nameOf(view,x.id)+'’s '+view.draft.year+' first',['Landed at '+placesText(r.places)+'.',h('small',null,'Used by '+(view.nextTeams?.[r.usedBy]?.name??NOT_SAVED.toLowerCase()))]]);}
 const goTo=mine=>()=>{location.hash=matchupHref({week:g.week,franchiseA:g.slots[0].id,franchiseB:g.slots[1].id},view.me);},mine=inGame(g,view.me);
 const shown=openWindow({title:gameName(g)+', Week '+g.week,returnFocus:opener,body:h('div',{class:'po-dialog'},h('div',{class:'po-game po-g-'+g.status+(past?' po-is-'+g.official:'')},g.slots.map(x=>Row(view,side,g,x))),h('p',{class:'po-where'},SIDES[g.side].name,' · ',Status(view,g)),
   view.current&&past?Note(standingLine(view,g.week)):g.status==='noScores'?Note('This page doesn’t have the scores for this game. Nothing is shown in their place.'):null,h('dl',{class:'gd-detail'},facts.map(([a,b])=>Fact(a,b))),scorers(view,g),view.current&&known?h('section',{class:'po-compare'},h('h3',null,'How the teams compare'),HeadToHead(view.snapshot,...(mine&&g.slots[1].id===view.me?[g.slots[1].id,g.slots[0].id]:g.slots.map(x=>x.id)))):null),
  actions:view.sides&&view.current&&known?[{label:mine?'Open the matchup':'Open the scoreboard',variant:'pri',reason:'go',onClick:goTo(mine)}]:[]});
 shown.dialog.querySelector('.udlg-h button').focus();return shown;   // the window opens at its top, not at the comparison further down
}
