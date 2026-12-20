import { h } from '../lib/dom.js';
import { defineScreen } from '../core/tier.js';
import { Page, PageTitle, Note } from './shared.js';
import { DataTable } from '../components/table/table.js';
import { PositionChip } from '../components/cell/cell.js';
import { Money, CapFigure } from '../components/money/money.js';
import { Button } from '../components/controls/controls.js';
import { openDialog } from '../components/dialog/dialog.js';
import { homeFixtures } from '../data/sim_scenarios.js';
import { YEARS, SAMPLE_ROSTER_MAX, sampleRoster, rosterSummary, salaryCommitments, filterRoster } from '../data/sim_roster.js';

const areas = ['Roster & Contracts','Cap Plan','Contract Actions','Draft Picks','Adjustments & Penalties','Activity & History'];
const tabsByFranchise = new Map();
const pending = {
  'Contract Actions': 'Contract execution, financial and roster validation, and recovery are not available in this drop. No transaction is sent.',
  'Draft Picks': 'Draft-pick inventory and traded-pick history are not in this drop.',
  'Adjustments & Penalties': 'Penalty calculations, cap relief and adjustments are not available in this drop. Unknown amounts are not zero.',
  'Activity & History': 'Transaction history and audit records are not in this drop.'
};
const field = (label, id, options, onChange) => h('label', { class: 'fo-field', for: id }, label,
  h('select', { id, class: 'field', on: { change: e => onChange(e.target.value) } }, options.map(([value, text]) => h('option', { value }, text))));
const money = value => Money({ value });
const rosterDetails = (row, opener) => openDialog({ title: row.name + ' · contract', returnFocus: opener, size: 'large',
  body: [Note('Sample contract · active roster · simulated data only'),
    h('p', null, PositionChip(row.pos), ' · Final contract year ', row.end),
    DataTable({ caption: 'Sample salary schedule', columns: [{key:'year', label:'Season', id0:true},{key:'salary',label:'Salary',num:true,render:r => r.salary === null ? 'No contract' : money(r.salary)}], rows: YEARS.map((year,i)=>({year,salary:row.salaries[i]})) }),
    h('p', null, 'If cut now: ', money(row.cut)), Note('Release costs and actual cap effects require validated contract and cap rules. This view does not apply an action.')],
  actions: [{label:'Close',variant:'pri'}] });

export const frontOfficeScreen = defineScreen({ id:'front-office', title:'Front Office', destination:'Front Office', tier: 'simulated', render: ({franchise}) => {
  const rows = sampleRoster(franchise.id), counts = rosterSummary(rows), cap = homeFixtures(franchise.id).snapshot.cap;
  let active = tabsByFranchise.get(franchise.id) || areas[0];
  const panel = h('section', { id:'fo-panel', 'aria-labelledby':'fo-panel-title', class:'fo-panel' });
  const tabs = h('nav', { class:'fo-nav', 'aria-label':'Front Office sections' });
  const tabButtons = areas.map(area => h('button', { type:'button', class:'ubtn', 'aria-current':area === active ? 'page' : null, on:{click:() => {
    active = area; tabsByFranchise.set(franchise.id, area);
    tabButtons.forEach((b,i)=> areas[i] === active ? b.setAttribute('aria-current','page') : b.removeAttribute('aria-current'));
    draw();
  }}}, area));
  tabs.append(...tabButtons);
  function roster() {
    const filters = {query:'',pos:'all',term:'all'};
    let sort = {key:'pos',dir:'asc'};
    const results = h('div', {class:'fo-results'});
    const count = h('p', {role:'status',class:'muted'});
    function update() {
      const filtered = filterRoster(rows,filters);
      count.textContent = filtered.length + ' of ' + rows.length + ' sample players';
      const cols = [
        {key:'name',label:'Player',id0:true,sortable:true,render:r=>h('button',{class:'fo-player ubtn', type:'button',on:{click:e=>rosterDetails(r,e.currentTarget)}},r.name)},
        {key:'pos',label:'Pos',sortable:true, render:r=>PositionChip(r.pos)},
        {key:'salary',label:String(YEARS[0])+' salary',num:true,sortable:true,sortValue:r=>r.salaries[0],render:r=>money(r.salaries[0])},
        {key:'end',label:'Final year',sortable:true,num:true},
        {key:'years',label:'Years left',sortable:true,num:true,sortValue:r=>r.end-YEARS[0]+1,render:r=>r.end-YEARS[0]+1},
        {key:'cut',label:'If cut now',num:true,render:r=>money(r.cut)},
        {key:'tag',label:'Tag candidate',sortable:true,render:r=>r.tag?'Sample candidate':'—'}
      ];
      results.replaceChildren(filtered.length ? DataTable({caption:'Roster and contracts',region:'Scrollable roster and contracts',columns:cols,rows:filtered,sort,onSort:s=>{sort=s;}}) : Note('No sample players match these filters.'));
    }
    const input = h('input',{id:'fo-search',type:'search',class:'field',placeholder:'Search players',on:{input:e=>{filters.query=e.target.value;update();}}});
    const controls = h('div',{class:'fo-controls'},
      h('label',{class:'fo-field',for:'fo-search'},'Player search',input),
      field('Position','fo-pos',[['all','All positions'],...[...new Set(rows.map(r=>r.pos))].map(p=>[p,p])],value=>{filters.pos=value;update();}),
      field('Contract','fo-term',[['all','All contracts'],['expiring','Final year'],['tag','Tag candidates']],value=>{filters.term=value;update();}),
      Button({label:'Reset filters',onClick:()=>{input.value='';document.getElementById('fo-pos').value='all';document.getElementById('fo-term').value='all';Object.assign(filters,{query:'',pos:'all',term:'all'});update();}}));
    update();
    return [controls,count,results,Note('Sample regular-season roster. Cut costs are not available; no contract is changed.')];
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
  function draw() {
    panel.replaceChildren(h('h2',{id:'fo-panel-title'},active),
      ...(active === areas[0] ? roster() : active===areas[1] ? plan() : [h('p',{class:'state not-available'},'Not built yet'),Note(pending[active])]));
  }
  draw();
  return Page(PageTitle('Front Office',franchise.name+' · Sample'),h('div',{class:'fo-summary'},
    CapFigure({label:'Cap room',value:cap.room,year:cap.year,status:cap.status}),
    h('div',null,h('span',{class:'muted small'},'Active roster'),h('div',{class:'fo-number'},counts.count+' / '+SAMPLE_ROSTER_MAX)),
    h('div',null,h('span',{class:'muted small'},'Contracts end after '+YEARS[0]),h('div',{class:'fo-number'},counts.expiring)),
    h('div',null,h('span',{class:'muted small'},'Tag candidates'),h('div',{class:'fo-number'},counts.tagCandidates))),
    tabs,panel);
}});
