// The live review (src/live), on the same made-up people planner_world.mjs hands the planner. It answers what the league's server and MFL would, for two
// teams, and nothing leaves this file. season 2026: contracts as they are now. season 2027: the same contracts a year on, once they have rolled over.
import {pageDoor,askLeague} from './sign_in_world.mjs';
import {openSession} from '../../src/live/session.js';
import {createReads} from '../../src/live/reads.js';
import {createActions} from '../../src/live/actions.js';
import {body} from './desktop_answers.mjs';
import {MINE,OTHER} from './planner_world.mjs';

const POSITIONS=['QB','RB','WR','TE','PK','PN','DL','LB','DB'],SERVER='https://league.example',SIGN_IN='made+up/value==',K=n=>String(n/1000)+'K';
/** One person's contract as MFL writes it in that season. */
function row(p,season){
 const every=[...(p.paid??[]),...p.left],left=p.left.slice(season-2026),average=p.average??Math.round(every.reduce((a,b)=>a+b,0)/every.length/100)*100;
 return {id:p.id,status:p.st??'ROSTER',salary:String(left[0]??p.left.at(-1)),contractYear:String(left.length),contractStatus:p.type,contractInfo:`CL ${every.length}| TCV ${K(every.reduce((a,b)=>a+b,0))}| AAV ${K(average)}| ${every.map((v,i)=>`Y${i+1}-${K(v)}`).join(', ')}`};
}
/**
 * people, o.filler: as in league(). o: {season, prices: cut prices by player, extension: {id, price} (his price for each added year), used: {restructure}, picks, trade: what the league's own
 * trade check says, data: the page's league data for tags}. -> prepare(name, args), the review an owner would see: {ok, why, lines}, and teams, the live cap totals.
 */
export async function liveSide(people,o={}){
 const season=o.season??2026,all=[...Array.from({length:o.filler??28},(_,i)=>({id:String(901+i),pos:POSITIONS[(i+1)%9],type:'Vet-FAA',left:season===2027?[2000,2000]:[2000]})),...people];
 const rosters=Object.fromEntries([MINE,OTHER].map(f=>[f,all.filter(p=>(p.fid??MINE)===f).map(p=>row(p,season))])),soon=Math.floor(Date.now()/1000)+86400,who=new Map(all.map(p=>[p.id,p]));
 const mfl={
  league:()=>({league:{salaryCapAmount:'300000',rosterSize:'30',injuredReserve:'15',taxiSquad:'10',lastRegularSeasonWeek:'14',starters:{count:'18'},divisions:{division:[{id:'00',name:'East'}]},franchises:{franchise:[MINE,OTHER].map(id=>({id,name:'Team '+id,abbrev:'T'+id.at(-1),division:'00'}))}}}),
  rosters:q=>({rosters:{franchise:[MINE,OTHER].filter(f=>!q.get('FRANCHISE')||q.get('FRANCHISE')===f).map(id=>({id,player:rosters[id]}))}}),
  players:()=>({players:{player:all.map(p=>({id:p.id,name:'Player, '+p.id,position:p.pos,team:'AAA'}))}}),
  salaryAdjustments:()=>({salaryAdjustments:{salaryAdjustment:[]}}),nflByeWeeks:()=>({nflByeWeeks:{team:[{id:'AAA',bye_week:'6'}]}}),
 };
 const price=o.extension?.price,both=price*2,first=o.extension&&Number(row(who.get(o.extension.id),season).salary),info=(n,years)=>({contract_info:`CL ${n}| TCV ${K(first+price*(n-1))}| AAV ${K(price)}| ${years.map((v,i)=>`Y${i+1}-${K(v)}`).join(', ')}`,status:`Vet-Ext${n-1}`,contract_length:n,tcv:first+price*(n-1),gtd:Math.round((first+price*(n-1))*.75),salary_year1:first,aav_current:first,aav_future:price,salary_by_year:Object.fromEntries(years.map((v,i)=>[season+i,v]))});
 const least=Math.ceil(both*.2/1000)*1000;   // the league server's own floor for each added year: worker/src/owner_extension.js
 const route={
  '/api/cut-window':()=>({ok:true,state:'open',reason:'open',season,title:'Cuts are open',message:''}),
  '/api/tag-locks':()=>({ok:true,season,players:{}}),   // read, and nobody under a limit: a check that can't be read stops a send, which live_services tests
  '/api/me':()=>({configured:true,franchise_id:MINE,franchise_name:'Team'}),'/api/current-lineup-week':()=>({ok:true,week:15,source:'live_scoring'}),
  '/api/lineup-matchups':()=>({ok:true,week:15,season:{latestFinalWeek:14,lastCompleteWeek:14},matchups:{AAA:{opp:'BBB',isHome:true,kickoff:soon,status:'scheduled'}}}),
  '/api/cap-penalty/preview':()=>({ok:true,season:String(season),charge:{ok:true,applies_to_season:season},players:Object.fromEntries(Object.entries(o.prices??{}).map(([id,v])=>[id,v===null?{needs_review:true}:{penalty:v}]))}),
  '/api/contracts/extension-options':()=>({enabled:true,ok:true,eligible:true,options:[{key:'ext1',terms:info(2,[first,price])},{key:'ext2',terms:info(3,[first,price,price])},{key:'ext2-loaded',available:true,constraints:{extension_total:both,min_year:least,max_year:both-least}}]}),'/api/contracts/extension-status':()=>({ok:true,status:'none'}),
  '/api/franchise-assets':q=>({players:rosters[q.get('fid')].map(p=>({player_id:p.id,display:'Player '+p.id,position:who.get(p.id).pos,salary:p.salary,taxi:p.status==='TAXI_SQUAD',contract_year:p.contractYear,contract_status:p.contractStatus})),future_picks:(o.picks??[]).filter(x=>x[1]===q.get('fid')).map(([round,fid])=>({original_fid:fid,year:2027,round,display:'2027 Round '+round}))}),
  '/api/trades/proposals':()=>({ok:true,incoming:[],outgoing:[]}),'/api/league-events':()=>({ok:true,events:[],trade_lock:{state:'none'}}),
  '/api/player-status':()=>({ok:true,season,players:{},mapped_mfl_ids:[],report_feed:{},roster_feed:{ok:true},mfl_feed:{}}),
 };
 const connect=async(address,opts={})=>{
  const u=new URL(address),q=u.searchParams,type=q.get('TYPE'),say=(status,body)=>({ok:status<300,status,headers:{get:()=>null},text:async()=>JSON.stringify(body)});
  if((opts.method??'GET')!=='GET')throw new Error('nothing is sent here');
  if(u.pathname==='/api/read/restructures')return say(200,body('restructures_open',{season:String(season),franchise_id:MINE,season_limit:{status:'ok',used:o.used?.restructure??0,max:3,left:3-(o.used?.restructure??0),through:'2099-12-30'}}));
  if(u.pathname.startsWith('/api/read/'))return say(404,{ok:false,error:'not_found'});
  const f=type?mfl[type]:route[u.pathname];return f?say(200,f(q)):say(404,{ok:false});
 };
 const kept=new Map();const at=new URL('https://site.example/');
 const env={location:{get href(){return at.href;}},history:{replaceState(){}},crypto:globalThis.crypto,localStorage:{getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,String(v)),removeItem:k=>kept.delete(k)},addEventListener(){}};
 const session=openSession({env,config:{workerBase:SERVER,leagueId:'74598',season:String(season)},connect,door:pageDoor(askLeague(connect,SERVER),SIGN_IN).door}),reads=createReads({phone:session.phone});
 const data=o.data??{season,calendar:{rows:[{season,key:'contractDeadline',start:'2099-12-31'},{season,key:'tagDeadline',start:'2099-12-31'}]},rosters:{rows:[]},playerScores:null};
 const actions=createActions({phone:session.phone,session,reads,league:()=>data});
 return {phone:session.phone,prepare:(name,args)=>actions.prepare(name,args),async charged(){await session.check();const r=await reads.load('contracts');return r.data.teams.find(t=>t.id===MINE).salaryTotal;}};
}
