import { Identity } from '../components/identity/identity.js';
import {RecordedDraftPicks} from '../components/standings/draft_verified.js';
import {LOCAL_STANDINGS} from '../data/standings_local.js';
import {VerifiedContracts} from '../components/standings/contracts_verified.js';
import { h } from '../lib/dom.js';
import { defineScreen } from '../core/tier.js';
import { Page, PageTitle, Note } from './shared.js';
import { DataTable } from '../components/table/table.js';
import { PositionChip } from '../components/cell/cell.js';
import { Money, CapFigure } from '../components/money/money.js';
import { samplePlayers, rankSamplePlayers, rankText } from '../data/sim_players.js';
import { Button } from '../components/controls/controls.js';
import { openDialog } from '../components/dialog/dialog.js';
import { homeFixtures } from '../data/sim_scenarios.js';
import { YEARS, SAMPLE_ROSTER_MAX, sampleRoster, rosterSummary, salaryCommitments, filterRoster } from '../data/sim_roster.js';

import { ACTION_TYPES, REHEARSAL_CASES, sampleOfficeRecords, filterOfficeRecords, sampleSubtotal, createRehearsal } from '../data/sim_front_office.js';

const areas = ['Roster & Contracts','Cap Plan','Contract Actions','Draft Picks','Adjustments & Penalties','Activity & History'];
const tabsByFranchise = new Map();
const field = (label, id, options, onChange) => h('label', { class: 'fo-field', for: id }, label,
  h('select', { id, class: 'field', on: { change: e => onChange(e.target.value) } }, options.map(([value, text]) => h('option', { value }, text))));
const money = value => Money({ value });
const metric = value => Number.isFinite(value)?value.toFixed(1):'Not available';
const groups = ['Quarterbacks','Running backs','Receivers','Tight ends','Kicker · punter','Defense'];
const rosterGroup = r => ({QB:groups[0],RB:groups[1],WR:groups[2],TE:groups[3],PK:groups[4],PN:groups[4],DL:groups[5],LB:groups[5],DB:groups[5]})[r.pos];

const rosterDetails = (row, opener, review) => {
  const facts=h('dl',{class:'ukv fo-contract-facts'},
    h('dt',null,'Position'),h('dd',null,PositionChip(row.pos),' · ',row.team),
    h('dt',null,'Fantasy points'),h('dd',null,metric(row.points)),
    h('dt',null,'Points per game'),h('dd',null,metric(row.ppg)),
    h('dt',null,'Position rank'),h('dd',null,rankText(row.pointsRank,row.pointsDenom)),
    h('dt',null,'Final contract year'),h('dd',null,row.end),
    h('dt',null,'Guarantee'),h('dd',null,'Not available'));
  const sheet=openDialog({ title: row.name + ' · contract', returnFocus: opener, size: 'large',
    body: [h('div',{class:'fo-contract-sheet'},
      h('p',{class:'muted cap'},'Sample contract · active roster'),
      facts,h('h3',null,'Salary schedule'),
      DataTable({ caption: 'Sample salary schedule', columns: [{key:'year', label:'Season', id0:true},{key:'salary',label:'Salary',num:true,render:r => r.salary === null ? 'No contract' : money(r.salary)}], rows: YEARS.map((year,i)=>({year,salary:row.salaries[i]})) }),
      h('h3',null,'If cut now'),
      h('dl',{class:'ukv fo-contract-facts'},h('dt',null,'Cut penalty'),h('dd',null,money(row.cut)),h('dt',null,'Salary removed from cap'),h('dd',null,money(null)),h('dt',null,'Net cap impact'),h('dd',null,money(null))),
      Note('Cut timing, eligibility and the exact charge require validated rules and a server quote. No action is applied from this sheet.'))],
    actions: [{label:'Close'},{label:'Review contract actions',variant:'pri',keepOpen:true,onClick:api=>{api.close();review(row);}}] });
  sheet.layer.classList.add('player-sheet-layer','fo-contract-layer');
};

export const frontOfficeScreen = defineScreen({ id:'front-office', title:'Front Office', destination:'Front Office', tier: 'simulated', render: ({franchise}) => {
  const local=Boolean(LOCAL_STANDINGS?.contracts);
  const records = sampleOfficeRecords(franchise.id);
  const rows = rankSamplePlayers(samplePlayers(franchise.id)).filter(r=>r.ownership==='My roster'), counts = rosterSummary(rows), cap = homeFixtures(franchise.id).snapshot.cap;
  let active = tabsByFranchise.get(franchise.id) || areas[0], selectedActionPlayer = rows[0];
  const panel = h('section', { id:'fo-panel', 'aria-labelledby':'fo-panel-title', class:'fo-panel' });
  const tabs = h('nav', { class:'fo-nav', 'aria-label':'Front Office sections' });
  function navigate(area) {
    active=area; tabsByFranchise.set(franchise.id,area);
    tabButtons.forEach((b,i)=>areas[i]===active?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
    draw();
  }
  const tabButtons = areas.map(area => h('button', { type:'button', class:'ubtn', 'aria-current':area === active ? 'page' : null, on:{click:() => navigate(area)}},area));
  tabs.append(...tabButtons);
  function roster() {
    const filters = {query:'',pos:'all',term:'all'};
    let sort = {key:'pos',dir:'asc'}, showCut = false;
    const collapsed=new Set();
    const results = h('div', {class:'fo-results'});
    const count = h('p', {role:'status',class:'muted cap fo-roster-count'});
    function update() {
      const filtered = filterRoster(rows,filters);
      count.textContent = filtered.length + ' of ' + rows.length + ' sample players';
      const cols = [
        {key:'name',label:'Player',id0:true,sortable:true,render:r=>h('button',{class:'fo-player ubtn', type:'button','data-player-id':String(r.id),on:{click:e=>rosterDetails(r,e.currentTarget,player=>{selectedActionPlayer=player;navigate('Contract Actions');panel.querySelector('#fo-action-player').focus();})}},r.name, ' ', h('span',{class:'muted cap'},r.team))},
        {key:'pos',label:'Pos',sortable:true, render:r=>PositionChip(r.pos)},
        {key:'injury',label:'Injury status',render:r=>r.injury||'—'},
        {key:'points',label:'Points',num:true,sortable:true,render:r=>metric(r.points)},
        {key:'ppg',label:'Per game',num:true,sortable:true,render:r=>metric(r.ppg)},
        {key:'pointsRank',label:'Pos rank',num:true,sortable:true,render:r=>rankText(r.pointsRank,r.pointsDenom)},
        {key:'end',label:'Contract',sortable:true,render:r=>h('span', {class:r.end===YEARS[0]?'fo-final-year':''},r.end===YEARS[0]?'Final year · ends after '+r.end:'Ends after '+r.end)},
        {key:'salary',label:String(YEARS[0]),num:true,sortable:true,sortValue:r=>r.salaries[0],render:r=>money(r.salaries[0])},
        ...YEARS.slice(1).map((year,i)=>({key:'salary'+year,label:String(year),num:true,sortable:true,sortValue:r=>r.salaries[i+1],render:r=>r.end<year?'—':money(r.salaries[i+1])})),
        ...(showCut?[{key:'cut',label:'If cut now',num:true,render:r=>money(r.cut)}]:[]),
        {key:'tag',label:'To do',sortable:true,render:r=>r.tag?h('span',{class:'state sample'},'Tag candidate'):'—'}
      ];
      results.replaceChildren(filtered.length ? DataTable({caption:'Roster and contracts',region:'Scrollable roster and contracts',columns:cols,rows:filtered,sort,onSort:s=>{sort=s;},grouping:{groups,key:rosterGroup,collapsed,summaryFrom:'salary',summary:(c,members)=>{const year=c.key==='salary'?YEARS[0]:YEARS.slice(1).find(y=>c.key==='salary'+y);return year!==undefined?money(salaryCommitments(members,year)):c.key==='tag'?'Salary subtotal':'';}}}) : Note('No sample players match these filters.'));
    }
    const input = h('input',{id:'fo-search',type:'search',class:'field',placeholder:'Search players',on:{input:e=>{filters.query=e.target.value;update();}}});
    const presets = h('div',{class:'fo-presets','aria-label':'Roster presets',role:'group'});
    const presetButtons = [['all','All '+rows.length],['expiring','Ending after '+YEARS[0]+' · '+counts.expiring],['tag','Tag candidates · '+counts.tagCandidates]].map(([v,label])=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(v==='all'),on:{click:()=>{filters.term=v;document.getElementById('fo-term').value=v;syncPreset();update();}}},label));
    function syncPreset(){presetButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(filters.term===['all','expiring','tag'][i])));}
    presets.append(...presetButtons);
    const controls = h('div',{class:'fo-controls'},
      h('label',{class:'fo-field',for:'fo-search'},'Player search',input),
      field('Position','fo-pos',[['all','All positions'],...[...new Set(rows.map(r=>r.pos))].map(p=>[p,p])],value=>{filters.pos=value;update();}),
      field('Contract','fo-term',[['all','All contracts'],['expiring','Final year'],['tag','Tag candidates']],value=>{filters.term=value;syncPreset();update();}),
      Button({label:'Reset filters',onClick:()=>{input.value='';document.getElementById('fo-pos').value='all';document.getElementById('fo-term').value='all';Object.assign(filters,{query:'',pos:'all',term:'all'});collapsed.clear();syncPreset();update();}}),
      Button({label:'Expand all',onClick:()=>{collapsed.clear();update();}}),
      Button({label:'Collapse all',onClick:()=>{groups.forEach(g=>collapsed.add(g));update();}}),
      h('details',{class:'fo-display'},h('summary',{class:'ubtn'},'Display'),h('label',{class:'fo-display-option'},h('input',{type:'checkbox',id:'fo-display-cut',on:{change:e=>{showCut=e.target.checked;update();}}}),'If cut now')));
    const reconciliation = h('section',{class:'fo-reconcile',id:'fo-reconciliation',tabindex:'-1','aria-label':'How the cap is counted'},h('h3',null,'How the cap is counted'),
      DataTable({caption:'Sample contract salary reconciliation',columns:[{key:'item',label:'Ledger item',id0:true},...YEARS.map(year=>({key:String(year),label:String(year),num:true,render:r=>money(r[year])}))],rows:[
        {item:'Active contract salaries',...Object.fromEntries(YEARS.map(year=>[year,salaryCommitments(rows,year)]))},
        {item:'Taxi relief'}, {item:'Injured reserve relief'}, {item:'Salary adjustments and penalties'}, {item:'Cap counted'}
      ]}),Note('Position subtotals use the players matching the current filters, including collapsed groups. This reconciliation uses the full sample roster. Relief, adjustments and counted cap are not available.'));
    update();
    return [h('div',{class:'fo-ledger-tools'},presets,controls),count,results,reconciliation,Note('Sample regular-season roster. Position ranks use the same sample universe as Players and Statistics. A dash means no contract or no recorded injury or tag; cut costs remain unavailable.')];
  }
  function plan() {
    return [Note('Three-season view · sample salary commitments only. Active salary commitments do not equal cap counted; cap relief, adjustments and dead money are not verified.'),
      DataTable({caption:'Sample three-season cap plan',columns:[
        {key:'year',label:'Season',id0:true},
        {key:'salaries',label:'Active salary commitments',num:true,render:r=>money(r.salaries)},
        {key:'dead',label:'Dead money',num:true,render:()=>money(null)},
        {key:'adj',label:'Adjustments',num:true,render:()=>money(null)},
        {key:'cap',label:'Cap counted',num:true,render:()=>money(null)},
        {key:'room',label:'Cap room',num:true,render:r=>r.year===cap.year? h('span',null,money(cap.room),' · Provisional sample'):money(null)}
      ],rows:YEARS.map(year=>({year,salaries:salaryCommitments(rows,year)}))}),
      Note('The provisional cap-room example matches Home; it is not derived from the incomplete salary-only illustration.')];
  }
  function recordDetails(title, detail, opener) {
    openDialog({title,returnFocus:opener,body:[Note('Simulated record'),h('p',null,detail)],actions:[{label:'Close',variant:'pri'}]});
  }
  function picks() {
    let yr=String(YEARS[1]), state='all';
    const output=h('div',{class:'fo-results'});
    const count=h('p',{role:'status',class:'muted'});
    function refresh(){
      const visible=filterOfficeRecords(filterOfficeRecords(records.picks,'year',yr),'status',state);
      count.textContent=visible.length+' sample picks';
      output.replaceChildren(visible.length?DataTable({caption:'Sample draft picks',columns:[
        {key:'round',label:'Round',id0:true,num:true,sortable:true},
        {key:'original',label:'Original franchise',sortable:true},
        {key:'status',label:'Status',sortable:true},
        {key:'slot',label:'Draft position'},
        {key:'detail',label:'Details',render:r=>Button({label:'View pick',onClick:e=>recordDetails(r.year+' · Round '+r.round,r.detail,e.currentTarget)})}
      ],rows:visible}):Note('No picks match these filters.'));
    }
    const season=field('Draft year','fo-pick-year',YEARS.slice(1).map(y=>[String(y),String(y)]),v=>{yr=v;refresh();});
    const states=field('Status','fo-pick-status',[['all','All statuses'],...['Owned','Acquired','Forfeited'].map(v=>[v,v])],v=>{state=v;refresh();});
    refresh();return [Note('Sample inventory for this franchise. No projected position is treated as official.'),h('div',{class:'fo-controls'},season,states),count,output];
  }
  function adjustments() {
    const output=h('div',{class:'fo-results'});
    const total=h('p',{role:'status'});
    function refresh(year){
      const filtered=filterOfficeRecords(records.adjustments,'year',year);
      const sub=sampleSubtotal(filtered);
      total.replaceChildren('Known sample subtotal: ',money(sub.total),' · ',sub.known,' of ',sub.count,' amounts known. Complete ledger total: ',money(null));
      output.replaceChildren(filtered.length?DataTable({caption:'Sample adjustments and penalties',columns:[
        {key:'year',label:'Season',id0:true,num:true,sortable:true},
        {key:'type',label:'Category',sortable:true},
        {key:'player',label:'Player'},
        {key:'amount',label:'Amount',num:true,sortable:true,render:r=>money(r.amount)},
        {key:'state',label:'Status'},
        {key:'detail',label:'Source',render:r=>Button({label:'View entry',onClick:e=>recordDetails(r.type,r.detail,e.currentTarget)})}
      ],rows:filtered}):Note('No sample entries for this season. This is not proof of zero adjustments.'));
    }
    refresh('all');return [Note('Illustrative ledger only. Values are not added to the provisional cap figure.'),h('div',{class:'fo-controls'},field('Season','fo-ledger-year',[['all','All seasons'],...YEARS.map(y=>[String(y),String(y)])],refresh)),total,output];
  }
  function history() {
    const output=h('div',{class:'fo-results'});
    const count=h('p',{role:'status',class:'muted'});
    function refresh(category){
      const filtered=filterOfficeRecords(records.activity,'category',category);
      count.textContent=filtered.length+' sample records';
      output.replaceChildren(filtered.length?DataTable({caption:'Sample activity and history',columns:[
        {key:'id',label:'Reference',id0:true},
        {key:'category',label:'Category',sortable:true},
        {key:'text',label:'Activity'},
        {key:'year',label:'Affected season',num:true,sortable:true},
        {key:'state',label:'Status'},
        {key:'detail',label:'Details',render:r=>Button({label:'View record',onClick:e=>recordDetails(r.text,r.detail,e.currentTarget)})}
      ],rows:filtered}):Note('No sample records match.'));
    }
    refresh('all');return [Note('Only the selected sample franchise’s activity is shown. There are no real owner rulings or transaction records here.'),h('div',{class:'fo-controls'},field('Activity filter','fo-activity-filter',[['all','All activity'],...['Contracts','Trades','Rulings'].map(x=>[x,x])],refresh)),count,output];
  }
  function contractActions() {
    const selection=h('div',{class:'fo-controls'});
    let player=selectedActionPlayer, action=ACTION_TYPES[0];
    const choice=field('Player','fo-action-player',rows.map(r=>[String(r.id),r.name+' · '+r.pos]),v=>{player=rows.find(r=>String(r.id)===v);selectedActionPlayer=player;});
    choice.querySelector('select').value=String(player.id);
    const type=field('Action','fo-action-type',ACTION_TYPES.map(a=>[a,a]),v=>{action=v;});
    selection.append(choice,type,Button({label:'Preview action',variant:'pri',onClick:e=>{
      openDialog({title:action+' · '+player.name,returnFocus:e.currentTarget,size:'large',body:[
        Note('Sample preview only. Eligibility, price and roster rules must be validated before any real or test transaction.'),
        DataTable({caption:'Current salary and unavailable proposed salary',columns:[{key:'year',label:'Season',id0:true},{key:'current',label:'Current salary',num:true,render:r=>r.current===null?'No contract':money(r.current)},{key:'after',label:'Proposed salary',num:true,render:()=>money(null)}],rows:YEARS.map((year,i)=>({year,current:player.salaries[i]}))}),
        h('p',null,'Cap impact: ',money(null)),h('p',{class:'state not-available'},'Not available · action validation pending'),
        Note('No submission is available for this player. The response rehearsal below is separate from the sample roster.')
      ],actions:[{label:'Close',variant:'pri'}]});
    }}));
    let exercise=null,caseId=REHEARSAL_CASES[0].id;
    const result=h('div',{class:'fo-rehearsal'});
    const status=h('p',{role:'status'},'Ready · no sample request submitted.');
    const controls=h('div',{class:'fo-controls'});
    const submit=Button({label:'Start response rehearsal',variant:'pri',onClick:e=>{
      if(exercise)return;
      openDialog({title:'Confirm simulated response rehearsal',returnFocus:e.currentTarget,onClose:()=>{if(exercise)(check.disabled?reset:check).focus();},body:Note('This rehearses an invented response only. No roster, cap, history or league record changes.'),actions:[
        {label:'Cancel'},{label:'Run simulation',variant:'pri',onClick:()=>{exercise=createRehearsal(caseId);exercise.submit();renderResult();}}
      ]});
    }});
    const check=Button({label:'Check submission status',onClick:()=>{if(exercise){exercise.check();renderResult();reset.focus();}}});
    const reset=Button({label:'Reset rehearsal',onClick:()=>{exercise=null;renderResult();submit.focus();}});
    function renderResult(){
      status.textContent=exercise?'Sample response: '+exercise.status+' · no league submission.':'Ready · no sample request submitted.';
      submit.disabled=Boolean(exercise);check.disabled=!exercise||exercise.status!=='Not confirmed';reset.disabled=!exercise;
      result.querySelector('select').disabled=Boolean(exercise);
    }
    controls.append(field('Response scenario','fo-response-case',REHEARSAL_CASES.map(x=>[x.id,x.label]),v=>{caseId=v;}),submit,check,reset);
    result.append(h('h3',null,'Response rehearsal'),Note('Try confirmed, unconfirmed or rejected responses. An unconfirmed response is checked, never resubmitted.'),controls,status);
    renderResult();
    return [Note('Choose an action and review a sample salary schedule. Execution requires a validated quote, eligibility and an authorized test connection.'),selection,result];
  }
  function draw() {
    panel.replaceChildren(h('h2',{id:'fo-panel-title',class:active===areas[0]?'fo-roster-heading':null},active),
      ...(LOCAL_STANDINGS?.draft&&active===areas[3]?[RecordedDraftPicks(LOCAL_STANDINGS.draft,franchise.id)]:local&&areas.slice(0,2).includes(active)?[VerifiedContracts(LOCAL_STANDINGS,franchise.id,active)]:({[areas[0]]:roster,[areas[1]]:plan,[areas[2]]:contractActions,[areas[3]]:picks,[areas[4]]:adjustments,[areas[5]]:history}[active]())));
  }
  draw();
  const page=Page(h('div',{class:'fo-context'},PageTitle('Front Office',franchise.name+(local?' · Local review':' · Sample')),Identity({franchise,slot:'franchiseLockup',optional:true}),local?Note('Roster & Contracts, Cap Plan and Draft Picks are recorded-data views. Other tabs are simulated only.'):h('div',{class:'fo-summary'},
    h('div',null,h('span',{class:'muted cap'},YEARS[0]+' contract salaries'),h('div',{class:'fo-number'},money(salaryCommitments(rows,YEARS[0])))),
    CapFigure({label:'Cap room',value:cap.room,year:cap.year,status:cap.status}),
    h('div',null,h('span',{class:'muted small'},'Active roster'),h('div',{class:'fo-number'},counts.count+' / '+SAMPLE_ROSTER_MAX)),
    h('div',null,h('span',{class:'muted small'},'Contracts end after '+YEARS[0]),h('div',{class:'fo-number'},counts.expiring)),
    h('div',null,h('span',{class:'muted small'},'Tag candidates'),h('div',{class:'fo-number'},counts.tagCandidates)),
    Button({label:'Reconcile',onClick:()=>{if(active!==areas[0])navigate(areas[0]);panel.querySelector('#fo-reconciliation')?.focus();}}))),
    tabs,panel);
  page.classList.add('fo-page');
  return page;
}});
