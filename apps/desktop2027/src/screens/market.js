import {Band,SectionTabs,sectionFrom,sectionHref} from '../components/kit/kit.js';
import {playerIndex} from '../data/player_index.js';
import {LEAGUE as LOCAL_STANDINGS} from '../data/league_now.js';
import {MarketBand} from '../components/market/strip.js';
import {VerifiedMarket,MarketBids,MarketTrades,MarketResults} from '../components/standings/market_verified.js';
import {scoresLine} from '../components/standings/as_of.js';
import {h} from '../lib/dom.js';
import {defineScreen,TIERS} from '../core/tier.js';
import {Page,PageTitle,Note} from './shared.js';
import {DataTable} from '../components/table/table.js';
import {Button} from '../components/controls/controls.js';
import {PlayerCell,FranchiseCell} from '../components/cell/cell.js';
import {Money,CapFigure} from '../components/money/money.js';
import {openDialog} from '../components/dialog/dialog.js';
import {dateTimeLabel,orNotAvailable,POSITIONS,snapshotDateLabel} from '../format/index.js';
import {franchiseById,SIM_FRANCHISES} from '../data/sim_franchises.js';
import {sampleRoster,YEARS} from '../data/sim_roster.js';
import {sampleWatchlist,openSamplePlayerProfile} from './players.js';
import {capRoom} from '../data/cap_room.js';
import {MARKET_STATES,MARKET_REASONS,MARKET_PRESETS,marketModel,filterMarket,validateSampleDraft} from '../data/sim_market.js';
import {halfUpText} from '../data/half_up.js';

const sections=['Free agents','My bids','Trade war room','Results'];
const drafts=new Map(), scenarioByFranchise=new Map();
const fmt=v=>orNotAvailable(v,n=>halfUpText(n));
const money=value=>Money({value});
const field=(label,id,options,change)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>change(e.target.value)}},options.map(([v,t])=>h('option',{value:v},t))));
const stateClass=s=>s==='Bid'?'sample':s==='Add'?'confirmed':s==='Locked'?'provisional':s==='Restricted'?'error':s==='Not verified'?'not-verified':'replay';
const status=s=>h('span',{class:'state '+stateClass(s)},s);
const playerCell=p=>PlayerCell({name:p.name,pos:p.pos,team:p.team});
const researchPlayer=p=>h('span',{class:'market-player'},h('strong',null,p.name),h('span',{class:'muted cap'},p.pos+' · '+p.team));
const period=(games,ppg)=>h('span',{class:'market-period'},h('span',{class:'muted'},games==null?'Not available':String(games)),' · ',h('strong',null,fmt(ppg)));
const shortReason={'Bid':'Blind bids','Add':'First-come','Locked':'Recently released','Restricted':'Position limit','On a UPS roster':'Ownership only','May enter auction':'Not in pool','In auction pool':'Use Auctions','Not verified':'Server check needed'};
const facts=entries=>h('dl',{class:'ukv'},entries.map(([k,v])=>[h('dt',null,k),h('dd',null,v)]));

// With league data every section is real; the sample version below is only for a build without it. The two are never mixed on a page.
function leagueMarket(franchise,snapshot){
  const id=franchise.id,active=sectionFrom(sections);
  const panel=h('section',{id:'market-panel',class:'fo-panel','aria-labelledby':'market-heading',dataset:{tier:TIERS.verified.id}});
  const build={'Free agents':()=>VerifiedMarket(snapshot,id),'My bids':()=>MarketBids(snapshot,id),'Trade war room':()=>MarketTrades(snapshot,id),Results:()=>MarketResults(snapshot,id)};
  panel.dataset.view=active;panel.append(h('h2',{id:'market-heading',tabindex:'-1',class:'market-subheading'},active),...build[active]());
  const quiet=active==='Trade war room'||active==='Results',sub='Free agents, waivers and trades',read=h('span',{class:'mk-updated'},'Free agents and rosters '+snapshotDateLabel(snapshot.market.snapshotDate)+' · '+scoresLine(playerIndex(snapshot),'scores',snapshot));
  let band,detail=null;if(quiet){[band]=Band({title:'Market',sub,right:read});band.dataset.aux='1';}else [band,detail]=MarketBand(snapshot,id,{sub:read});
  if(!quiet)panel.append(h('p',{class:'mk-dim mk-read'},'Free agents and rosters '+snapshotDateLabel(snapshot.market.snapshotDate)+' · '+scoresLine(playerIndex(snapshot),'scores',snapshot)+'.'));   // a phone says it here instead of at the top
  const page=Page(band,
    SectionTabs({area:'market',label:'Market sections',sections,active}),detail,panel);
  page.classList.add('research-page','market-page','market-real');return page;
}
export const marketScreen=defineScreen({id:'market',title:'Market',destination:'Market',tier: 'simulated',render:({franchise})=>{
  if(LOCAL_STANDINGS?.market&&LOCAL_STANDINGS.playerScores)return leagueMarket(franchise,LOCAL_STANDINGS);
  const id=franchise.id;
  let window=scenarioByFranchise.get(id)||'blind',model=marketModel(id,window);
  const active=sectionFrom(sections);
  if(!drafts.has(id))drafts.set(id,[]);
  const draft=drafts.get(id);
  const {watch,toggle}=sampleWatchlist(id,model.players);
  const panel=h('section',{id:'market-panel',class:'fo-panel','aria-labelledby':'market-heading'});
  const navigate=section=>{location.hash=sectionHref('market',section);};
  const summary=h('div',{class:'market-summary','aria-label':'Sample Market context'});
  function drawSummary(){
    const s=model.home, m=s.market;
    summary.replaceChildren(
      h('div',null,h('p',{class:'market-summary-label'},'Cap room'),facts([['Current '+model.season,money(model.capRoom)],['Provisional '+s.cap.year,CapFigure({label:'',value:s.cap.room,year:s.cap.year,status:s.cap.status})],['Projected',money(model.projectedRoom)]])),
      h('div',null,h('p',{class:'market-summary-label'},'Active roster'),h('b',{class:'market-big'},m.roster.have+' of '+m.roster.max),h('p',{class:'muted cap'},'Add requires a replacement drop.')),
      h('div',null,h('p',{class:'market-summary-label'},'Window'),h('b',{class:'market-big'},window==='first-come'?'First-come · sample scenario':'Blind bids · next sample run'),h('p',{class:'muted cap'},window==='first-come'?'First-come add preview only':dateTimeLabel(model.nextRun))),
      h('div',null,h('p',{class:'market-summary-label'},'Your bid groups'),h('b',{class:'market-big'},'1 submitted group'),h('span',{class:'state sample'},'Sample'),h('p',{class:'muted cap'},model.submitted.entries.length+' sample alternatives · private'),h('a',{href:'#/market',class:'ulink',on:{click:e=>{e.preventDefault();navigate('My bids');}}},'My bids →')));
  }
  function preview(p,opener){
    const bid=p.state==='Bid';
    const plan=h('div',{class:'market-plan'});
    const amount=h('input',{id:'market-amount',class:'field',type:'number',min:'1',step:'1',value:'',inputmode:'numeric'});
    const drop=field('Drop if won','market-drop',[['','Choose a sample player'],...model.roster.map(r=>[String(r.id),r.name+' · '+r.pos])],()=>update());
    const feedback=h('p',{role:'status',class:'muted'});
    const save=Button({label:'Save sample draft',variant:'pri',onClick:()=>{
      const check=validateSampleDraft({player:p,amount:Number(amount.value),drop:drop.querySelector('select').value,model});
      if(!check.canPrepare)return;
      const entry={key:p.key,amount:Number(amount.value),drop:Number(drop.querySelector('select').value)};
      const i=draft.findIndex(d=>d.key===p.key);if(i>=0)draft[i]=entry;else draft.push(entry);
      dialog.close('saved');navigate('My bids');
    }});
    function update(){
      const result=validateSampleDraft({player:p,amount:Number(amount.value),drop:drop.querySelector('select').value,model});
      save.disabled=!result.canPrepare;
      feedback.textContent=result.errors.length?result.errors.join(' '):'Draft can be prepared locally. Eligibility, cap, roster and penalties still require server validation.';
    }
    amount.addEventListener('input',update);
    plan.append(h('p',null,playerCell(p),' · ',status(p.state)),Note('Simulated eligibility response; no data or transaction is sent. Your amount becomes the salary if won.'),
      h('label',{class:'fo-field',for:'market-amount'},bid?'Sample bid amount':'Sample add salary',amount),drop,
      facts([['Current cap room',money(model.capRoom)],['Projected room',money(model.projectedRoom)],['Drop penalty',money(model.dropPenalty)]]),feedback,
      h('div',{class:'fo-controls'},save,Button({label:bid?'Submit bid':'Confirm add',disabled:true})),Note('Live submission is unavailable. The commissioner cannot see pending bids in the approved design; this isolated sample has no commissioner session.'));
    const dialog=openDialog({title:(bid?'Blind bid':'First-come add')+' · '+p.name,returnFocus:opener,size:'large',body:plan,actions:[{label:'Close',variant:'pri'}]});
    update();
  }
  function profile(p,opener){openSamplePlayerProfile({player:p,opener,watch,toggle,onClose:()=>{const b=[...panel.querySelectorAll('.research-star')].find(x=>x.getAttribute('aria-label')==='Watchlist: '+p.name);if(b){b.textContent=watch().has(p.key)?'★':'☆';b.setAttribute('aria-pressed',String(watch().has(p.key)));}}});}
  function freeAgents(){
    let preset='recent',scope='free',position='all',query='',sort={key:'recent',dir:'desc'};
    const result=h('div',{class:'fo-results'});
    const count=h('p',{role:'status',class:'muted cap'});
    const sidebar=h('aside',{class:'market-side','aria-label':'Market views'},h('h3',null,'Saved views'),h('p',{class:'muted cap'},'Acquisition presets'));
    const presetButtons=MARKET_PRESETS.map(([k,label])=>h('button',{type:'button',class:'market-preset','aria-pressed':String(k===preset),disabled:k==='opportunity',title:k==='opportunity'?'Opportunity source under review':null,on:{click:()=>{preset=k;sort={key:k==='released'?'name':'recent',dir:k==='released'?'asc':'desc'};mark();refresh();}}},label));
    sidebar.append(...presetButtons.slice(0,5),h('p',{class:'muted cap market-yours'},'Yours'),...presetButtons.slice(5),h('p',{class:'muted cap market-preset-note'},'Presets are filters you choose, not recommendations.'));
    function mark(){presetButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(MARKET_PRESETS[i][0]===preset)));}
    function star(p){
      const b=h('button',{class:'research-star',type:'button','aria-label':'Watchlist: '+p.name,'aria-pressed':String(watch().has(p.key)),on:{click:()=>{const added=toggle(p);b.textContent=added?'★':'☆';b.setAttribute('aria-pressed',String(added));if(preset==='watch'){refresh();count.focus();}}}},watch().has(p.key)?'★':'☆');return b;
    }
    count.tabIndex=-1;
    const playerCol={key:'name',label:'Player',id0:true,sortable:true,render:p=>h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>profile(p,e.currentTarget)}},researchPlayer(p))};
    const actionCol={key:'state',label:'Action for your team',sortable:true,render:p=>['Bid','Add'].includes(p.state)?h('span',{class:'market-action'},Button({label:p.state,variant:'pri',onClick:e=>preview(p,e.currentTarget)}),h('small',{class:'muted'},shortReason[p.state])):h('span',{class:'market-action'},status(p.state),h('small',{class:'muted',title:p.reason},shortReason[p.state]))};
    function refresh(){
      const rows=filterMarket(model.players,{preset,scope,position,query,watched:watch()});
      if(['games','recentGames'].includes(sort.key))rows.sort((a,b)=>a[sort.key]==null?(b[sort.key]==null?0:1):b[sort.key]==null?-1:b[sort.key]-a[sort.key]);
      const cols=preset==='released'?[playerCol,{key:'pos',label:'Position'},{key:'from',label:'Released by',render:p=>FranchiseCell({franchise:franchiseById(p.release.from)})},{key:'when',label:'Release time',render:p=>dateTimeLabel(p.release.when)},{key:'prev',label:'Previous salary',render:p=>money(p.release.salary)},actionCol,{key:'eligible',label:'Next eligible window',render:p=>dateTimeLabel(p.release.eligible)}]:[
        {key:'watch',label:'Watch',render:star},playerCol,
        {key:'recent',label:'Recent G · PPG',num:true,sortable:true,render:p=>period(p.recentGames,p.recent)},
        {key:'ppg',label:'Season G · PPG',num:true,sortable:true,render:p=>period(p.games,p.ppg)},
        {key:'pointsRank',label:'Pos rank',num:true,sortable:true,render:p=>p.pointsRank==null?'Not available':p.pointsRank+' of '+p.pointsDenom},
        {key:'opportunity',label:'Opportunities/G',render:()=> 'Source review'},{key:'snaps',label:'Snap share',render:()=> 'Source review'}, actionCol];
      const select=panel.querySelector('#market-sort');
      if(select){
        [...select.options].forEach(o=>{o.disabled=preset==='released'&&!['name','state'].includes(o.value);});
        if([...select.options].some(o=>o.value===sort.key))select.value=sort.key;
      }
      count.textContent=rows.length+' sample players · '+(preset==='released'?'Recently released; same sample events for every franchise.':'Latest four weeks · sample scores; eligibility is simulated.');
      result.replaceChildren(rows.length?DataTable({caption:'Market '+(preset==='released'?'recent releases':'sample player research'),columns:cols,rows,sort:cols.some(c=>c.key===sort.key)?sort:undefined,onSort:s=>{sort=s;const select=panel.querySelector('#market-sort');if(select&&[...select.options].some(o=>o.value===s.key))select.value=s.key;}}):Note('No sample players match these filters.'));
    }
    const search=h('input',{class:'field',id:'market-search',type:'search',placeholder:'Search sample players',on:{input:e=>{query=e.target.value;refresh();}}});
    const pos=field('Position','market-pos',[['all','All positions'],...POSITIONS.map(p=>[p,p])],v=>{position=v;markPositions();refresh();});
    const positionBar=h('div',{class:'research-presets',role:'group','aria-label':'Market position shortcuts'},['all',...POSITIONS].map(v=>h('button',{class:'ubtn sm',type:'button','aria-pressed':String(v==='all'),dataset:{pos:v},on:{click:()=>{position=v;pos.querySelector('select').value=v;markPositions();refresh();}}},v==='all'?'All positions':v)));
    function markPositions(){positionBar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pos===position)));}
    const windowSelect=field('Sample acquisition window','market-window',[['blind','Blind bids'],['first-come','First-come']],v=>{window=v;scenarioByFranchise.set(id,v);model=marketModel(id,v);drawSummary();refresh();});windowSelect.querySelector('select').value=window;
    const legend=h('div',{class:'market-legend'},MARKET_STATES.map(s=>h('span',null,status(s),' ',h('small',{class:'muted'},shortReason[s]))));
    const sortBy=field('Sort by','market-sort',[['recent','Recent PPG'],['recentGames','Recent games'],['ppg','Season PPG'],['games','Season games'],['pointsRank','Position rank'],['name','Player name'],['state','Acquisition state']],v=>{sort={key:v,dir:['name','pointsRank'].includes(v)?'asc':'desc'};refresh();});
    // A sort selected in the toolbar can include the games fields paired with PPG in the table.
    // Their ordering is applied to the rows before rendering; other sorts use DataTable.
    refresh();
    return [h('div',{class:'market-toolbar'},positionBar,h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'market-search'},'Search',search),pos,field('Player scope','market-scope',[['free','Free agents'],['all','All players']],v=>{scope=v;refresh();}),sortBy,Button({label:'Recently released',onClick:()=>{preset='released';sort={key:'name',dir:'asc'};mark();refresh();}}))),
      h('div',{class:'market-workspace'},sidebar,h('div',{class:'market-results'},count,result)),legend,h('details',{class:'market-definitions'},h('summary',null,'Action states and column definitions'),h('dl',{class:'ukv'},MARKET_STATES.map(s=>[h('dt',null,s),h('dd',null,MARKET_REASONS[s])])),Note('Recent = latest four sample weeks. G = games played; PPG = points per game. Opportunity and snap data remain under source review.')),
      h('details',{class:'market-review'},h('summary',null,'Test controls'),windowSelect,Note('The window switch changes invented eligibility responses only.'))];
  }
  function myBids(){
    const entries=(rows,editable)=>DataTable({caption:editable?'Sample draft alternatives':'Sample submitted alternatives',columns:[
      {key:'order',label:'Order',id0:true,num:true},{key:'player',label:'Player',render:r=>playerCell(model.players.find(p=>p.key===r.key))},
      {key:'amount',label:'Bid / salary',num:true,render:r=>money(r.amount)},{key:'drop',label:'Drop if won',render:r=>model.roster.find(p=>p.id===r.drop)?.name||'Not available'},
      ...(editable?[{key:'remove',label:'Draft',render:r=>Button({label:'Remove',onClick:()=>{draft.splice(draft.findIndex(d=>d.key===r.key),1);draw();panel.querySelector('h2').focus();}})}]:[])
    ],rows:rows.map((r,i)=>({...r,order:i+1}))});
    const plan=h('div',{class:'market-bid-plan'},h('h3',null,'Group 1 · Sample priority group'),status(model.submitted.status),entries(model.submitted.entries,false),
      Note('A sample submitted group is not an acquisition. At most one alternative wins.'),h('h3',null,'Group 2 · Draft'),h('span',{class:'state not-verified'},'Draft · not sent'),
      draft.length?entries(draft,true):Note('No alternatives prepared yet. Choose a sample Bid or Add in Free agents.'),
      Button({label:'Add a sample player',onClick:()=>{navigate('Free agents');}}));
    const outcome=h('div',{class:'market-outcomes'},h('h3',null,'Before you submit'),facts([['Nothing won',money(model.capRoom)],['Group 1 wins',money(model.projectedRoom)],['Draft group wins',money(model.projectedRoom)],['Both groups win',money(model.projectedRoom)],['Drop penalty',money(model.dropPenalty)]]),
      Note('The roster is full. Any winning group needs a replacement drop. Cross-group cap, roster and drop validation require the server. Unknown penalties never become zero.'),
      h('h3',null,'Checks'),h('p',null,status('Not verified'),' · Server eligibility and accounting unavailable'),Button({label:'Submit group',disabled:true}),Note('The commissioner cannot see pending bids in the approved design. This sample is scoped to the selected simulated franchise.'));
    return [Note('Sample bid plan · private to this simulated franchise. No real bids or owner data. Sample drafts stay in this page session.'),h('div',{class:'market-bid-layout'},plan,outcome),h('details',null,h('summary',null,'Sample submission status reference'),h('p',null,'Submitted · Draft · Submission not confirmed · Processing · Won · Not won · Canceled'),Note('An unconfirmed submission must be checked before any resend. No real status check is connected.'))];
  }
  function trades(){
    let sub='Builder';
    const region=h('div',{class:'market-trade-content'});
    const tabNames=['Builder','Offers','Trade block','History'];
    const tabs=tabNames.map(v=>h('button',{class:'ubtn sm',type:'button','aria-pressed':String(v===sub),on:{click:()=>{sub=v;tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(tabNames[i]===sub)));drawTrade();}}},v));
    function drawTrade(){
      if(sub!=='Builder'){region.replaceChildren(h('h3',null,sub),Note(sub==='Offers'?'No sample incoming or outgoing live offers.':sub==='Trade block'?'No published trade block. Discord posting is not connected.':'No verified trade history is loaded. Nothing is posted or fabricated.'));return;}
      const other=SIM_FRANCHISES.find(f=>f.id!==id);
      const theirRoster=sampleRoster(other.id);
      let mine=model.roster[0],theirs=theirRoster[0];
      const compare=h('div',{class:'market-trade-pair'});
      function update(){
        compare.replaceChildren(...[[franchise,mine],[other,theirs]].map(([f,p])=>h('section',{class:'market-trade-side'},h('h3',null,FranchiseCell({franchise:f})),facts([['Sample asset',p.name+' · '+p.pos],['Current salary',money(p.salaries[0])],['Contract ends',p.end],['Cap impact',money(null)],['Trade value','Not available']]))));
      }
      region.replaceChildren(Note('Trading is closed in this sample season context. Planning only; no offer is sent.'),
        h('div',{class:'fo-controls'},field('Your player','trade-mine',model.roster.map(p=>[String(p.id),p.name+' · '+p.pos]),v=>{mine=model.roster.find(p=>String(p.id)===v);update();}),field(other.name+' player','trade-other',theirRoster.map(p=>[String(p.id),p.name+' · '+p.pos]),v=>{theirs=theirRoster.find(p=>String(p.id)===v);update();})),compare,
        h('div',{class:'market-outcomes'},h('h3',null,'Trade review'),facts([['Competitive impact','Not available'],['Financial impact','Not available'],['Dynasty impact','Not available'],['Cap and roster checks','Not verified']]),Button({label:'Send offer',disabled:true})));
      update();
    }
    drawTrade();return [h('div',{class:'research-presets',role:'group','aria-label':'Trade views'},tabs),region];
  }
  function results(){
    const releases=model.players.filter(p=>p.release);
    return [Note('Completed example release events only. Private bid amounts and unsuccessful claims are withheld; no live result has been read.'),
      DataTable({caption:'Sample completed Market activity',columns:[{key:'name',label:'Player',id0:true,render:playerCell},{key:'from',label:'Franchise',render:p=>FranchiseCell({franchise:franchiseById(p.release.from)})},{key:'event',label:'Outcome',render:()=> 'Released'},{key:'time',label:'Sample run',render:p=>dateTimeLabel(p.release.when)}],rows:releases})];
  }
  function draw(){panel.dataset.view=active;panel.replaceChildren(h('h2',{id:'market-heading',tabindex:'-1',class:active==='Free agents'?'market-subheading':null},active),...({'Free agents':freeAgents,'My bids':myBids,'Trade war room':trades,'Results':results}[active]()));}
  drawSummary();draw();
  const page=Page(PageTitle('Market','Free agents, waivers and trades'),SectionTabs({area:'market',label:'Market sections',sections,active}),summary,panel);
  page.classList.add('research-page','market-page');return page;
}});
