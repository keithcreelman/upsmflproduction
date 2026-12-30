// Home in the offseason, in two parts (approved December 29, 2026). Early: contracts, cuts, tags, cap room and deadlines, until the tag deadline has passed. Then draft and
// auction preparation: picks and what they cost, money, players to sign and open starting spots. Home only sums up and points to the page where each choice is made.
// Every figure is another page's own: the Cap Plan with no moves in it (desk.js none, plan_money.js spendOf), Front Office › Next Season (depthOf), Decisions & Cap Plan's
// tags and cuts, Rookie Draft's picks (draftPlan). Nothing is worked out here except how a list is put in order.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {plural,weekdayDateLabel,moneyExact} from '../../format/index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {officeTeam,cutEffect} from '../../data/cap_team.js';
import {reviewWords} from '../../data/tag_status.js';
import {LIM,hi,lo,neg} from '../../data/planner.js';
import {seasonState,contractSeason} from '../../data/league_season.js';
import {roomBasis,rolledBasis} from '../../data/cap_room.js';
import {startersAWeek,startableWeeks} from '../../data/starter_level.js';
import {draftPlan} from '../draft/order_model.js';
import {placesText} from '../game_day/playoffs/words.js';
import {openDesk,endingOf,Amount,words,known,NameLink,countWords} from '../front_office/desk.js';
import {depthOf} from '../front_office/next_season_view.js';
import {openStarts} from '../front_office/plan_board.js';
import {spendOf,whyAtMost} from '../front_office/plan_money.js';
import {Spot,offseasonSteps} from './season_view.js';
const link=(text,route)=>h('a',{class:'ulink',href:'#/'+route},text,' ',icon('arrow-right')),fname=id=>franchiseById(id)?.name??'Not available',small=(...x)=>h('small',null,...x);
const fact=(label,value,...note)=>h('div',null,h('dt',null,label),h('dd',null,h('b',null,value),small(...note))),facts=rows=>h('dl',{class:'hoff-facts'},rows),plain=amount=>'$'+Math.round(amount).toLocaleString('en-US');
/** 'prep' once the tag deadline of the season being planned has passed, 'early' before it and while nobody has set it. */
export function stageOf(snapshot,today){const d=snapshot.calendar?.rows?.find(r=>r.season===seasonState(snapshot,today).planning&&r.key==='tagDeadline')?.start??null;return d!==null&&d<today?'prep':'early';}
/** The planner for one team, or null when the season its contracts are for can't be told: no contracts here, or contracts older than the results. */
export function offDesk(snapshot,id){
 if(!snapshot.contracts||!snapshot.rosters||contractSeason(snapshot)<snapshot.season)return null;
 const team=officeTeam(snapshot,id);return team?.rows?.length?openDesk(snapshot,team):null;
}
/**
 * The signed players next season, by where they are now, and how that and the rookies come to the 27 a team needs: {active, ir, taxi, rookies, unplaced, have, least, need}.
 * have, need and the picks are the planner's own; active, ir and taxi are its rows. A team that already has 27 needs 0.
 */
export function countOf(d){
 const x=d.none,at=d.next-d.team.season,on=d.team.rows.filter(r=>r.years[at]!=null),n=s=>on.filter(r=>r.status===s).length;
 return {active:n('active'),ir:n('ir'),taxi:n('taxi'),rookies:x.picks.filter(p=>p.taxi===false).length,unplaced:x.unplaced,have:x.n,least:LIM.min,need:x.need};
}
/** Of one position's signed players: whether the starting spots can be filled at all, and how many of them were good enough this season to be started in the UPS every week.
 *  line: how many players at that position the UPS starts in a week. A player with too few games to rank is counted apart, never as below the line. */
export function strengthOf(d,row){
 const line=startersAWeek(d.index)?.[row.pos]??null,seen=row.signed.map(r=>({row:r,rank:r.player?.ppgRank?.rank??null,weeks:r.player?startableWeeks(r.player,d.index):null}));
 return {line,players:seen,strong:line===null?null:seen.filter(p=>p.rank!==null&&p.rank<=line).length,unranked:seen.filter(p=>p.rank===null).length};
}
/** Your own Cap Plan's moves, in one line, when it has any that count. Home itself shows the team as it is signed today. */
function PlanLine(d,mine){const n=mine?d.x.items.filter(i=>i.ok).length:0;return n?h('p',{class:'hoff-plan'},h('b',null,'Your Cap Plan, '+countWords(n)+': '),d.x.n+' players and ',Amount(d.x.after[1]),' left after rookies. The figures here are the team as signed today. ',link('Decisions & Cap Plan','front-office/decisions-and-cap-plan')):null;}
const bigger=(a,b)=>(b.ppg??-1)-(a.ppg??-1),pay=(d,r)=>d.none.state.get(r.id)?.y?.[1]??null;
const play=r=>r.pos+(r.ppg==null?'':' · '+r.ppg.toFixed(1)+' PPG'+(r.player?.ppgRank?', '+r.pos+r.player.ppgRank.rank:''));
const Steps=(snapshot,f,id,phase)=>h('details',{class:'h-more','data-more':'offseason'},h('summary',null,'The whole offseason, step by step'),h('div',{class:'h-more-b'},offseasonSteps(snapshot,f,id,phase)));

/** Early offseason: who stays, who goes and what each choice costs. */
export function EarlyOffseason(snapshot,f,id,phase){
 const d=offDesk(snapshot,id);if(!d)return null;
 const x=d.none,c=countOf(d),{next}=d,mine=f.mine,{team:was,tags,gone}=endingOf(d),ending=was.rows.filter(r=>r.finalYear).length,rookies=was.rows.filter(r=>r.finalYear&&d.terms(r.id)&&/^Rookie/.test(r.contract?.contractStatus??'')&&r.actions.some(a=>a.key==='extend')),fo='front-office/decisions-and-cap-plan';
 const tagged=tags.sides.flatMap(s=>[...s.can].sort(bigger).slice(0,s.key==='offense'?2:1).map(r=>({r,s}))),big=d.team.rows.filter(r=>r.status!=='taxi'&&pay(d,r)!==null).sort((a,b)=>hi(pay(d,b))-hi(pay(d,a))).slice(0,3);
 const row=(r,b,bNote,e,eNote,to)=>h('li',null,h('span',null,h('b',null,NameLink(d,r.id)),small(play(r))),h('span',null,b,small(bNote)),h('span',null,e,small(eNote)),h('a',{class:'ulink','aria-label':'Review '+r.name,href:'#/'+to},'Review ',icon('arrow-right')));
 const cutRow=r=>{const cut=cutEffect(r,d.team.season),y=cut?.years.find(v=>v.season===next);return row(r,Amount(pay(d,r)),next+' salary',cut?.penalty==null?'Cut penalty not known':cut.penalty===0?'No penalty to cut today':plain(cut.penalty)+' penalty to cut today',!y||y.net===null||cut.penalty==null?'priced in Decisions & Cap Plan':(cut.penalty&&cut.chargedTo?'charged to '+cut.chargedTo+' · ':'')+(y.net>=0?'adds '+plain(y.net)+' of '+next+' room':'takes '+plain(-y.net)+' of '+next+' room'),fo);};
 return Spot((mine?'My offseason':'Offseason')+' · '+next,link('Decisions & Cap Plan',fo),facts([
   fact('Cap room '+next,Amount(x.room[1]),d.E.cur?rolledBasis(d.team.cap.atMost):roomBasis(1,x.caps[1])),
   fact('Signed for '+next,String(c.active+c.ir+c.taxi),c.active+' active · '+c.ir+' on IR · '+c.taxi+' taxi'),
   fact('Contracts ending',String(ending),'after '+was.season),
   fact('Tags allowed','2','1 offense · 1 defense, K or P')]),
  h('h3',null,'Decide who stays'),
  tagged.length?h('ul',{class:'hoff-rows'},tagged.map(({r,s})=>row(r,moneyExact(r.contract.currentSalary),was.season+' salary',r.tag?.ok&&r.tag.price!=null?'Tag about '+moneyExact(r.tag.price):'Tag price not known',s.key==='offense'?'uses the one offense tag':'uses the one defense, K or P tag',fo+'/tags/'+r.id))):h('p',null,gone?'MFL no longer lists the players whose contracts ended, so who can be tagged isn’t shown here.':'Nobody can be tagged'+reviewWords(tags.review)+'.'),
  h('p',{class:'muted cap'},tags.total>tagged.length?'The most points a game on each side. '+tags.total+' players can be tagged'+reviewWords(tags.review)+'. ':null,rookies.length?['Rookie '+(rookies.length===1?'contract':'contracts')+' that can be extended until the same deadline: ',rookies.map((r,i)=>[i?', ':'',NameLink(d,r.id)]),'. ']:null,link('All '+ending+' ending contracts',fo)),
  h('h3',null,'Biggest '+next+' salaries, if '+(mine?'you need':'this team needs')+' room'),
  big.length?h('ul',{class:'hoff-rows'},big.map(cutRow)):h('p',null,'Nobody is signed for '+next+'.'),
  h('p',{class:'muted cap'},'Nothing is cut or sent from here. ',link('Plan '+next,fo)),PlanLine(d,mine),Steps(snapshot,f,id,phase));
}

/** How the team gets to the 27 players it needs, each kind of player on its own line. */
export function CountList(d,mine){
 const c=countOf(d),line=(n,label,note,cls)=>h('div',{class:cls??null},h('dt',null,label,note?small(note):null),h('dd',null,n)),each=mine?'you':'the team';
 return [h('dl',{class:'hoff-count'},line(c.active,'Active roster','signed for '+d.next),
  c.ir?line('+'+c.ir,'On injured reserve now','signed, and counted here as back by then'):null,
  c.rookies?line('+'+c.rookies,c.rookies===1?'Incoming first-round rookie':'Incoming first-round rookies','always on the active roster'):null,
  c.need?line('+'+c.need,'Still to sign',null,'is-need'):null,line(c.have+c.need,c.need?'Needed when the auction closes':'Players, with '+c.least+' needed when the auction closes',null,'is-sum'),
  line(c.taxi,'Taxi squad','separate: up to '+LIM.taxi+' players, off the cap and never part of the '+c.least,'is-apart'),
  c.unplaced?line(c.unplaced,c.unplaced===1?'Later-round rookie':'Later-round rookies','not placed yet: on the active roster '+(c.unplaced===1?'he leaves '+Math.max(0,c.need-1):'they leave '+Math.max(0,c.need-c.unplaced))+' to sign; on the taxi squad, still '+c.need,'is-apart'):null),
  c.ir&&c.need?h('p',{class:'muted cap'},'A player still on injured reserve when the auction closes doesn’t count, so each one is one more '+each+' must sign.'):null];
}
/** Each position twice over: whether its starting spots are filled, and whether by players who were worth starting. The ones that need something come first. */
export function Positions(d){
 const rows=depthOf(d).map(r=>({...r,s:strengthOf(d,r)})),thin=r=>r.s.strong!==null&&r.s.strong<r.need,needy=rows.filter(r=>r.short||thin(r)),fine=rows.filter(r=>!needy.includes(r)),season=d.snapshot.season;   // the season the points are from
 const cell=r=>h('li',null,h('b',{class:'hoff-pos'},r.pos),h('span',null,r.short?h('b',{class:'hoff-need'},r.short+' starting '+(r.short===1?'spot':'spots')+' open'):h('b',null,'Spots covered'),small(r.signed.length+' signed · '+r.need+' to start'+(r.taxi.length?' · '+r.taxi.length+' on taxi':''))),
  h('span',null,r.s.strong===null?'Strength not known':[h('b',{class:r.s.strong+r.s.unranked<r.need?'hoff-need':null},r.s.strong+' at starter level'),r.s.unranked?' · '+r.s.unranked+' with too few games to rank':null],small(r.s.players.length?r.s.players.slice(0,2).map((p,i)=>[i?', ':'',NameLink(d,p.row.id),p.rank===null?'':' '+r.pos+p.rank,p.weeks?' ('+p.weeks.top+' of '+p.weeks.games+')':'']):'nobody signed')));
 const levels=startersAWeek(d.index);
 return [needy.length?h('ul',{class:'hoff-list'},needy.map(cell)):h('p',null,'Every position is covered, with players at starter level.'),
  fine.length&&needy.length?h('details',{class:'h-more','data-more':'covered'},h('summary',null,plural(fine.length,'position')+' covered in number and strength ',h('span',{class:'muted'},fine.map(r=>r.pos).join(', '))),h('ul',{class:'hoff-list h-more-b'},fine.map(cell))):null,
  h('p',{class:'muted cap'},levels?'Starter level: '+season+' points a game rank him among the players UPS teams start each week at his position ('+['QB','RB','WR'].map(p=>levels[p]+' '+p).join(', ')+' and so on). In parentheses: games that were startable, of the games he played. It is last season’s record, not a forecast.':'How many players the UPS starts at each position isn’t known for '+season+'.')];
}
/** A calculation: in full beside the other one where there is room, and on a phone one line with its answer that opens and closes (F1). app.js keeps it open when new data comes in. */
const Working=(key,title,answer,...body)=>innerWidth<700?h('details',{class:'h-more','data-more':key},h('summary',{'data-fk':key},h('b',null,title),h('span',{class:'muted'},' · ',answer)),h('div',{class:'h-more-b'},body)):h('section',null,h('h3',null,title),body);
/** From the tag deadline to the Free Agent Auction. The picks are left out once the draft is over. */
export function DraftAuctionPrep(snapshot,f,id,phase){
 const d=offDesk(snapshot,id);if(!d)return null;
 const x=d.none,c=countOf(d),{next}=d,mine=f.mine,money=spendOf({x,next}),why=whyAtMost({x,next}),open=openStarts(x),draftDay=snapshot.calendar?.rows?.find(r=>r.season===next&&r.key==='rookieDraft')?.start??null,drafted=draftDay!==null&&draftDay<phase.today;
 const picks=!drafted&&snapshot.draft?.inventory?draftPlan(snapshot,id,phase.now/1000):null,over=hi(money.left)!==null&&hi(money.left)<0;
 const pick=p=>h('li',null,h('span',null,h('b',null,'Round '+p.round+(p.own?'':', from '+fname(p.originalFranchiseId))),small(p.round===1?(p.places?'Projected '+placesText(p.places,1)+', not official':'Place not known yet'):p.state==='draw'?'Every team has its own; it can’t be traded':'Active roster or taxi squad')),h('span',null,p.range.min===p.range.max?moneyExact(p.range.min):moneyExact(p.range.min)+' to '+moneyExact(p.range.max),small('a year')));
 return Spot((mine?'My draft':'Draft')+' and auction · '+next,link('Rookie Draft','rookie-draft'),facts([
   fact('To spend',over?'Over the cap':Amount(money.left),'projected, after rookies'),
   fact('Players to sign',String(c.need),c.need?'to reach '+c.least+' when the auction closes':'already at '+c.least+' or more'),
   fact('Draft picks',picks?String(picks.rows.length):drafted?'Done':'Not available',picks?'costing '+words(picks.min===picks.max?picks.min:[picks.min,picks.max])+' a year':drafted?weekdayDateLabel(draftDay):'the pick list isn’t here'),
   fact('Starting spots open',String(18-x.lineup.filled),open.length?open.join(' · '):'every spot can be filled')]),
  h('div',{class:'hoff-two'},
   Working('hoff-count','How '+(c.have+c.need)+' adds up',c.need?c.need+' to sign':'nobody left to sign',CountList(d,mine)),
   Working('hoff-money','Auction money',over?'over the cap':[Amount(money.left),' to spend'],h('dl',{class:'hoff-count'},...[[next+' room, before rookies',money.room],[drafted?'Rookie salaries':'Projected rookie salaries',money.rookies===0?0:neg(money.rookies)]].map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,Amount(v)))),h('div',{class:'is-sum'},h('dt',null,'Left for the auction'),h('dd',null,Amount(money.left))),money.each?h('div',null,h('dt',null,'Average for each of '+c.need),h('dd',null,(lo(money.left)===null?'at most about ':'about ')+moneyExact(money.each))):null),
    h('p',{class:'muted cap'},why?why+' ':null,link('Auction plan and targets','auctions')))),
  picks?[h('h3',null,(mine?'My':'This team’s')+' picks'),picks.rows.length?h('ul',{class:'hoff-rows is-picks'},picks.rows.map(pick)):h('p',null,'No picks held.'),picks.traded.length?h('p',{class:'muted cap'},plural(picks.traded.length,'pick')+' of '+(mine?'your':'its')+' own '+(picks.traded.length===1?'was':'were')+' traded away. ',link('Prospects and my board','rookie-draft')):null]:null,
  h('h3',null,'Positions: filled, and how strong'),Positions(d),PlanLine(d,mine),Steps(snapshot,f,id,phase));
}
/** Which of the two Homes, or null when the planner doesn't cover the season: then Home keeps its checklist of dates. */
export const OffseasonHome=(snapshot,f,id,phase)=>(stageOf(snapshot,phase.today)==='prep'?DraftAuctionPrep:EarlyOffseason)(snapshot,f,id,phase);
